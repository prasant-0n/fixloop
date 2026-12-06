import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { eq } from 'drizzle-orm';
import { loadApiEnv } from '@fixloop/config';
import { createLogger } from '@fixloop/logger';
import { createDbClient } from '../shared/db/client.js';
import { createValkeyClient } from '../shared/valkey.js';
import { seedRbacCatalog } from '../shared/db/seed-rbac.js';
import {
  auditLogs,
  outboxEvents,
  roles,
  userRoleAssignments,
  users,
} from '../shared/db/schema/index.js';
import { InMemoryEmailAdapter } from '../shared/notifications/email.port.js';
import { InMemorySmsAdapter } from '../shared/notifications/sms.port.js';
import { createApp } from '../app.js';

const testDbUrl =
  process.env.TEST_DATABASE_URL ??
  'postgresql://fixloop_migrator:fixloop_migrator_dev_pw@127.0.0.1:5433/fixloop_test';
const valkeyUrl = process.env.VALKEY_URL ?? 'redis://:fixloop_valkey_dev_pw@127.0.0.1:6379';

const env = loadApiEnv({
  NODE_ENV: 'test',
  DATABASE_URL: testDbUrl,
  VALKEY_URL: valkeyUrl,
  WEB_ORIGIN: 'http://localhost:3000',
  JWT_SIGNING_SECRET: 'integration_test_jwt_secret_32_characters',
  REFRESH_TOKEN_HMAC_SECRET: 'integration_test_refresh_secret_32_characters',
});

const { pool, db } = createDbClient(testDbUrl);
const valkey = createValkeyClient(valkeyUrl);
const logger = createLogger({ name: 'iam-integration-test', level: 'silent' });
const emailAdapter = new InMemoryEmailAdapter();
const smsAdapter = new InMemorySmsAdapter();

function extractTokenFromEmail(text: string): string {
  const match = text.match(/token=([^\s&]+)/);
  if (!match?.[1]) throw new Error(`Token not found in email body: ${text}`);
  return decodeURIComponent(match[1]);
}

function getSetCookieArray(res: request.Response): string[] {
  const raw = res.headers['set-cookie'];
  if (!raw) return [];
  return Array.isArray(raw) ? raw : [raw];
}

