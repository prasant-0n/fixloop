import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { and, eq } from 'drizzle-orm';
import { ConflictError, UnprocessableEntityError, ValidationError } from '@fixloop/shared-kernel';
import { getActorContext } from '../auth/auth.middleware.js';
import type { Database } from '../db/client.js';
import { idempotencyKeys } from '../db/schema/index.js';

function canonicalizeValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(canonicalizeValue);
  }
  if (value !== null && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) =>
      a.localeCompare(b),
    );
    const out: Record<string, unknown> = {};
    for (const [k, v] of entries) {
      if (v !== undefined) {
        out[k] = canonicalizeValue(v);
      }
    }
    return out;
  }
  return value;
}

export function computeIdempotencyRequestHash(body: unknown): string {
  const normalized = canonicalizeValue(body ?? {});
  return crypto.createHash('sha256').update(JSON.stringify(normalized)).digest('hex');
}

export interface IdempotencyOptions {
  required?: boolean;
  ttlHours?: number;
}

export function createIdempotencyMiddleware(db: Database, options: IdempotencyOptions = {}) {
  const required = options.required ?? true;
  const ttlHours = options.ttlHours ?? 24;

  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const rawKey = req.get('idempotency-key')?.trim();
      if (!rawKey) {
        if (required) {
          throw new ValidationError('Idempotency-Key header is required for this endpoint');
        }
        next();
        return;
      }

      if (rawKey.length < 8 || rawKey.length > 128) {
        throw new ValidationError('Idempotency-Key header must be between 8 and 128 characters');
      }

      const actorUserId = getActorContext(res).userId;

      const methodPath = `${req.method.toUpperCase()} ${req.baseUrl}${req.path}`;
      const requestHash = computeIdempotencyRequestHash(req.body);
      const now = new Date();
      const expiresAt = new Date(now.getTime() + ttlHours * 60 * 60_000);

      let inserted = false;
      const [created] = await db
        .insert(idempotencyKeys)
        .values({
          idempotencyKey: rawKey,
          actorUserId,
          methodPath,
          requestHash,
          status: 'IN_PROGRESS',
          expiresAt,
        })
        .onConflictDoNothing({
          target: [
            idempotencyKeys.idempotencyKey,
            idempotencyKeys.actorUserId,
            idempotencyKeys.methodPath,
          ],
        })
        .returning({ id: idempotencyKeys.id });

      if (created) {
        inserted = true;
      } else {
        const [existing] = await db
          .select()
          .from(idempotencyKeys)
          .where(
            and(
              eq(idempotencyKeys.idempotencyKey, rawKey),
              eq(idempotencyKeys.actorUserId, actorUserId),
              eq(idempotencyKeys.methodPath, methodPath),
            ),
          )
          .limit(1);

        if (existing && existing.expiresAt <= now) {
          await db.delete(idempotencyKeys).where(eq(idempotencyKeys.id, existing.id));
          const [retried] = await db
            .insert(idempotencyKeys)
            .values({
              idempotencyKey: rawKey,
              actorUserId,
              methodPath,
              requestHash,
              status: 'IN_PROGRESS',
              expiresAt,
            })
            .onConflictDoNothing({
              target: [
                idempotencyKeys.idempotencyKey,
                idempotencyKeys.actorUserId,
                idempotencyKeys.methodPath,
              ],
            })
            .returning({ id: idempotencyKeys.id });
          if (retried) {
            inserted = true;
          }
        } else if (existing) {
          if (existing.requestHash !== requestHash) {
            throw new UnprocessableEntityError(
              'IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_PAYLOAD',
              'Idempotency-Key was reused with a different request payload',
            );
          }

          if (existing.status === 'IN_PROGRESS') {
            throw new ConflictError(
              'CONCURRENT_REQUEST_IN_FLIGHT',
              'A concurrent request with this Idempotency-Key is currently in progress',
            );
          }

          res.setHeader('Idempotent-Replayed', 'true');
          res.status(existing.responseStatus ?? 200).json(existing.responseBody);
          return;
        }
      }

      if (!inserted) {
        throw new ConflictError(
          'CONCURRENT_REQUEST_IN_FLIGHT',
          'A concurrent request with this Idempotency-Key is currently in progress',
        );
      }

      const originalJson = res.json.bind(res);
      res.json = ((body: unknown) => {
        const persistAndSend = async () => {
          try {
            if (res.statusCode >= 500) {
              await db
                .delete(idempotencyKeys)
                .where(
                  and(
                    eq(idempotencyKeys.idempotencyKey, rawKey),
                    eq(idempotencyKeys.actorUserId, actorUserId),
                    eq(idempotencyKeys.methodPath, methodPath),
                  ),
                );
            } else {
              await db
                .update(idempotencyKeys)
                .set({
                  status: 'COMPLETED',
                  responseStatus: res.statusCode,
                  responseBody: body as Record<string, unknown>,
                  updatedAt: new Date(),
                })
                .where(
                  and(
                    eq(idempotencyKeys.idempotencyKey, rawKey),
                    eq(idempotencyKeys.actorUserId, actorUserId),
                    eq(idempotencyKeys.methodPath, methodPath),
                  ),
                );
            }
          } finally {
            originalJson(body);
          }
        };

        void persistAndSend();
        return res;
      }) as Response['json'];

      next();
    } catch (err) {
      next(err);
    }
  };
}
