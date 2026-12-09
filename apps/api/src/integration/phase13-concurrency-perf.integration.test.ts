import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { eq } from 'drizzle-orm';
import { loadApiEnv } from '@fixloop/config';
import { createLogger } from '@fixloop/logger';
import { createDbClient } from '../shared/db/client.js';
import { createValkeyClient } from '../shared/valkey.js';
import { seedCatalogueCatalog } from '../shared/db/seed-catalogue.js';
import { seedRbacCatalog } from '../shared/db/seed-rbac.js';
import {
  auditLogs,
  bookingAssignments,
  bookingCancellationRecords,
  bookingEvents,
  bookingRescheduleRequests,
  bookingWarrantySnapshots,
  bookings,
  changeOrderItems,
  changeOrders,
  fileObjects,
  idempotencyKeys,
  matchingCandidates,
  matchingRuns,
  noShowRecords,
  organizationMembers,
  organizations,
  outboxEvents,
  providerServices,
  quotationItems,
  quotations,
  repairRequestAttachments,
  repairRequests,
  roles,
  serviceCategories,
  serviceEvidence,
  technicianProfiles,
  technicianServiceAreas,
  technicianSkills,
  userAddresses,
  userRoleAssignments,
  users,
} from '../shared/db/schema/index.js';
import { InMemoryEmailAdapter } from '../shared/notifications/email.port.js';
import { InMemorySmsAdapter } from '../shared/notifications/sms.port.js';
import { LocalDiskStorageAdapter } from '../shared/storage/local-disk-storage.adapter.js';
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

