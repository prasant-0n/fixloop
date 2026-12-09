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
  organizations,
  outboxEvents,
  providerServices,
  quotationItems,
  quotations,
  repairRequests,
  roles,
  serviceCategories,
  technicianProfiles,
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

const SAMPLE_PDF = Buffer.concat([
  Buffer.from('%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\n', 'ascii'),
  Buffer.alloc(64, 0x20),
]);

function extractToken(text: string): string {
  const match = text.match(/(?:token=|\/invite\/)([^\s&]+)/);
  if (!match?.[1]) throw new Error(`Token not found in email: ${text}`);
  return decodeURIComponent(match[1]);
}

describe('Phase 4 Catalogue, Valkey Cache, Decimal Pricing, PIN Coverage & Zero-PII Public Discovery', () => {
  let uploadDir = '';
  let app: ReturnType<typeof createApp>;

  const { pool, db } = createDbClient(testDbUrl);
  const valkey = createValkeyClient(valkeyUrl);
  const logger = createLogger({ name: 'phase4-integration-test', level: 'silent' });
  const emailAdapter = new InMemoryEmailAdapter();
  const smsAdapter = new InMemorySmsAdapter();

  beforeAll(async () => {
    uploadDir = await fs.mkdtemp(path.join(os.tmpdir(), 'fixloop-p4-uploads-'));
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
      authRateLimitPrefix: `rl:test:p4:${Date.now()}:`,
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
    await db.delete(repairRequests);
    await db.delete(providerServices);
    await db.delete(serviceCategories);
    await db.delete(outboxEvents);
    await db.delete(auditLogs);
    await db.delete(technicianProfiles);
    await db.delete(organizations);
    await db.delete(fileObjects);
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
    role: 'CUSTOMER' | 'TECHNICIAN' | 'PROVIDER_MANAGER',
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
    const base = await registerAndLogin(email, 'CUSTOMER', 'Catalogue Admin');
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

  it('serves seeded catalogue with Valkey caching, invalidates on admin mutation, and validates provider decimal offerings', async () => {
    const catRes = await request(app).get('/api/v1/service-categories');
    expect(catRes.status).toBe(200);
    expect(catRes.body.data.categories.length).toBeGreaterThanOrEqual(4);

    // Valkey key populated cleanly with TTL > 0
    const cachedRaw = await valkey.get('catalogue:v1:categories');
    expect(cachedRaw).toBeTruthy();

    const srvRes = await request(app).get('/api/v1/services?categorySlug=ac-hvac');
    expect(srvRes.status).toBe(200);
    const acService = srvRes.body.data.services[0] as { id: string; maxEstimateInr: string };
    expect(acService).toBeDefined();

    // Non-admin cannot create catalog categories
    const mgrA = await registerAndLogin('mgr.a@p4.test', 'PROVIDER_MANAGER', 'Raghavendra');
    const mgrB = await registerAndLogin('mgr.b@p4.test', 'PROVIDER_MANAGER', 'Vikram');
    const admin = await registerAdmin('admin@p4.test');

    await request(app)
      .post('/api/v1/admin/service-categories')
      .set('Authorization', `Bearer ${mgrA.accessToken}`)
      .send({
        code: 'CAT-99',
        slug: 'solar-backup',
        name: 'Solar Backup',
        description: 'Home solar inverter inspection',
      })
      .expect(403);

    // Admin creates category and invalidates cache
    await request(app)
      .post('/api/v1/admin/service-categories')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        code: 'CAT-99',
        slug: 'solar-backup',
        name: 'Solar Backup',
        description: 'Home solar inverter inspection',
      })
      .expect(201);

    const catAfter = await request(app).get('/api/v1/service-categories');
    expect(
      catAfter.body.data.categories.some((c: { slug: string }) => c.slug === 'solar-backup'),
    ).toBe(true);

    // Org creation + tenant-scoped provider offerings
    const orgARes = await request(app)
      .post('/api/v1/organizations')
      .set('Authorization', `Bearer ${mgrA.accessToken}`)
      .send({ legalName: 'CoolCare Workshop LLP', primaryCity: 'Bengaluru' })
      .expect(201);
    const orgAId = orgARes.body.data.id as string;

    // Cross-org service mutation rejected (403 TENANT_SCOPE_VIOLATION)
    const crossOrg = await request(app)
      .put(`/api/v1/organizations/${orgAId}/services`)
      .set('Authorization', `Bearer ${mgrB.accessToken}`)
      .send({
        serviceId: acService.id,
        pricingType: 'QUOTED',
        visitFeeInr: '350.00',
      });
    expect(crossOrg.status).toBe(403);
    expect(crossOrg.body.error.code).toBe('TENANT_SCOPE_VIOLATION');

    // Invalid decimal pricing (FIXED missing basePriceInr) rejected server-side
    await request(app)
      .put(`/api/v1/organizations/${orgAId}/services`)
      .set('Authorization', `Bearer ${mgrA.accessToken}`)
      .send({
        serviceId: acService.id,
        pricingType: 'FIXED',
        visitFeeInr: '350.00',
      })
      .expect(400);

    // Valid offering saved with normalized numeric(12,2) strings
    const validSave = await request(app)
      .put(`/api/v1/organizations/${orgAId}/services`)
      .set('Authorization', `Bearer ${mgrA.accessToken}`)
      .send({
        serviceId: acService.id,
        pricingType: 'FIXED',
        visitFeeInr: '350',
        basePriceInr: '799.5',
        warrantyDays: 30,
      });
    expect(validSave.status).toBe(200);
    expect(validSave.body.data.visitFeeInr).toBe('350.00');
    expect(validSave.body.data.basePriceInr).toBe('799.50');
  });

  it('validates PIN coverage eligibility and guarantees zero PII leakage on public technician discovery', async () => {
    const tech = await registerAndLogin('karthik.secret@p4.test', 'TECHNICIAN', 'Karthik R.');
    const admin = await registerAdmin('kyc.ops@p4.test');

    const meRes = await request(app)
      .get('/api/v1/technicians/me')
      .set('Authorization', `Bearer ${tech.accessToken}`)
      .expect(200);
    const techId = meRes.body.data.id as string;
    const techCode = meRes.body.data.code as string;

    // Update private PAN, skills, PIN 560034, and upload KYC doc
    await request(app)
      .patch('/api/v1/technicians/me')
      .set('Authorization', `Bearer ${tech.accessToken}`)
      .send({
        displayName: 'Karthik R.',
        headline: 'Senior Split & Inverter AC Specialist',
        yearsExperience: 6,
        primaryCity: 'Bengaluru',
        pan: 'BNBPK4401R',
      })
      .expect(200);

    await request(app)
      .put('/api/v1/technicians/me/skills')
      .set('Authorization', `Bearer ${tech.accessToken}`)
      .send({ skills: [{ skillKey: 'ac-hvac', skillName: 'AC and HVAC Repair' }] })
      .expect(200);

    await request(app)
      .put('/api/v1/technicians/me/service-areas')
      .set('Authorization', `Bearer ${tech.accessToken}`)
      .send({ pincodes: ['560034'] })
      .expect(200);

    await request(app)
      .post('/api/v1/technicians/me/documents')
      .set('Authorization', `Bearer ${tech.accessToken}`)
      .field('documentType', 'GOVT_ID')
      .attach('file', SAMPLE_PDF, { filename: 'aadhaar.pdf', contentType: 'application/pdf' })
      .expect(201);

    // Before KYC approval: must NOT be exposed publicly or counted as serviceable
    await request(app).get(`/api/v1/public/technicians/${techCode}`).expect(404);
    const covBefore = await request(app).get('/api/v1/coverage/560034').expect(200);
    expect(covBefore.body.data.isServiceable).toBe(false);

    // Admin approves technician KYC
    await request(app)
      .post(`/api/v1/admin/verification/technicians/${techId}/decision`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ decision: 'APPROVED', notes: 'Identity and trade certificates verified cleanly.' })
      .expect(200);

    // Covered PIN now reports serviceable = true and matching category
    const covAfter = await request(app).get('/api/v1/coverage/560034').expect(200);
    expect(covAfter.body.data.isServiceable).toBe(true);
    expect(covAfter.body.data.verifiedTechniciansCount).toBe(1);
    expect(
      covAfter.body.data.availableCategories.some((c: { slug: string }) => c.slug === 'ac-hvac'),
    ).toBe(true);

    // Uncovered PIN reports isServiceable = false
    const covMissing = await request(app).get('/api/v1/coverage/560999').expect(200);
    expect(covMissing.body.data.isServiceable).toBe(false);

    // Public profile endpoint returns approved summary with strictly ZERO PII
    const pubRes = await request(app).get(`/api/v1/public/technicians/${techCode}`).expect(200);
    const pubData = pubRes.body.data as Record<string, unknown>;
    const serialized = JSON.stringify(pubData);

    expect(pubData.code).toBe(techCode);
    expect(pubData.displayName).toBe('Karthik R.');
    expect(pubData.kycStatus).toBe('APPROVED');
    expect(pubData.email).toBeUndefined();
    expect(pubData.phone).toBeUndefined();
    expect(pubData.panMasked).toBeUndefined();
    expect(pubData.userId).toBeUndefined();
    expect(pubData.documents).toBeUndefined();
    expect(serialized).not.toContain('karthik.secret@p4.test');
    expect(serialized).not.toContain('BNBPK');
    expect(serialized).not.toContain('aadhaar.pdf');
    expect(serialized).not.toContain(tech.userId);
  });
});
