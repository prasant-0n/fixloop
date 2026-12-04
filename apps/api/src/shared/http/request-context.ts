import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { runWithLogContext } from '@fixloop/logger';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function requestContextMiddleware(req: Request, res: Response, next: NextFunction): void {
  const incomingId = req.header('x-request-id');
  const requestId = incomingId && UUID_REGEX.test(incomingId) ? incomingId : crypto.randomUUID();

  res.locals.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);

  runWithLogContext({ requestId, correlationId: requestId }, () => {
    next();
  });
}
