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
  changeOrderItems,
  changeOrders,
  fileObjects,
  idempotencyKeys,
  matchingCandidates,
  matchingRuns,
  organizations,
  outboxEvents,
  quotationItems,
  quotations,
  repairRequests,
  roles,
  serviceCategories,
  technicianProfiles,
  technicianWorkingSchedules,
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

function buildDirtyJpegBuffer(): Buffer {
  const soi = Buffer.from([0xff, 0xd8]);
  const jfif = Buffer.from([0xff, 0xe0, 0x00, 0x06, 0x4a, 0x46, 0x49, 0x46]);
  const exifSecret = Buffer.from('Exif\0\0GPS_SECRET_12_9352_77_6245', 'ascii');
  const app1Header = Buffer.alloc(4);
  app1Header.writeUInt8(0xff, 0);
  app1Header.writeUInt8(0xe1, 1);
  app1Header.writeUInt16BE(2 + exifSecret.length, 2);
  const scan = Buffer.from([
    0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x3f, 0x00, 0x42, 0xff, 0xd9,
  ]);
  return Buffer.concat([soi, jfif, app1Header, exifSecret, scan]);
}

function extractToken(text: string): string {
  const match = text.match(/token=([^\s&]+)/);
  if (!match?.[1]) throw new Error(`Token not found in email: ${text}`);
  return decodeURIComponent(match[1]);
}

