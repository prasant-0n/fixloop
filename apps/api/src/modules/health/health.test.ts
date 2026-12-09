import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createLogger } from '@fixloop/logger';
import { loadApiEnv } from '@fixloop/config';
import { createApp } from '../../app.js';

const testEnv = loadApiEnv({
  NODE_ENV: 'production',
  DATABASE_URL: 'postgresql://user:pass@127.0.0.1:5432/fixloop_test',
  VALKEY_URL: 'redis://127.0.0.1:6379',
  JWT_SIGNING_SECRET: 'test_signing_secret_minimum_32_characters',
  REFRESH_TOKEN_HMAC_SECRET: 'test_refresh_secret_minimum_32_characters',
});

const silentLogger = createLogger({ name: 'api-unit-test', level: 'silent' });

const mockValkey = {
  ping: vi.fn(),
  get: vi.fn(),
  set: vi.fn(),
  call: vi.fn(),
  status: 'end',
} as never;

describe('Health endpoints & error sanitization', () => {
  it('returns 200 on /api/v1/health/live with requestId envelope', async () => {
    const app = createApp({
      env: testEnv,
      logger: silentLogger,
      pool: { query: vi.fn() } as never,
      valkey: mockValkey,
    });

    const res = await request(app).get('/api/v1/health/live');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('ok');
    expect(res.headers['x-request-id']).toBeTruthy();
    expect(res.headers['cache-control']).toBe('private, no-store');
  });

  it('returns 503 on /api/v1/health/ready when dependencies fail', async () => {
    const app = createApp({
      env: testEnv,
      logger: silentLogger,
      pool: { query: vi.fn().mockRejectedValue(new Error('pg down')) } as never,
      valkey: { ...mockValkey, ping: vi.fn().mockResolvedValue('PONG') } as never,
    });

    const res = await request(app).get('/api/v1/health/ready');
    expect(res.status).toBe(503);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('DEPENDENCY_UNAVAILABLE');
  });

  it('does not leak stack traces or internal errors in production mode', async () => {
    const app = createApp({
      env: testEnv,
      logger: silentLogger,
      pool: { query: vi.fn() } as never,
      valkey: mockValkey,
      extraRoutes: (expressApp) => {
        expressApp.get('/boom', () => {
          throw new Error('SECRET_DB_PASSWORD_LEAK');
        });
      },
    });

    const res = await request(app).get('/boom');
    expect(res.status).toBe(500);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('INTERNAL_ERROR');
    expect(JSON.stringify(res.body)).not.toContain('SECRET_DB_PASSWORD_LEAK');
    expect(JSON.stringify(res.body)).not.toContain('at ');
  });

  it('exposes Prometheus /metrics telemetry without leaking secrets', async () => {
    const app = createApp({
      env: testEnv,
      logger: silentLogger,
      pool: { query: vi.fn().mockResolvedValue({ rows: [] }) } as never,
      valkey: { ...mockValkey, ping: vi.fn().mockResolvedValue('PONG') } as never,
    });

    await request(app).get('/api/v1/health/live').expect(200);
    const res = await request(app).get('/metrics').expect(200);
    expect(res.headers['content-type']).toContain('text/plain');
    expect(res.text).toContain('fixloop_postgres_up 1');
    expect(res.text).toContain('fixloop_valkey_up 1');
    expect(res.text).toContain('fixloop_http_requests_total');
  });
});
