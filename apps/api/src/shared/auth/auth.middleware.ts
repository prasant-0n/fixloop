import type { NextFunction, Request, Response } from 'express';
import type { Redis } from 'ioredis';
import { and, eq, isNull } from 'drizzle-orm';
import { ForbiddenError, UnauthorizedError } from '@fixloop/shared-kernel';
import type { Database } from '../db/client.js';
import {
  permissions,
  rolePermissions,
  roles,
  userRoleAssignments,
  userSessions,
  users,
} from '../db/schema/index.js';

export interface ActorContext {
  userId: string;
  sessionId: string;
  roles: string[];
  permissions: string[];
  requestId: string;
}

export interface VerifiedAccessToken {
  userId: string;
  sessionId: string;
  iatSeconds: number;
}

export interface AuthDependencies {
  db: Database;
  valkey: Pick<Redis, 'get' | 'status'>;
  verifyAccessToken: (token: string) => Promise<VerifiedAccessToken>;
}

export function getActorContext(res: Response): ActorContext {
  const actor = res.locals.actor as ActorContext | undefined;
  if (!actor) {
    throw new UnauthorizedError('UNAUTHENTICATED', 'Authentication is required');
  }
  return actor;
}

export function createAuthenticateMiddleware(deps: AuthDependencies) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const authHeader = req.header('authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedError('UNAUTHENTICATED', 'Missing or invalid Bearer token');
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      throw new UnauthorizedError('UNAUTHENTICATED', 'Missing access token');
    }

    let verified: VerifiedAccessToken;
    try {
      verified = await deps.verifyAccessToken(token);
    } catch {
      throw new UnauthorizedError('TOKEN_EXPIRED', 'Access token is invalid or expired');
    }

    // Fast Valkey revocation check when available (authoritative DB check still runs below)
    if (deps.valkey.status === 'ready') {
      const revokedAtMsRaw = await deps.valkey.get(`iam:v1:revoked:user:${verified.userId}`);
      if (revokedAtMsRaw && Number(revokedAtMsRaw) >= verified.iatSeconds * 1000) {
        throw new UnauthorizedError('UNAUTHENTICATED', 'Session has been revoked');
      }
    }

    const [sessionAndUser] = await deps.db
      .select({
        userId: users.id,
        accountStatus: users.accountStatus,
        sessionRevokedAt: userSessions.revokedAt,
        sessionExpiresAt: userSessions.expiresAt,
      })
      .from(userSessions)
      .innerJoin(users, eq(userSessions.userId, users.id))
      .where(and(eq(userSessions.id, verified.sessionId), eq(users.id, verified.userId)))
      .limit(1);

    if (
      !sessionAndUser ||
      sessionAndUser.sessionRevokedAt !== null ||
      sessionAndUser.sessionExpiresAt <= new Date()
    ) {
      throw new UnauthorizedError('UNAUTHENTICATED', 'Session is no longer active');
    }

    if (sessionAndUser.accountStatus !== 'ACTIVE') {
      throw new ForbiddenError('FORBIDDEN_RESOURCE', 'Account is not active');
    }

    const roleRows = await deps.db
      .select({
        roleKey: roles.key,
        permissionKey: permissions.key,
      })
      .from(userRoleAssignments)
      .innerJoin(roles, eq(userRoleAssignments.roleId, roles.id))
      .leftJoin(rolePermissions, eq(roles.id, rolePermissions.roleId))
      .leftJoin(permissions, eq(rolePermissions.permissionId, permissions.id))
      .where(
        and(eq(userRoleAssignments.userId, verified.userId), isNull(userRoleAssignments.revokedAt)),
      );

    const roleSet = new Set<string>();
    const permSet = new Set<string>();
    for (const row of roleRows) {
      roleSet.add(row.roleKey);
      if (row.permissionKey) {
        permSet.add(row.permissionKey);
      }
    }

    res.locals.actor = {
      userId: verified.userId,
      sessionId: verified.sessionId,
      roles: Array.from(roleSet),
      permissions: Array.from(permSet),
      requestId: String(res.locals.requestId ?? 'unknown'),
    } satisfies ActorContext;

    next();
  };
}

export function requirePermission(permission: string) {
  return (_req: Request, res: Response, next: NextFunction): void => {
    const actor = getActorContext(res);
    if (!actor.permissions.includes(permission)) {
      throw new ForbiddenError('FORBIDDEN_RESOURCE', `Missing required permission: ${permission}`);
    }
    next();
  };
}
