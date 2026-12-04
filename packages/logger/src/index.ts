import { AsyncLocalStorage } from 'node:async_hooks';
import pino, { type Logger, type DestinationStream } from 'pino';

export type { Logger };

export interface RequestLogContext {
  requestId: string;
  correlationId?: string;
  actorId?: string;
  organizationId?: string;
}

const requestContextStorage = new AsyncLocalStorage<RequestLogContext>();

export const REDACTED_PATHS = [
  'password',
  '*.password',
  'passwordHash',
  '*.passwordHash',
  'token',
  '*.token',
  'accessToken',
  '*.accessToken',
  'refreshToken',
  '*.refreshToken',
  'otp',
  '*.otp',
  'secret',
  '*.secret',
  'addressLine1',
  '*.addressLine1',
  'phone',
  '*.phone',
  'email',
  '*.email',
  'req.headers.authorization',
  'req.headers.cookie',
  'req.headers["x-api-key"]',
  'res.headers["set-cookie"]',
];

export function runWithLogContext<T>(ctx: RequestLogContext, fn: () => T): T {
  return requestContextStorage.run(ctx, fn);
}

export function getLogContext(): RequestLogContext | undefined {
  return requestContextStorage.getStore();
}

export interface CreateLoggerOptions {
  name: string;
  level?: string;
  destination?: DestinationStream;
}

export function createLogger(options: CreateLoggerOptions): Logger {
  return pino(
    {
      name: options.name,
      level: options.level ?? 'info',
      redact: {
        paths: REDACTED_PATHS,
        censor: '[REDACTED]',
      },
      mixin() {
        const ctx = requestContextStorage.getStore();
        return ctx ? { ...ctx } : {};
      },
      timestamp: pino.stdTimeFunctions.isoTime,
    },
    options.destination,
  );
}
