import type { NextFunction, Request, Response } from 'express';
import { ForbiddenError } from '@fixloop/shared-kernel';

/**
 * Protects cookie-authenticated state-changing endpoints (/auth/refresh, /auth/logout).
 * Browser requests must carry an Origin or Referer matching WEB_ORIGIN; non-browser API
 * callers without Origin must pass explicit custom header X-Requested-With: FixLoopWeb.
 */
export function requireSameOriginOrAjaxHeader(allowedOrigin: string) {
  const expectedOrigin = new URL(allowedOrigin).origin;

  return (req: Request, _res: Response, next: NextFunction): void => {
    const originHeader = req.header('origin');
    if (originHeader) {
      if (originHeader !== expectedOrigin) {
        throw new ForbiddenError('FORBIDDEN_RESOURCE', 'Cross-origin credential request blocked');
      }
      next();
      return;
    }

    const refererHeader = req.header('referer');
    if (refererHeader) {
      try {
        if (new URL(refererHeader).origin !== expectedOrigin) {
          throw new ForbiddenError('FORBIDDEN_RESOURCE', 'Cross-origin credential request blocked');
        }
        next();
        return;
      } catch (err) {
        if (err instanceof ForbiddenError) throw err;
        throw new ForbiddenError('FORBIDDEN_RESOURCE', 'Invalid referer origin');
      }
    }

    if (req.header('x-requested-with') !== 'FixLoopWeb') {
      throw new ForbiddenError('FORBIDDEN_RESOURCE', 'Missing CSRF protection header');
    }

    next();
  };
}
