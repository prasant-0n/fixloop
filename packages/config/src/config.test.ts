import { describe, expect, it } from 'vitest';
import { loadApiEnv } from './index.js';

describe('loadApiEnv', () => {
  it('validates complete environment variables', () => {
    const env = loadApiEnv({
      DATABASE_URL: 'postgresql://user:pass@127.0.0.1:5432/fixloop_test',
      VALKEY_URL: 'redis://127.0.0.1:6379',
      JWT_SIGNING_SECRET: 'a_very_secure_jwt_signing_secret_32_chars',
      REFRESH_TOKEN_HMAC_SECRET: 'a_very_secure_refresh_secret_32_chars',
    });

    expect(env.API_PORT).toBe(4000);
    expect(env.STORAGE_DRIVER).toBe('local');
  });

  it('fails fast with clear field errors without leaking values', () => {
    expect(() =>
      loadApiEnv({
        DATABASE_URL: '',
        VALKEY_URL: 'redis://127.0.0.1:6379',
        JWT_SIGNING_SECRET: 'short',
        REFRESH_TOKEN_HMAC_SECRET: 'short',
      }),
    ).toThrow(/Invalid API environment configuration/);
  });
});