describe('Phase 13 Gate D Performance SLA & 50-Concurrent-Slot-Booking Exclusion', () => {
  let uploadDir = '';
  let app: ReturnType<typeof createApp>;

  const { db, pool } = createDbClient(testDbUrl);
  const valkey = createValkeyClient(valkeyUrl);
  const logger = createLogger({ name: 'phase13-perf-test', level: 'silent' });
  const emailAdapter = new InMemoryEmailAdapter();
  const smsAdapter = new InMemorySmsAdapter();

  beforeAll(async () => {
    uploadDir = await fs.mkdtemp(path.join(os.tmpdir(), 'fixloop-p13-uploads-'));
    const env = loadApiEnv({
      NODE_ENV: 'test',
      DATABASE_URL: testDbUrl,
      VALKEY_URL: valkeyUrl,
      WEB_ORIGIN: 'http://localhost:3000',
      JWT_SIGNING_SECRET: 'integration_test_jwt_secret_32_characters',
      REFRESH_TOKEN_HMAC_SECRET: 'integration_test_refresh_secret_32_characters',
      STORAGE_ROOT_DIR: uploadDir,
    });

    app = createApp({
      env,
      logger,
      pool,
      db,
      valkey,
      emailPort: emailAdapter,
      smsPort: smsAdapter,
      storagePort: new LocalDiskStorageAdapter(uploadDir),
      authRateLimitMax: 500,
      authRateLimitPrefix: `rl:test:p13:${Date.now()}:`,
    });

    if (valkey.status === 'wait') {
      await valkey.connect();
    }
    await seedRbacCatalog(db);
    await seedCatalogueCatalog(db);
  });

  async function cleanAll() {
    await db.delete(serviceEvidence);
    await db.delete(bookingWarrantySnapshots);
    await db.delete(noShowRecords);
    await db.delete(bookingCancellationRecords);
    await db.delete(bookingRescheduleRequests);
    await db.delete(bookingEvents);
    await db.delete(bookingAssignments);
    await db.delete(bookings);
    await db.delete(changeOrderItems);
    await db.delete(changeOrders);
    await db.delete(quotationItems);
    await db.delete(quotations);
    await db.delete(idempotencyKeys);
    await db.delete(matchingCandidates);
    await db.delete(matchingRuns);
    await db.delete(repairRequestAttachments);
    await db.delete(repairRequests);
    await db.delete(providerServices);
    await db.delete(serviceCategories);
    await db.delete(userAddresses);
    await db.delete(technicianServiceAreas);
    await db.delete(technicianSkills);
    await db.delete(technicianProfiles);
    await db.delete(organizationMembers);
    await db.delete(organizations);
    await db.delete(fileObjects);
    await db.delete(outboxEvents);
    await db.delete(auditLogs);
    await db.delete(users);
  }

  beforeEach(async () => {
    emailAdapter.sent.length = 0;
    smsAdapter.sent.length = 0;
    await cleanAll();
    await valkey.del('catalogue:v1:categories', 'catalogue:v1:services:all');
    await seedCatalogueCatalog(db);
  });

  afterAll(async () => {
    await cleanAll();
    await Promise.allSettled([pool.end(), valkey.quit()]);
    if (uploadDir) {
      await fs.rm(uploadDir, { recursive: true, force: true });
    }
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

  it('enforces 1 win / 49 conflicts / 0 server errors across 50 concurrent slot bookings and meets p95 < 500ms + /metrics', async () => {
    const adminBase = await registerAndLogin('admin.p13@test.in', 'CUSTOMER', 'Admin P13');
    const [adminRole] = await db.select().from(roles).where(eq(roles.key, 'ADMIN')).limit(1);
    await db.insert(userRoleAssignments).values({
      userId: adminBase.userId,
      roleId: adminRole!.id,
      assignedBy: adminBase.userId,
    });
    const adminLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'admin.p13@test.in', password: 'ValidPassword123' })
      .expect(200);
    const adminToken = adminLogin.body.data.accessToken as string;

    const cust = await registerAndLogin('cust.p13@test.in', 'CUSTOMER', 'Load Test Customer');
    const techUser = await registerAndLogin('tech.p13@test.in', 'TECHNICIAN', 'Solo Load Tech');
    const me = await request(app)
      .get('/api/v1/technicians/me')
      .set('Authorization', `Bearer ${techUser.accessToken}`)
      .expect(200);
    const technicianId = me.body.data.id as string;

    await request(app)
      .put('/api/v1/technicians/me/skills')
      .set('Authorization', `Bearer ${techUser.accessToken}`)
      .send({ skills: [{ skillKey: 'electrical', skillName: 'Home Electrical' }] })
      .expect(200);
    await request(app)
      .put('/api/v1/technicians/me/service-areas')
      .set('Authorization', `Bearer ${techUser.accessToken}`)
      .send({ pincodes: ['560034'] })
      .expect(200);
    await request(app)
      .post(`/api/v1/admin/verification/technicians/${technicianId}/decision`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'APPROVED', notes: 'Approved for concurrency test' })
      .expect(200);

    const fixedSrvRes = await request(app)
      .get('/api/v1/services?categorySlug=electrical')
      .expect(200);
    const fixedService = (
      fixedSrvRes.body.data.services as Array<{ id: string; pricingModel: string }>
    ).find((s) => s.pricingModel === 'FIXED')!;

    const addrRes = await request(app)
      .post('/api/v1/customer/addresses')
      .set('Authorization', `Bearer ${cust.accessToken}`)
      .send({
        label: 'Stress Home',
        streetLine1: 'Flat 99, 4th Block Koramangala',
        city: 'Bengaluru',
        state: 'Karnataka',
        pincode: '560034',
      })
      .expect(201);
    const addressId = addrRes.body.data.id as string;

    // Create 50 distinct bookings targeting the exact same IST date/time slot (2099-03-15 10:00-12:00)
    const bookingIds: string[] = [];
    for (let i = 0; i < 50; i++) {
      const bkgRes = await request(app)
        .post('/api/v1/bookings')
        .set('Authorization', `Bearer ${cust.accessToken}`)
        .set('Idempotency-Key', `idem-p13-create-${i}`)
        .send({
          mode: 'FIXED_PRICE',
          serviceId: fixedService.id,
          addressId,
          scheduledDateIst: '2099-03-15',
          scheduledStartLocal: '10:00',
          scheduledEndLocal: '12:00',
        })
        .expect(201);
      bookingIds.push(bkgRes.body.data.id as string);
    }

    // Fire 50 simultaneous slot-acceptance requests for the SAME technician & slot
    const spikeStart = performance.now();
    const responses = await Promise.all(
      bookingIds.map((bookingId, idx) =>
        request(app)
          .post(`/api/v1/bookings/${bookingId}/accept`)
          .set('Authorization', `Bearer ${techUser.accessToken}`)
          .set('Idempotency-Key', `idem-p13-accept-${idx}`)
          .send({}),
      ),
    );
    const spikeDurationMs = performance.now() - spikeStart;

    const statuses = responses.map((r) => r.status);
    const successCount = statuses.filter((s) => s === 200).length;
    const conflictCount = statuses.filter((s) => s === 409).length;
    const serverErrorCount = statuses.filter((s) => s >= 500).length;

    expect(successCount).toBe(1);
    expect(conflictCount).toBe(49);
    expect(serverErrorCount).toBe(0);

    const assignments = await db
      .select()
      .from(bookingAssignments)
      .where(eq(bookingAssignments.technicianId, technicianId));
    expect(assignments).toHaveLength(1);

    // Measure p95 latency across 60 public/health read requests + Prometheus /metrics check
    const readLatenciesMs: number[] = [];
    for (let i = 0; i < 60; i++) {
      const endpoint =
        i % 3 === 0 ? '/api/v1/health/live' : i % 3 === 1 ? '/api/v1/services' : '/metrics';
      const t0 = performance.now();
      const res = await request(app).get(endpoint);
      readLatenciesMs.push(performance.now() - t0);
      expect(res.status).toBe(200);
    }

    readLatenciesMs.sort((a, b) => a - b);
    const p95Index = Math.floor(readLatenciesMs.length * 0.95) - 1;
    const p95Ms = readLatenciesMs[Math.max(0, p95Index)]!;
    expect(p95Ms).toBeLessThan(500);

    const metricsRes = await request(app).get('/metrics').expect(200);
    expect(metricsRes.text).toContain('fixloop_postgres_up 1');
    expect(metricsRes.text).toContain('fixloop_valkey_up 1');
    expect(metricsRes.text).toContain('fixloop_http_requests_total');

    // Emit structured summary line for Gate D evidence
    console.info(
      JSON.stringify({
        gateDConcurrencyProof: {
          concurrentAttempts: 50,
          successCount,
          conflictCount,
          serverErrorCount,
          spikeWallClockMs: Math.round(spikeDurationMs),
          readSamples: readLatenciesMs.length,
          readP95Ms: Number(p95Ms.toFixed(2)),
        },
      }),
    );
  }, 60_000);
});
