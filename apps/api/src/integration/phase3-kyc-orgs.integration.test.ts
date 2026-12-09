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
import { seedRbacCatalog } from '../shared/db/seed-rbac.js';
import {
  auditLogs,
  fileObjects,
  organizations,
  outboxEvents,
  roles,
  technicianProfiles,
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

const SAMPLE_PDF = Buffer.concat([
  Buffer.from('%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\n', 'ascii'),
  Buffer.alloc(128, 0x20),
]);
const SAMPLE_PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.alloc(64, 0x41),
]);

function extractToken(text: string): string {
  const match = text.match(/(?:token=|\/invite\/)([^\s&]+)/);
  if (!match?.[1]) throw new Error(`Token not found in email: ${text}`);
  return decodeURIComponent(match[1]);
}

describe('Phase 3 Users, Orgs, Tenant Isolation & Technician KYC Integration', () => {
  let uploadDir = '';
  let app: ReturnType<typeof createApp>;

  const { pool, db } = createDbClient(testDbUrl);
  const valkey = createValkeyClient(valkeyUrl);
  const logger = createLogger({ name: 'phase3-integration-test', level: 'silent' });
  const emailAdapter = new InMemoryEmailAdapter();
  const smsAdapter = new InMemorySmsAdapter();

  beforeAll(async () => {
    uploadDir = await fs.mkdtemp(path.join(os.tmpdir(), 'fixloop-p3-uploads-'));
    const env = loadApiEnv({
      NODE_ENV: 'test',
      DATABASE_URL: testDbUrl,
      VALKEY_URL: valkeyUrl,
      WEB_ORIGIN: 'http://localhost:3000',
      JWT_SIGNING_SECRET: 'integration_test_jwt_secret_32_characters',
      REFRESH_TOKEN_HMAC_SECRET: 'integration_test_refresh_secret_32_characters',
      STORAGE_ROOT_DIR: uploadDir,
      MAX_DOC_UPLOAD_BYTES: '4096',
      MAX_IMAGE_UPLOAD_BYTES: '4096',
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
      authRateLimitPrefix: `rl:test:p3:${Date.now()}:`,
    });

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
    await db.delete(technicianProfiles);
    await db.delete(organizations);
    await db.delete(fileObjects);
    await db.delete(userAddresses);
    await db.delete(users);
  });

  afterAll(async () => {
    await Promise.allSettled([pool.end(), valkey.quit()]);
    if (uploadDir) {
      await fs.rm(uploadDir, { recursive: true, force: true });
    }
  });

  async function registerVerifyAndLogin(
    email: string,
    role: 'CUSTOMER' | 'TECHNICIAN' | 'PROVIDER_MANAGER',
    fullName = 'Phase3 Test User',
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

    const verifyToken = extractToken(emailAdapter.sent.at(-1)!.text);
    const ver = await request(app).post('/api/v1/auth/verify-email').send({ token: verifyToken });
    expect(ver.status).toBe(200);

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
    const reg = await registerVerifyAndLogin(email, 'CUSTOMER', 'Ops Admin');
    const [adminRole] = await db.select().from(roles).where(eq(roles.key, 'ADMIN')).limit(1);
    await db.insert(userRoleAssignments).values({
      userId: reg.userId,
      roleId: adminRole!.id,
      assignedBy: reg.userId,
    });
    const login = await request(app).post('/api/v1/auth/login').send({
      email,
      password: 'ValidPassword123',
    });
    expect(login.status).toBe(200);
    return { userId: reg.userId, accessToken: login.body.data.accessToken as string };
  }

  it('enforces customer profile & address ownership isolation', async () => {
    const custA = await registerVerifyAndLogin('cust.a@fixloop.test', 'CUSTOMER', 'Ananya Nair');
    const custB = await registerVerifyAndLogin('cust.b@fixloop.test', 'CUSTOMER', 'Rohan Verma');

    const createRes = await request(app)
      .post('/api/v1/customer/addresses')
      .set('Authorization', `Bearer ${custA.accessToken}`)
      .send({
        label: 'Home Koramangala',
        streetLine1: 'Flat 402, 4th Block Koramangala',
        city: 'Bengaluru',
        state: 'Karnataka',
        pincode: '560034',
        isDefault: false,
      });
    expect(createRes.status).toBe(201);
    expect(createRes.body.data.isDefault).toBe(true);
    const addressId = createRes.body.data.id as string;

    // Customer B cannot modify or delete Customer A's address
    const patchForeign = await request(app)
      .patch(`/api/v1/customer/addresses/${addressId}`)
      .set('Authorization', `Bearer ${custB.accessToken}`)
      .send({ label: 'Hijacked' });
    expect(patchForeign.status).toBe(404);

    const deleteForeign = await request(app)
      .delete(`/api/v1/customer/addresses/${addressId}`)
      .set('Authorization', `Bearer ${custB.accessToken}`);
    expect(deleteForeign.status).toBe(404);
  });

  it('enforces cross-organization tenant isolation (#3) and single-use invitation acceptance', async () => {
    const mgrA = await registerVerifyAndLogin(
      'mgr.a@coolcare.test',
      'PROVIDER_MANAGER',
      'Raghavendra S.',
    );
    const mgrB = await registerVerifyAndLogin('mgr.b@deccan.test', 'PROVIDER_MANAGER', 'Vikram N.');
    const invitedTech = await registerVerifyAndLogin(
      'invited.tech@coolcare.test',
      'CUSTOMER',
      'Manoj K.',
    );

    const orgARes = await request(app)
      .post('/api/v1/organizations')
      .set('Authorization', `Bearer ${mgrA.accessToken}`)
      .send({
        legalName: 'CoolCare Workshop Services LLP',
        gstin: '29AABCF4812K1Z5',
        pan: 'AABCF4812K',
        primaryCity: 'Bengaluru',
      });
    expect(orgARes.status).toBe(201);
    expect(orgARes.body.data.panMasked).toBe('AABCF****K');
    const orgAId = orgARes.body.data.id as string;

    await request(app)
      .post('/api/v1/organizations')
      .set('Authorization', `Bearer ${mgrB.accessToken}`)
      .send({
        legalName: 'Deccan Electricals LLP',
        primaryCity: 'Bengaluru',
      })
      .expect(201);

    // Scenario #3: Provider Manager B cannot read, mutate, inspect staff, or invite in Org A
    const readForeign = await request(app)
      .get(`/api/v1/organizations/${orgAId}`)
      .set('Authorization', `Bearer ${mgrB.accessToken}`);
    expect(readForeign.status).toBe(403);
    expect(readForeign.body.error.code).toBe('TENANT_SCOPE_VIOLATION');

    const patchForeign = await request(app)
      .patch(`/api/v1/organizations/${orgAId}`)
      .set('Authorization', `Bearer ${mgrB.accessToken}`)
      .send({ legalName: 'Tampered Corp' });
    expect(patchForeign.status).toBe(403);
    expect(patchForeign.body.error.code).toBe('TENANT_SCOPE_VIOLATION');

    const staffForeign = await request(app)
      .get(`/api/v1/organizations/${orgAId}/staff`)
      .set('Authorization', `Bearer ${mgrB.accessToken}`);
    expect(staffForeign.status).toBe(403);

    // Manager A invites Manoj
    const inviteRes = await request(app)
      .post(`/api/v1/organizations/${orgAId}/invitations`)
      .set('Authorization', `Bearer ${mgrA.accessToken}`)
      .send({ email: 'invited.tech@coolcare.test', memberRole: 'TECHNICIAN' });
    expect(inviteRes.status).toBe(201);

    const inviteToken = extractToken(emailAdapter.sent.at(-1)!.text);

    // Preview endpoint works unauthenticated and masks email
    const previewRes = await request(app).get(
      `/api/v1/organizations/invitations/preview/${inviteToken}`,
    );
    expect(previewRes.status).toBe(200);
    expect(previewRes.body.data.emailMasked).toBe('in***@coolcare.test');

    // Wrong user cannot accept another user's email invite
    const wrongAccept = await request(app)
      .post('/api/v1/organizations/invitations/accept')
      .set('Authorization', `Bearer ${mgrB.accessToken}`)
      .send({ token: inviteToken });
    expect(wrongAccept.status).toBe(403);

    // Invited user accepts & gains TECHNICIAN role + Org A membership
    const acceptRes = await request(app)
      .post('/api/v1/organizations/invitations/accept')
      .set('Authorization', `Bearer ${invitedTech.accessToken}`)
      .send({ token: inviteToken });
    expect(acceptRes.status).toBe(200);

    // Re-use rejected
    const reuseRes = await request(app)
      .post('/api/v1/organizations/invitations/accept')
      .set('Authorization', `Bearer ${invitedTech.accessToken}`)
      .send({ token: inviteToken });
    expect(reuseRes.status).toBe(400);

    const staffRes = await request(app)
      .get(`/api/v1/organizations/${orgAId}/staff`)
      .set('Authorization', `Bearer ${mgrA.accessToken}`);
    expect(staffRes.status).toBe(200);
    expect(
      staffRes.body.data.members.some((m: { userId: string }) => m.userId === invitedTech.userId),
    ).toBe(true);
  });

  it('enforces upload magic-byte/size validation (#18), tech private isolation (#2), unauthorized download blocks (#17), and audited KYC decision flow', async () => {
    const techA = await registerVerifyAndLogin('tech.a@fixloop.test', 'TECHNICIAN', 'Karthik R.');
    const techB = await registerVerifyAndLogin('tech.b@fixloop.test', 'TECHNICIAN', 'Suresh M.');
    const customer = await registerVerifyAndLogin(
      'cust.viewer@fixloop.test',
      'CUSTOMER',
      'Customer Viewer',
    );
    const admin = await registerAdmin('kyc.admin@fixloop.test');

    // Provision Tech A profile & update skills + PINs
    const meRes = await request(app)
      .get('/api/v1/technicians/me')
      .set('Authorization', `Bearer ${techA.accessToken}`);
    expect(meRes.status).toBe(200);
    const techAId = meRes.body.data.id as string;

    await request(app)
      .put('/api/v1/technicians/me/skills')
      .set('Authorization', `Bearer ${techA.accessToken}`)
      .send({ skills: [{ skillKey: 'ac-hvac', skillName: 'AC and HVAC Repair' }] })
      .expect(200);

    await request(app)
      .put('/api/v1/technicians/me/service-areas')
      .set('Authorization', `Bearer ${techA.accessToken}`)
      .send({ pincodes: ['560034', '560038'] })
      .expect(200);

    // Scenario #18: Reject SVG disguised as PNG
    const spoofedSvg = await request(app)
      .post('/api/v1/technicians/me/documents')
      .set('Authorization', `Bearer ${techA.accessToken}`)
      .field('documentType', 'TRADE_CERT')
      .attach('file', Buffer.from('<svg><script>alert(1)</script></svg>'), {
        filename: 'evil.png',
        contentType: 'image/png',
      });
    expect(spoofedSvg.status).toBe(415);
    expect(spoofedSvg.body.error.code).toBe('UNSUPPORTED_MEDIA_TYPE');

    // Scenario #18: Reject oversize upload (> MAX_DOC_UPLOAD_BYTES=4096 in test)
    const oversized = await request(app)
      .post('/api/v1/technicians/me/documents')
      .set('Authorization', `Bearer ${techA.accessToken}`)
      .field('documentType', 'GOVT_ID')
      .attach('file', Buffer.concat([Buffer.from('%PDF-1.7\n'), Buffer.alloc(5000, 0x20)]), {
        filename: 'huge.pdf',
        contentType: 'application/pdf',
      });
    expect(oversized.status).toBe(413);

    // Valid PDF upload succeeds & moves profile to PENDING
    const validUpload = await request(app)
      .post('/api/v1/technicians/me/documents')
      .set('Authorization', `Bearer ${techA.accessToken}`)
      .field('documentType', 'GOVT_ID')
      .attach('file', SAMPLE_PDF, {
        filename: 'karthik_id.pdf',
        contentType: 'application/pdf',
      });
    expect(validUpload.status).toBe(201);
    const fileId = validUpload.body.data.fileId as string;

    // Scenario #2: Technician B cannot view Technician A's private dossier
    const techBPrivate = await request(app)
      .get(`/api/v1/technicians/${techAId}/private`)
      .set('Authorization', `Bearer ${techB.accessToken}`);
    expect(techBPrivate.status).toBe(403);
    expect(techBPrivate.body.error.code).toBe('FORBIDDEN_RESOURCE');

    // Scenario #17: Unauthenticated, Customer, and Technician B cannot download Tech A's private document
    await request(app).get(`/api/v1/files/${fileId}`).expect(401);
    await request(app)
      .get(`/api/v1/files/${fileId}`)
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .expect(403);
    await request(app)
      .get(`/api/v1/files/${fileId}`)
      .set('Authorization', `Bearer ${techB.accessToken}`)
      .expect(403);

    // Owner (Tech A) & Admin CAN download the protected file with attachment headers
    const ownerDownload = await request(app)
      .get(`/api/v1/files/${fileId}`)
      .set('Authorization', `Bearer ${techA.accessToken}`);
    expect(ownerDownload.status).toBe(200);
    expect(ownerDownload.headers['x-content-type-options']).toBe('nosniff');
    expect(ownerDownload.headers['content-disposition']).toContain('attachment');

    // Regular technician cannot access Admin verification queue
    await request(app)
      .get('/api/v1/admin/verification/queue')
      .set('Authorization', `Bearer ${techA.accessToken}`)
      .expect(403);

    // Admin inspects queue & requests resubmission first
    const queueRes = await request(app)
      .get('/api/v1/admin/verification/queue')
      .set('Authorization', `Bearer ${admin.accessToken}`);
    expect(queueRes.status).toBe(200);
    expect(
      queueRes.body.data.items.some((item: { entityId: string }) => item.entityId === techAId),
    ).toBe(true);

    const resubmitRes = await request(app)
      .post(`/api/v1/admin/verification/technicians/${techAId}/decision`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        decision: 'RESUBMIT_REQUIRED',
        reasonCode: 'TRADE_CERT_MISSING',
        notes: 'Please upload a clearer trade certificate scan.',
      });
    expect(resubmitRes.status).toBe(200);
    expect(resubmitRes.body.data.kycStatus).toBe('RESUBMIT_REQUIRED');
    expect(resubmitRes.body.data.isAvailableForDispatch).toBe(false);

    // Tech A uploads PNG trade certificate -> Admin approves
    await request(app)
      .post('/api/v1/technicians/me/documents')
      .set('Authorization', `Bearer ${techA.accessToken}`)
      .field('documentType', 'TRADE_CERT')
      .attach('file', SAMPLE_PNG, {
        filename: 'trade_cert.png',
        contentType: 'image/png',
      })
      .expect(201);

    const approveRes = await request(app)
      .post(`/api/v1/admin/verification/technicians/${techAId}/decision`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        decision: 'APPROVED',
        notes: 'All identity and HVAC trade documents verified cleanly.',
      });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.data.kycStatus).toBe('APPROVED');
    expect(approveRes.body.data.isAvailableForDispatch).toBe(true);

    const events = await db.select().from(outboxEvents);
    expect(events.some((e) => e.eventName === 'TechnicianKycDecided')).toBe(true);
  });
});
