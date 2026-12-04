import { afterAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { loadApiEnv } from '@fixloop/config';
import { createLogger } from '@fixloop/logger';
import { createDbClient } from '../shared/db/client.js';
import { createValkeyClient } from '../shared/valkey.js';
import { createApp } from '../app.js';

const testDbUrl =
  process.env.TEST_DATABASE_URL ??
  'postgresql://fixloop_migrator:fixloop_migrator_dev_pw@127.0.0.1:5433/fixloop_test';
const valkeyUrl = process.env.VALKEY_URL ?? 'redis://:fixloop_valkey_dev_pw@127.0.0.1:6379';

const env = loadApiEnv({
  NODE_ENV: 'test',
  DATABASE_URL: testDbUrl,
  VALKEY_URL: valkeyUrl,
  JWT_SIGNING_SECRET: 'integration_test_jwt_secret_32_characters',
  REFRESH_TOKEN_HMAC_SECRET: 'integration_test_refresh_secret_32_characters',
});

const { pool } = createDbClient(testDbUrl);
const valkey = createValkeyClient(valkeyUrl);
const logger = createLogger({ name: 'integration-test', level: 'silent' });

describe('Real PostgreSQL & Valkey integration checks', () => {
  afterAll(async () => {
    await Promise.allSettled([pool.end(), valkey.quit()]);
  });

  it('connects to PostgreSQL (with btree_gist) and Valkey via /api/v1/health/ready', async () => {
    await valkey.connect();
    const extCheck = await pool.query(
      "SELECT extname FROM pg_extension WHERE extname = 'btree_gist'",
    );
    expect(extCheck.rows[0]?.extname).toBe('btree_gist');

    const app = createApp({ env, logger, pool, valkey });
    const res = await request(app).get('/api/v1/health/ready');

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('ready');
    expect(res.body.data.checks.postgres).toBe('up');
    expect(res.body.data.checks.valkey).toBe('up');
  });
});
