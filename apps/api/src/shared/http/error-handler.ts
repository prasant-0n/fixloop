import type { NextFunction, Request, Response } from 'express';
import { MulterError } from 'multer';
import type { Logger } from '@fixloop/logger';
import { AppError } from '@fixloop/shared-kernel';
import { ZodError } from 'zod';

export function notFoundHandler(_req: Request, res: Response): void {
  const requestId = String(res.locals.requestId ?? 'unknown');
  res.status(404).json({
    success: false,
    error: {
      code: 'RESOURCE_NOT_FOUND',
      message: 'The requested endpoint was not found.',
    },
    meta: { requestId },
  });
}

export function createGlobalErrorHandler(logger: Logger, nodeEnv: string) {
  return (err: unknown, _req: Request, res: Response, _next: NextFunction): void => {
    const requestId = String(res.locals.requestId ?? 'unknown');

    if (err instanceof ZodError) {
      res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Request validation failed.',
          details: err.issues.map((issue) => ({
            path: issue.path.join('.'),
            message: issue.message,
          })),
        },
        meta: { requestId },
      });
      return;
    }

    if (err instanceof MulterError) {
      const status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
      res.status(status).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message:
            err.code === 'LIMIT_FILE_SIZE'
              ? 'Uploaded file exceeds the maximum allowed byte size.'
              : `File upload error: ${err.message}`,
        },
        meta: { requestId },
      });
      return;
    }

    if (err instanceof AppError) {
      if (err.httpStatus >= 500) {
        logger.error({ err, code: err.code }, err.message);
      } else {
        logger.warn({ code: err.code, httpStatus: err.httpStatus }, err.message);
      }

      res.status(err.httpStatus).json({
        success: false,
        error: {
          code: err.code,
          message: err.message,
          ...(err.details !== undefined && nodeEnv !== 'production'
            ? { details: err.details }
            : {}),
        },
        meta: { requestId },
      });
      return;
    }

    logger.error({ err }, 'Unhandled application error');
    res.status(500).json({
      success: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: 'An unexpected error occurred.',
      },
      meta: { requestId },
    });
  };
}