describe('Phase 2 IAM, Sessions, Reuse Detection, RBAC & Rate-Limit Integration', () => {
  const app = createApp({
    env,
    logger,
    pool,
    db,
    valkey,
    emailPort: emailAdapter,
    smsPort: smsAdapter,
    authRateLimitMax: 50,
    authRateLimitPrefix: `rl:test:main:${Date.now()}:`,
  });

  beforeAll(async () => {
    if (valkey.status === 'wait') {
      await valkey.connect();
    }
    await seedRbacCatalog(db);
  });

  beforeEach(async () => {
    emailAdapter.sent.length = 0;
    smsAdapter.sent.length = 0;
    await db.delete(outboxEvents);
    await db.delete(auditLogs);
    await db.delete(users);
  });

  afterAll(async () => {
    await Promise.allSettled([pool.end(), valkey.quit()]);
  });

  async function registerAndVerifyUser(
    email: string,
    role: 'CUSTOMER' | 'TECHNICIAN' = 'CUSTOMER',
  ) {
    const reg = await request(app).post('/api/v1/auth/register').send({
      email,
      password: 'ValidPassword123',
      fullName: 'Test User',
      role,
      acceptedPrivacyNotice: true,
      acceptedTerms: true,
    });
    expect(reg.status).toBe(201);

    const lastMail = emailAdapter.sent.at(-1)!;
    const verifyToken = extractTokenFromEmail(lastMail.text);

    const ver = await request(app).post('/api/v1/auth/verify-email').send({ token: verifyToken });
    expect(ver.status).toBe(200);
    return reg.body.data.userId as string;
  }

  it('enforces full lifecycle: register -> verify email -> login -> phone OTP -> session isolation -> logout-all', async () => {
    const userId = await registerAndVerifyUser('asha@fixloop.test', 'CUSTOMER');
    await registerAndVerifyUser('other@fixloop.test', 'CUSTOMER');

    // Login User 1
    const loginRes = await request(app).post('/api/v1/auth/login').send({
      email: 'asha@fixloop.test',
      password: 'ValidPassword123',
    });
    expect(loginRes.status).toBe(200);
    const accessToken1 = loginRes.body.data.accessToken as string;
    expect(loginRes.body.data.user.roles).toEqual(['CUSTOMER']);

    // Phone verification via dev SMS adapter
    const sendOtp = await request(app)
      .post('/api/v1/auth/verify-phone/send')
      .set('Authorization', `Bearer ${accessToken1}`)
      .send({ phone: '9876543210' });
    expect(sendOtp.status).toBe(200);
    const otp = smsAdapter.sent.at(-1)!.code;

    const confirmOtp = await request(app)
      .post('/api/v1/auth/verify-phone/confirm')
      .set('Authorization', `Bearer ${accessToken1}`)
      .send({ phone: '+919876543210', otp });
    expect(confirmOtp.status).toBe(200);

    // Login User 2 and inspect User 2's session ID
    const loginUser2 = await request(app).post('/api/v1/auth/login').send({
      email: 'other@fixloop.test',
      password: 'ValidPassword123',
    });
    const accessToken2 = loginUser2.body.data.accessToken as string;
    const sessionsUser2 = await request(app)
      .get('/api/v1/auth/sessions')
      .set('Authorization', `Bearer ${accessToken2}`);
    const user2SessionId = sessionsUser2.body.data.sessions[0].id as string;

    // Cross-user session revocation must fail (IDOR boundary)
    const idorDelete = await request(app)
      .delete(`/api/v1/auth/sessions/${user2SessionId}`)
      .set('Authorization', `Bearer ${accessToken1}`);
    expect(idorDelete.status).toBe(404);

    // Logout-all revokes existing JWT immediately via Valkey/DB check
    const logoutAll = await request(app)
      .post('/api/v1/auth/logout-all')
      .set('Authorization', `Bearer ${accessToken1}`);
    expect(logoutAll.status).toBe(200);

    const afterRevoke = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${accessToken1}`);
    expect(afterRevoke.status).toBe(401);

    // Verify outbox and audit records exist
    const outboxRows = await db
      .select()
      .from(outboxEvents)
      .where(eq(outboxEvents.aggregateId, userId));
    expect(outboxRows.map((r) => r.eventName)).toContain('UserRegistered');
  });

  it('detects refresh-token reuse and revokes the entire token family (Scenario #5)', async () => {
    await registerAndVerifyUser('reuse@fixloop.test');

    const loginRes = await request(app).post('/api/v1/auth/login').send({
      email: 'reuse@fixloop.test',
      password: 'ValidPassword123',
    });
    const initialCookies = getSetCookieArray(loginRes);
    expect(initialCookies.length).toBeGreaterThan(0);

    // First legitimate refresh rotates token
    const refresh1 = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Origin', 'http://localhost:3000')
      .set('Cookie', initialCookies);
    expect(refresh1.status).toBe(200);
    const rotatedCookies = getSetCookieArray(refresh1);

    // Replay the OLD refresh token -> triggers TOKEN_REUSE_DETECTED and revokes family
    const replay = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Origin', 'http://localhost:3000')
      .set('Cookie', initialCookies);
    expect(replay.status).toBe(401);
    expect(replay.body.error.code).toBe('TOKEN_REUSE_DETECTED');

    // Even the newer rotated token in the same family is now revoked!
    const followUp = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Origin', 'http://localhost:3000')
      .set('Cookie', rotatedCookies);
    expect(followUp.status).toBe(401);
  });

  it('prevents password reset token reuse and revokes existing sessions (Scenario #6)', async () => {
    await registerAndVerifyUser('reset@fixloop.test');

    const loginBefore = await request(app).post('/api/v1/auth/login').send({
      email: 'reset@fixloop.test',
      password: 'ValidPassword123',
    });
    const oldToken = loginBefore.body.data.accessToken as string;

    // Anti-enumeration check for unknown email
    const unknownForgot = await request(app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'nobody@fixloop.test' });
    expect(unknownForgot.status).toBe(200);

    const forgot = await request(app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'reset@fixloop.test' });
    expect(forgot.status).toBe(200);

    const resetToken = extractTokenFromEmail(emailAdapter.sent.at(-1)!.text);

    const resetRes = await request(app).post('/api/v1/auth/reset-password').send({
      token: resetToken,
      newPassword: 'NewStrongPassword456',
    });
    expect(resetRes.status).toBe(200);

    // Reusing reset token must fail
    const reuseReset = await request(app).post('/api/v1/auth/reset-password').send({
      token: resetToken,
      newPassword: 'AnotherPassword789',
    });
    expect(reuseReset.status).toBe(400);

    // Old access token must be rejected
    const oldMe = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${oldToken}`);
    expect(oldMe.status).toBe(401);

    // New password works
    const loginAfter = await request(app).post('/api/v1/auth/login').send({
      email: 'reset@fixloop.test',
      password: 'NewStrongPassword456',
    });
    expect(loginAfter.status).toBe(200);
  });

  it('enforces RBAC & privilege escalation boundaries (Scenario #4)', async () => {
    const customerId = await registerAndVerifyUser('cust@fixloop.test', 'CUSTOMER');
    const adminId = await registerAndVerifyUser('admin@fixloop.test', 'CUSTOMER');
    const superAdminId = await registerAndVerifyUser('super@fixloop.test', 'CUSTOMER');

    // Grant ADMIN and SUPER_ADMIN directly in DB setup
    const [adminRole] = await db.select().from(roles).where(eq(roles.key, 'ADMIN')).limit(1);
    const [superRole] = await db.select().from(roles).where(eq(roles.key, 'SUPER_ADMIN')).limit(1);

    await db.insert(userRoleAssignments).values([
      { userId: adminId, roleId: adminRole!.id },
      { userId: superAdminId, roleId: superRole!.id },
    ]);

    const custLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'cust@fixloop.test', password: 'ValidPassword123' });
    const adminLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'admin@fixloop.test', password: 'ValidPassword123' });
    const superLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'super@fixloop.test', password: 'ValidPassword123' });

    const custJwt = custLogin.body.data.accessToken as string;
    const adminJwt = adminLogin.body.data.accessToken as string;
    const superJwt = superLogin.body.data.accessToken as string;

    // Customer cannot assign roles
    const custAttempt = await request(app)
      .post(`/api/v1/admin/users/${customerId}/roles`)
      .set('Authorization', `Bearer ${custJwt}`)
      .send({ roleKey: 'MODERATOR', reason: 'Attempted privilege escalation test' });
    expect(custAttempt.status).toBe(403);

    // Standard ADMIN can assign MODERATOR, CANNOT assign SUPER_ADMIN or ADMIN
    const adminModOk = await request(app)
      .post(`/api/v1/admin/users/${customerId}/roles`)
      .set('Authorization', `Bearer ${adminJwt}`)
      .send({ roleKey: 'MODERATOR', reason: 'Approved operations moderator onboarding' });
    expect(adminModOk.status).toBe(200);

    const adminEscalateFail = await request(app)
      .post(`/api/v1/admin/users/${customerId}/roles`)
      .set('Authorization', `Bearer ${adminJwt}`)
      .send({ roleKey: 'SUPER_ADMIN', reason: 'Should be rejected for non-super-admin' });
    expect(adminEscalateFail.status).toBe(403);

    // SUPER_ADMIN can assign ADMIN
    const superAssignOk = await request(app)
      .post(`/api/v1/admin/users/${customerId}/roles`)
      .set('Authorization', `Bearer ${superJwt}`)
      .send({ roleKey: 'ADMIN', reason: 'Authorized platform administrator promotion' });
    expect(superAssignOk.status).toBe(200);
  });

  it('enforces endpoint rate limits and account lockout (Scenario #22)', async () => {
    const strictApp = createApp({
      env,
      logger,
      pool,
      db,
      valkey,
      emailPort: emailAdapter,
      smsPort: smsAdapter,
      authRateLimitMax: 3,
      authRateLimitPrefix: `rl:test:strict:${Date.now()}:`,
    });

    await registerAndVerifyUser('locked@fixloop.test');

    for (let i = 0; i < 3; i += 1) {
      const fail = await request(strictApp).post('/api/v1/auth/login').send({
        email: 'locked@fixloop.test',
        password: 'WrongPassword123',
      });
      expect(fail.status).toBe(401);
    }

    const rateLimited = await request(strictApp).post('/api/v1/auth/login').send({
      email: 'locked@fixloop.test',
      password: 'WrongPassword123',
    });
    expect(rateLimited.status).toBe(429);
    expect(rateLimited.body.error.code).toBe('RATE_LIMIT_EXCEEDED');
  });
});