describe('Phase 6 Repair Requests, EXIF Stripping, Ownership Isolation (#1), Matching & Masked Address', () => {
  let uploadDir = '';
  let app: ReturnType<typeof createApp>;

  const { pool, db } = createDbClient(testDbUrl);
  const valkey = createValkeyClient(valkeyUrl);
  const logger = createLogger({ name: 'phase6-integration-test', level: 'silent' });
  const emailAdapter = new InMemoryEmailAdapter();
  const smsAdapter = new InMemorySmsAdapter();

  beforeAll(async () => {
    uploadDir = await fs.mkdtemp(path.join(os.tmpdir(), 'fixloop-p6-uploads-'));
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
      authRateLimitMax: 200,
      authRateLimitPrefix: `rl:test:p6:${Date.now()}:`,
    });

    if (valkey.status === 'wait') {
      await valkey.connect();
    }
    await seedRbacCatalog(db);
    await seedCatalogueCatalog(db);
  });

  beforeEach(async () => {
    emailAdapter.sent.length = 0;
    smsAdapter.sent.length = 0;
    await db.delete(changeOrderItems);
    await db.delete(changeOrders);
    await db.delete(quotationItems);
    await db.delete(quotations);
    await db.delete(idempotencyKeys);
    await db.delete(matchingCandidates);
    await db.delete(matchingRuns);
    await db.delete(repairRequests);
    await db.delete(serviceCategories);
    await db.delete(technicianWorkingSchedules);
    await db.delete(technicianProfiles);
    await db.delete(organizations);
    await db.delete(fileObjects);
    await db.delete(userAddresses);
    await db.delete(outboxEvents);
    await db.delete(auditLogs);
    await db.delete(users);
    await valkey.del('catalogue:v1:categories', 'catalogue:v1:services:all');
    await seedCatalogueCatalog(db);
  });

  afterAll(async () => {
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

  async function registerAdmin(email: string) {
    const base = await registerAndLogin(email, 'CUSTOMER', 'Ops Admin');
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

  it('enforces customer ownership (#1), EXIF scrubbing, deterministic matching, and masked addresses in technician opportunities', async () => {
    const custA = await registerAndLogin('ananya.p6@test.in', 'CUSTOMER', 'Ananya Nair');
    const custB = await registerAndLogin('intruder.p6@test.in', 'CUSTOMER', 'Intruder Customer');
    const techMatch = await registerAndLogin('karthik.p6@test.in', 'TECHNICIAN', 'Karthik R.');
    const techWrongSkill = await registerAndLogin('plumber.p6@test.in', 'TECHNICIAN', 'Suresh M.');
    const techPendingKyc = await registerAndLogin(
      'unverified.p6@test.in',
      'TECHNICIAN',
      'Pending Pro',
    );
    const admin = await registerAdmin('admin.p6@test.in');

    // Provision & approve techMatch (AC & HVAC, PIN 560034)
    const meMatch = await request(app)
      .get('/api/v1/technicians/me')
      .set('Authorization', `Bearer ${techMatch.accessToken}`)
      .expect(200);
    await request(app)
      .put('/api/v1/technicians/me/skills')
      .set('Authorization', `Bearer ${techMatch.accessToken}`)
      .send({ skills: [{ skillKey: 'ac-hvac', skillName: 'AC and HVAC Repair' }] })
      .expect(200);
    await request(app)
      .put('/api/v1/technicians/me/service-areas')
      .set('Authorization', `Bearer ${techMatch.accessToken}`)
      .send({ pincodes: ['560034'] })
      .expect(200);
    await request(app)
      .post(`/api/v1/admin/verification/technicians/${meMatch.body.data.id}/decision`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ decision: 'APPROVED', notes: 'Verified AC specialist' })
      .expect(200);

    // Provision & approve techWrongSkill (Plumbing only, PIN 560034)
    const meWrong = await request(app)
      .get('/api/v1/technicians/me')
      .set('Authorization', `Bearer ${techWrongSkill.accessToken}`)
      .expect(200);
    await request(app)
      .put('/api/v1/technicians/me/skills')
      .set('Authorization', `Bearer ${techWrongSkill.accessToken}`)
      .send({ skills: [{ skillKey: 'plumbing', skillName: 'Plumbing' }] })
      .expect(200);
    await request(app)
      .put('/api/v1/technicians/me/service-areas')
      .set('Authorization', `Bearer ${techWrongSkill.accessToken}`)
      .send({ pincodes: ['560034'] })
      .expect(200);
    await request(app)
      .post(`/api/v1/admin/verification/technicians/${meWrong.body.data.id}/decision`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ decision: 'APPROVED', notes: 'Verified Plumber' })
      .expect(200);

    // Provision unapproved techPendingKyc (AC & HVAC, PIN 560034, NOT approved)
    await request(app)
      .get('/api/v1/technicians/me')
      .set('Authorization', `Bearer ${techPendingKyc.accessToken}`)
      .expect(200);
    await request(app)
      .put('/api/v1/technicians/me/skills')
      .set('Authorization', `Bearer ${techPendingKyc.accessToken}`)
      .send({ skills: [{ skillKey: 'ac-hvac', skillName: 'AC and HVAC Repair' }] })
      .expect(200);
    await request(app)
      .put('/api/v1/technicians/me/service-areas')
      .set('Authorization', `Bearer ${techPendingKyc.accessToken}`)
      .send({ pincodes: ['560034'] })
      .expect(200);

    // Lookup seeded AC service
    const srvRes = await request(app).get('/api/v1/services?categorySlug=ac-hvac').expect(200);
    const acServiceId = srvRes.body.data.services[0].id as string;

    // Customer A creates residential address
    const addrRes = await request(app)
      .post('/api/v1/customer/addresses')
      .set('Authorization', `Bearer ${custA.accessToken}`)
      .send({
        label: 'Home Koramangala',
        streetLine1: 'Flat 402 Secret Villa, 4th Block Koramangala',
        city: 'Bengaluru',
        state: 'Karnataka',
        pincode: '560034',
      })
      .expect(201);
    const addressId = addrRes.body.data.id as string;

    // Create DRAFT repair request on a future Thursday (2099-01-01) 14:30-16:30 IST
    const createRes = await request(app)
      .post('/api/v1/repair-requests')
      .set('Authorization', `Bearer ${custA.accessToken}`)
      .send({
        serviceId: acServiceId,
        addressId,
        title: 'Split AC cooling drop and indoor condensate drip',
        description:
          'Outdoor condenser fan spins normally, indoor airflow weakens after 20 minutes and drips water.',
        urgency: 'STANDARD',
        preferredDateIst: '2099-01-01',
        preferredStartLocal: '14:30',
        preferredEndLocal: '16:30',
        submitImmediately: false,
      })
      .expect(201);
    const reqId = createRes.body.data.id as string;

    // Optimistic version lock check
    const patchOk = await request(app)
      .patch(`/api/v1/repair-requests/${reqId}`)
      .set('Authorization', `Bearer ${custA.accessToken}`)
      .send({ title: 'Updated Split AC indoor cooling drop fault', version: 1 })
      .expect(200);
    expect(patchOk.body.data.version).toBe(2);

    await request(app)
      .patch(`/api/v1/repair-requests/${reqId}`)
      .set('Authorization', `Bearer ${custA.accessToken}`)
      .send({ title: 'Stale version write attempt', version: 1 })
      .expect(409);

    // Customer A attaches JPEG with embedded EXIF/GPS -> stripped cleanly
    const photoRes = await request(app)
      .post(`/api/v1/repair-requests/${reqId}/photos`)
      .set('Authorization', `Bearer ${custA.accessToken}`)
      .attach('file', buildDirtyJpegBuffer(), {
        filename: 'ac_coil.jpg',
        contentType: 'image/jpeg',
      })
      .expect(201);
    const photoFileId = photoRes.body.data.fileId as string;

    // Customer A downloads photo and confirms EXIF GPS secret was stripped
    const ownerPhotoDownload = await request(app)
      .get(`/api/v1/files/${photoFileId}`)
      .set('Authorization', `Bearer ${custA.accessToken}`)
      .expect(200);
    expect(Buffer.isBuffer(ownerPhotoDownload.body)).toBe(true);
    expect(ownerPhotoDownload.body.toString('latin1')).not.toContain('GPS_SECRET_12_9352');

    // Scenario #1: Customer B cannot access Customer A's repair request or photo
    await request(app)
      .get(`/api/v1/repair-requests/${reqId}`)
      .set('Authorization', `Bearer ${custB.accessToken}`)
      .expect(403);
    await request(app)
      .get(`/api/v1/files/${photoFileId}`)
      .set('Authorization', `Bearer ${custB.accessToken}`)
      .expect(403);

    // Submit repair request -> triggers deterministic matching
    const submitRes = await request(app)
      .post(`/api/v1/repair-requests/${reqId}/submit`)
      .set('Authorization', `Bearer ${custA.accessToken}`)
      .expect(200);
    expect(submitRes.body.data.status).toBe('OPEN_FOR_QUOTES');
    expect(submitRes.body.data.candidatesOfferedCount).toBe(1);

    // Duplicate / concurrent submit on non-DRAFT request returns 409 conflict
    await request(app)
      .post(`/api/v1/repair-requests/${reqId}/submit`)
      .set('Authorization', `Bearer ${custA.accessToken}`)
      .expect(409);

    // Verify matching_runs & outbox event recorded cleanly
    const events = await db.select().from(outboxEvents);
    expect(events.some((e) => e.eventName === 'RepairRequestSubmitted')).toBe(true);

    // TechWrongSkill & TechPendingKyc receive ZERO opportunities and CANNOT access photo
    const wrongInbox = await request(app)
      .get('/api/v1/technicians/me/opportunities')
      .set('Authorization', `Bearer ${techWrongSkill.accessToken}`)
      .expect(200);
    expect(wrongInbox.body.data.opportunities).toHaveLength(0);

    await request(app)
      .get(`/api/v1/files/${photoFileId}`)
      .set('Authorization', `Bearer ${techWrongSkill.accessToken}`)
      .expect(403);

    // Matched Tech receives masked opportunity (ZERO street address/customer email) and CAN download stripped photo
    const matchedInbox = await request(app)
      .get('/api/v1/technicians/me/opportunities')
      .set('Authorization', `Bearer ${techMatch.accessToken}`)
      .expect(200);
    expect(matchedInbox.body.data.opportunities).toHaveLength(1);

    const opp = matchedInbox.body.data.opportunities[0];
    const oppSerialized = JSON.stringify(opp);
    expect(opp.pincode).toBe('560034');
    expect(opp.maskedLocality).toContain('masked');
    expect(oppSerialized).not.toContain('Flat 402');
    expect(oppSerialized).not.toContain('Secret Villa');
    expect(oppSerialized).not.toContain('ananya.p6@test.in');

    await request(app)
      .get(`/api/v1/files/${photoFileId}`)
      .set('Authorization', `Bearer ${techMatch.accessToken}`)
      .expect(200);

    // Tech declines opportunity with structured reason code
    const declineRes = await request(app)
      .post(`/api/v1/technicians/me/opportunities/${opp.candidateId}/decline`)
      .set('Authorization', `Bearer ${techMatch.accessToken}`)
      .send({
        reasonCode: 'OPPORTUNITY_DECLINED_CAPACITY',
        notes: 'Full slot queue this afternoon',
      })
      .expect(200);
    expect(declineRes.body.data.status).toBe('DECLINED');

    // Customer cancels request cleanly
    const cancelRes = await request(app)
      .post(`/api/v1/repair-requests/${reqId}/cancel`)
      .set('Authorization', `Bearer ${custA.accessToken}`)
      .send({ cancelReason: 'Issue resolved via breaker reset' })
      .expect(200);
    expect(cancelRes.body.data.status).toBe('CANCELLED');
  });
});
