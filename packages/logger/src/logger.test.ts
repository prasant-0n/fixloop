import { Writable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { createLogger, runWithLogContext } from './index.js';

describe('createLogger', () => {
  it('redacts sensitive credentials and PII and attaches requestId from AsyncLocalStorage', () => {
    const lines: string[] = [];
    const stream = new Writable({
      write(chunk, _enc, cb) {
        lines.push(chunk.toString());
        cb();
      },
    });

    const logger = createLogger({ name: 'test', level: 'info', destination: stream });

    runWithLogContext({ requestId: 'req-123' }, () => {
      logger.info(
        {
          password: 'secret-password',
          refreshToken: 'secret-refresh',
          user: { email: 'user@example.com', addressLine1: '12 MG Road' },
          bookingId: 'b-1',
        },
        'test log',
      );
    });

    const parsed = JSON.parse(lines[0]!) as Record<string, unknown>;
    expect(parsed.requestId).toBe('req-123');
    expect(parsed.bookingId).toBe('b-1');
    expect(parsed.password).toBe('[REDACTED]');
    expect(parsed.refreshToken).toBe('[REDACTED]');
    expect((parsed.user as Record<string, unknown>).email).toBe('[REDACTED]');
    expect((parsed.user as Record<string, unknown>).addressLine1).toBe('[REDACTED]');
  });
});
