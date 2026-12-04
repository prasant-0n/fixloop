import type { Response } from 'express';

export function sendSuccess<T>(res: Response, statusCode: number, message: string, data: T): void {
  const requestId = String(res.locals.requestId ?? 'unknown');
  res.status(statusCode).json({
    success: true,
    message,
    data,
    meta: { requestId },
  });
}
