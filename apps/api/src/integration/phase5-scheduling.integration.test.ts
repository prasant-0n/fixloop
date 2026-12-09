import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { eq, sql } from 'drizzle-orm';
import { loadApiEnv } from '@fixloop/config';
import { createLogger } from '@fixloop/logger';
import { createDbClient } from '../shared/db/client.js';
import { createValkeyClient } from '../shared/valkey.js';
import { seedRbacCatalog } from '../shared/db/seed-rbac.js';
import {
  auditLogs,
  outboxEvents,
  roles,
  technicianAvailabilityExceptions,
  technicianProfiles,
  technicianWorkingSchedules,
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

function extractToken(text: string): string {
  const match = text.match(/token=([^\s&]+)/);
  if (!match?.[1]) throw new Error(`Token not found in email: ${text}`);
  return decodeURIComponent(match[1]);
}

describe('Phase 5 Availability, IST Scheduling Engine & btree_gist Readiness Integration', () => {
  const { pool, db } = createDbClient(testDbUrl);
  const valkey = createValkeyClient(valkeyUrl);
  const logger = createLogger({ name: 'phase5-integration-test', level: 'silent' });
  const emailAdapter = new InMemoryEmailAdapter();
  const smsAdapter = new InMemorySmsAdapter();

  const env = loadApiEnv({
    NODE_ENV: 'test',
    DATABASE_URL: testDbUrl,
    VALKEY_URL: valkeyUrl,
    WEB_ORIGIN: 'http://localhost:3000',
    JWT_SIGNING_SECRET: 'integration_test_jwt_secret_32_characters',
    REFRESH_TOKEN_HMAC_SECRET: 'integration_test_refresh_secret_32_characters',
  });

  const app = createApp({
    env,
    logger,
    pool,
    db,
    valkey,
    emailPort: emailAdapter,
    smsPort: smsAdapter,
    authRateLimitMax: 200,
    authRateLimitPrefix: `rl:test:p5:${Date.now()}:`,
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
    await db.delete(technicianAvailabilityExceptions);
    await db.delete(technicianWorkingSchedules);
    await db.delete(technicianProfiles);
    await db.delete(outboxEvents);
    await db.delete(auditLogs);
    await db.delete(users);
  });

  afterAll(async () => {
    await Promise.allSettled([pool.end(), valkey.quit()]);
  });

  async function registerAndLogin(
    email: string,
    role: 'CUSTOMER' | 'TECHNICIAN',
    fullName: string,
  ) {
    const reg = await request(app).post('/api/v1/auth/register').send({
      email,
      password: 'ValidPassword123',
      fullName,
      role,
      acceptedPrivacyNotice: true,
      acceptedTerms: true,
    });
    expect(reg.status).toBe(201);
    const token = extractToken(emailAdapter.sent.at(-1)!.text);
    await request(app).post('/api/v1/auth/verify-email').send({ token }).expect(200);
    const login = await request(app).post('/api/v1/auth/login').send({
      email,
      password: 'ValidPassword123',
    });
    expect(login.status).toBe(200);
    return {
      userId: reg.body.data.userId as string,
      accessToken: login.body.data.accessToken as string,
    };
  }

  async function registerAdmin(email: string) {
    const base = await registerAndLogin(email, 'CUSTOMER', 'Schedule Admin');
    const [adminRole] = await db.select().from(roles).where(eq(roles.key, 'ADMIN')).limit(1);
    await db.insert(userRoleAssignments).values({
      userId: base.userId,
      roleId: adminRole!.id,
      assignedBy: base.userId,
    });
    const login = await request(app).post('/api/v1/auth/login').send({
      email,
      password: 'ValidPassword123',
    });
    return { userId: base.userId, accessToken: login.body.data.accessToken as string };
  }

  it('verifies PostgreSQL btree_gist extension and computes real-time IST slots minus holidays and partial blocks', async () => {
    // 1. Verify btree_gist extension installed for atomic Phase 8 exclusion constraints
    const extResult = await db.execute(
      sql`SELECT extname FROM pg_extension WHERE extname = 'btree_gist'`,
    );
    expect(extResult.rows.length).toBe(1);

    const techA = await registerAndLogin('tech.sched.a@p5.test', 'TECHNICIAN', 'Karthik R.');
    const techB = await registerAndLogin('tech.sched.b@p5.test', 'TECHNICIAN', 'Suresh M.');
    const admin = await registerAdmin('admin.sched@p5.test');

    const meA = await request(app)
      .get('/api/v1/technicians/me')
      .set('Authorization', `Bearer ${techA.accessToken}`)
      .expect(200);
    const techAId = meA.body.data.id as string;
    const techACode = meA.body.data.code as string;

    // Provision Tech B too
    await request(app)
      .get('/api/v1/technicians/me')
      .set('Authorization', `Bearer ${techB.accessToken}`)
      .expect(200);

    // Unapproved technician availability stays hidden
    await request(app)
      .get(`/api/v1/technicians/${techACode}/availability?from=2099-01-01&to=2099-01-02`)
      .expect(404);

    // Approve Tech A
    await request(app)
      .post(`/api/v1/admin/verification/technicians/${techAId}/decision`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ decision: 'APPROVED', notes: 'Approved for scheduling tests.' })
      .expect(200);

    // Save weekly schedule: Mon-Fri 09:00-13:00 (break 11:00-12:00), Sat & Sun off
    const daysPayload = Array.from({ length: 7 }, (_, dayOfWeek) => ({
      dayOfWeek,
      isEnabled: dayOfWeek >= 1 && dayOfWeek <= 5,
      startTimeLocal: '09:00',
      endTimeLocal: '13:00',
      breakStartLocal: '11:00',
      breakEndLocal: '12:00',
      slotDurationMinutes: 60,
    }));

    const saveSched = await request(app)
      .put('/api/v1/technicians/me/working-schedule')
      .set('Authorization', `Bearer ${techA.accessToken}`)
      .send({ days: daysPayload })
      .expect(200);
    expect(saveSched.body.data.serviceTimezone).toBe('Asia/Kolkata');

    // Add full holiday off on 2099-01-02 (Friday) and partial block 09:00-10:00 on 2099-01-01 (Thursday)
    const holidayRes = await request(app)
      .post('/api/v1/technicians/me/availability-exceptions')
      .set('Authorization', `Bearer ${techA.accessToken}`)
      .send({
        exceptionDate: '2099-01-02',
        exceptionType: 'HOLIDAY_OFF',
        reason: 'Annual leave',
      })
      .expect(201);

    await request(app)
      .post('/api/v1/technicians/me/availability-exceptions')
      .set('Authorization', `Bearer ${techA.accessToken}`)
      .send({
        exceptionDate: '2099-01-01',
        exceptionType: 'PARTIAL_BLOCK',
        startTimeLocal: '09:00',
        endTimeLocal: '10:00',
        reason: 'Morning errand',
      })
      .expect(201);

    // Compute live slots from 2099-01-01 (Thu) to 2099-01-03 (Sat)
    const availRes = await request(app)
      .get(`/api/v1/technicians/${techACode}/availability?from=2099-01-01&to=2099-01-03`)
      .expect(200);

    const slots = availRes.body.data.slots as Array<{ dateIst: string; startLocal: string }>;
    // Thu 2099-01-01: 09:00 blocked, 11:00 break -> only 10:00 and 12:00 open!
    // Fri 2099-01-02: HOLIDAY_OFF -> 0 slots
    // Sat 2099-01-03: disabled -> 0 slots
    expect(slots.map((s) => `${s.dateIst} ${s.startLocal}`)).toEqual([
      '2099-01-01 10:00',
      '2099-01-01 12:00',
    ]);

    // Technician B cannot delete Technician A's exception
    await request(app)
      .delete(`/api/v1/technicians/me/availability-exceptions/${holidayRes.body.data.id}`)
      .set('Authorization', `Bearer ${techB.accessToken}`)
      .expect(404);

    // Technician A deletes their holiday exception -> Friday opens cleanly
    await request(app)
      .delete(`/api/v1/technicians/me/availability-exceptions/${holidayRes.body.data.id}`)
      .set('Authorization', `Bearer ${techA.accessToken}`)
      .expect(200);

    const afterDelete = await request(app)
      .get(`/api/v1/technicians/${techACode}/availability?from=2099-01-02&to=2099-01-02`)
      .expect(200);
    expect(afterDelete.body.data.slots.map((s: { startLocal: string }) => s.startLocal)).toEqual([
      '09:00',
      '10:00',
      '12:00',
    ]);
  });
});
