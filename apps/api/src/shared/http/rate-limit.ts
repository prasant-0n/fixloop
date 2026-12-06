import rateLimit, { type RateLimitRequestHandler } from 'express-rate-limit';
import { RedisStore, type RedisReply } from 'rate-limit-redis';
import type { Redis } from 'ioredis';

export interface RateLimiterOptions {
  windowMs: number;
  max: number;
  prefix: string;
  valkey?: Pick<Redis, 'call' | 'status'>;
  skip?: () => boolean;
}

export function createRateLimiter(options: RateLimiterOptions): RateLimitRequestHandler {
  const useValkey = options.valkey && options.valkey.status === 'ready';

  return rateLimit({
    windowMs: options.windowMs,
    limit: options.max,
    standardHeaders: true,
    legacyHeaders: false,
    skip: options.skip,
    ...(useValkey
      ? {
          store: new RedisStore({
            prefix: options.prefix,
            sendCommand: (...args: string[]) =>
              options.valkey!.call(args[0]!, ...args.slice(1)) as Promise<RedisReply>,
          }),
        }
      : {}),
    handler: (_req, res) => {
      const requestId = String(res.locals.requestId ?? 'unknown');
      res.status(429).json({
        success: false,
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'Too many requests. Please try again later.',
        },
        meta: { requestId },
      });
    },
  });
}
