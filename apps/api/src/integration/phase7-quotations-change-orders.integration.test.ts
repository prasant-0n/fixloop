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
  idempotencyKeys,
  matchingCandidates,
  matchingRuns,
  noShowRecords,
  organizationMembers,
  organizations,
  outboxEvents,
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

describe('Phase 7 Quotations, Decimal Pricing, Immutability (#11), Expiry (#10) & Change Orders (#12)', () => {
  let uploadDir = '';
  let app: ReturnType<typeof createApp>;

  const { db, pool } = createDbClient(testDbUrl);
  const valkey = createValkeyClient(valkeyUrl);
  const logger = createLogger({ name: 'phase7-quotations-test', level: 'silent' });
  const emailAdapter = new InMemoryEmailAdapter();
  const smsAdapter = new InMemorySmsAdapter();

  beforeAll(async () => {
    uploadDir = await fs.mkdtemp(path.join(os.tmpdir(), 'fixloop-p7-uploads-'));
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
      authRateLimitPrefix: `rl:test:p7:${Date.now()}:`,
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
    await db.delete(serviceCategories);
    await db.delete(userAddresses);
    await db.delete(technicianServiceAreas);
    await db.delete(technicianSkills);
    await db.delete(technicianProfiles);
    await db.delete(organizationMembers);
    await db.delete(organizations);
    await db.delete(outboxEvents);
    await db.delete(auditLogs);
    await db.delete(users);
    await valkey.del('catalogue:v1:categories', 'catalogue:v1:services:all');
    await seedCatalogueCatalog(db);
  });

  afterAll(async () => {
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
    await db.delete(userAddresses);
    await db.delete(technicianServiceAreas);
    await db.delete(technicianSkills);
    await db.delete(technicianProfiles);
    await db.delete(organizationMembers);
    await db.delete(organizations);
    await db.delete(outboxEvents);
    await db.delete(auditLogs);
    await db.delete(users);
    await Promise.allSettled([pool.end(), valkey.quit()]);
    if (uploadDir) {
      await fs.rm(uploadDir, { recursive: true, force: true });
    }
  });

  async function registerAndLogin(
    email: string,
    role: 'CUSTOMER' | 'TECHNICIAN',
    fullName: string,
  ): Promise<{ userId: string; accessToken: string }> {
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
    const base = await registerAndLogin(email, 'CUSTOMER', 'Admin Reviewer');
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
    expect(login.status).toBe(200);
    return { userId: base.userId, accessToken: login.body.data.accessToken as string };
  }

  async function setupApprovedAcTech(email: string, name: string, adminToken: string) {
    const user = await registerAndLogin(email, 'TECHNICIAN', name);
    const me = await request(app)
      .get('/api/v1/technicians/me')
      .set('Authorization', `Bearer ${user.accessToken}`)
      .expect(200);
    await request(app)
      .put('/api/v1/technicians/me/skills')
      .set('Authorization', `Bearer ${user.accessToken}`)
      .send({ skills: [{ skillKey: 'ac-hvac', skillName: 'AC and HVAC Repair' }] })
      .expect(200);
    await request(app)
      .put('/api/v1/technicians/me/service-areas')
      .set('Authorization', `Bearer ${user.accessToken}`)
      .send({ pincodes: ['560034'] })
      .expect(200);
    await request(app)
      .post(`/api/v1/admin/verification/technicians/${me.body.data.id}/decision`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'APPROVED', notes: 'Approved AC technician' })
      .expect(200);
    return user;
  }

  it('enforces decimal quote versioning, idempotent acceptance snapshot, DB/API immutability (#11), expiry (#10), and change order approval (#12)', async () => {
    const admin = await registerAdmin('admin.p7@test.in');
    const cust = await registerAndLogin('customer.p7@test.in', 'CUSTOMER', 'Rohan Verma');
    const intruderCust = await registerAndLogin('other.p7@test.in', 'CUSTOMER', 'Other Customer');
    const techA = await setupApprovedAcTech('techa.p7@test.in', 'Karthik AC', admin.accessToken);
    const techB = await setupApprovedAcTech('techb.p7@test.in', 'Vikram AC', admin.accessToken);

    // Uninvited technician outside the request pool cannot quote
    const techUninvited = await registerAndLogin(
      'uninvited.p7@test.in',
      'TECHNICIAN',
      'Other Tech',
    );
    const uninvitedProfile = await request(app)
      .get('/api/v1/technicians/me')
      .set('Authorization', `Bearer ${techUninvited.accessToken}`)
      .expect(200);
    await request(app)
      .post(`/api/v1/admin/verification/technicians/${uninvitedProfile.body.data.id}/decision`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ decision: 'APPROVED', notes: 'Verified outside PIN' })
      .expect(200);

    const srvRes = await request(app).get('/api/v1/services?categorySlug=ac-hvac').expect(200);
    const acServiceId = srvRes.body.data.services[0].id as string;

    const addrRes = await request(app)
      .post('/api/v1/customer/addresses')
      .set('Authorization', `Bearer ${cust.accessToken}`)
      .send({
        label: 'Home',
        streetLine1: '18, 4th Block Koramangala',
        city: 'Bengaluru',
        state: 'Karnataka',
        pincode: '560034',
      })
      .expect(201);

    const reqRes = await request(app)
      .post('/api/v1/repair-requests')
      .set('Authorization', `Bearer ${cust.accessToken}`)
      .send({
        serviceId: acServiceId,
        addressId: addrRes.body.data.id,
        title: 'Split AC evaporator icing and cooling loss',
        description: 'Indoor unit freezes over after 25 minutes and blows warm humid air.',
        urgency: 'STANDARD',
        preferredDateIst: '2099-01-01',
        preferredStartLocal: '10:00',
        preferredEndLocal: '12:00',
        submitImmediately: true,
      })
      .expect(201);
    const reqId = reqRes.body.data.id as string;
    expect(reqRes.body.data.candidatesOfferedCount).toBe(2);

    // Uninvited tech rejected
    await request(app)
      .post(`/api/v1/repair-requests/${reqId}/quotes`)
      .set('Authorization', `Bearer ${techUninvited.accessToken}`)
      .send({
        items: [
          {
            itemType: 'VISIT_FEE',
            description: 'Visit',
            quantity: '1.00',
            unitPriceInr: '199.00',
          },
        ],
        scopeNotes: 'Standard AC diagnosis check',
      })
      .expect(403);

    // Tech A creates DRAFT quote, updates it via PATCH, and submits
    const draftRes = await request(app)
      .post(`/api/v1/repair-requests/${reqId}/quotes`)
      .set('Authorization', `Bearer ${techA.accessToken}`)
      .send({
        items: [
          {
            itemType: 'VISIT_FEE',
            description: 'Inspection & static pressure check',
            quantity: '1.00',
            unitPriceInr: '199.00',
          },
          {
            itemType: 'LABOUR',
            description: 'Chemical coil wash',
            quantity: '1.00',
            unitPriceInr: '450.00',
          },
        ],
        scopeNotes: 'Includes indoor coil wash and drain line vacuum flush.',
        submitImmediately: false,
      })
      .expect(201);
    const draftQId = draftRes.body.data.id as string;
    expect(draftRes.body.data.status).toBe('DRAFT');
    expect(draftRes.body.data.totalInr).toBe('649.00');

    const patchedDraft = await request(app)
      .patch(`/api/v1/quotations/${draftQId}`)
      .set('Authorization', `Bearer ${techA.accessToken}`)
      .send({
        items: [
          {
            itemType: 'VISIT_FEE',
            description: 'Inspection & static pressure check',
            quantity: '1.00',
            unitPriceInr: '199.00',
          },
          {
            itemType: 'LABOUR',
            description: 'Full split unit wet servicing',
            quantity: '1.00',
            unitPriceInr: '600.00',
          },
        ],
        discountInr: '49.00',
      })
      .expect(200);
    expect(patchedDraft.body.data.totalInr).toBe('750.00');

    const submittedV1 = await request(app)
      .post(`/api/v1/quotations/${draftQId}/submit`)
      .set('Authorization', `Bearer ${techA.accessToken}`)
      .expect(200);
    expect(submittedV1.body.data.status).toBe('SUBMITTED');

    // Tech B submits competing quote
    const techBQuote = await request(app)
      .post(`/api/v1/repair-requests/${reqId}/quotes`)
      .set('Authorization', `Bearer ${techB.accessToken}`)
      .send({
        items: [
          {
            itemType: 'LABOUR',
            description: 'Comprehensive AC service',
            quantity: '1.00',
            unitPriceInr: '950.00',
          },
        ],
        scopeNotes: 'Complete indoor/outdoor servicing with fin comb cleanup.',
        submitImmediately: true,
      })
      .expect(201);
    const techBQuoteId = techBQuote.body.data.id as string;

    // Customer requests revision on Tech A v1 -> v1 becomes SUPERSEDED
    const revReq = await request(app)
      .post(`/api/v1/quotations/${draftQId}/request-revision`)
      .set('Authorization', `Bearer ${cust.accessToken}`)
      .send({ note: 'Please itemize flare nut replacement separately.' })
      .expect(200);
    expect(revReq.body.data.status).toBe('SUPERSEDED');

    // Tech A submits child revision v2
    const v2Res = await request(app)
      .post(`/api/v1/repair-requests/${reqId}/quotes`)
      .set('Authorization', `Bearer ${techA.accessToken}`)
      .send({
        parentQuotationId: draftQId,
        items: [
          {
            itemType: 'VISIT_FEE',
            description: 'Inspection fee',
            quantity: '1.00',
            unitPriceInr: '199.00',
          },
          {
            itemType: 'LABOUR',
            description: 'Split AC servicing & pressure test',
            quantity: '1.00',
            unitPriceInr: '600.00',
          },
          {
            itemType: 'PART',
            description: 'Brass flare nut set',
            quantity: '2.00',
            unitPriceInr: '110.25',
          },
        ],
        discountInr: '19.50',
        taxInr: '0.00',
        scopeNotes: 'Revised quote including brass flare nuts and pressure test.',
        submitImmediately: true,
      })
      .expect(201);
    const v2Id = v2Res.body.data.id as string;
    expect(v2Res.body.data.version).toBe(2);
    expect(v2Res.body.data.parentQuotationId).toBe(draftQId);
    // 199 + 600 + 220.50 - 19.50 = 1000.00
    expect(v2Res.body.data.totalInr).toBe('1000.00');

    // Scenario #10: Expired quote cannot be accepted
    await db
      .update(quotations)
      .set({ validUntil: new Date(Date.now() - 60_000) })
      .where(eq(quotations.id, techBQuoteId));
    const expiredAccept = await request(app)
      .post(`/api/v1/quotations/${techBQuoteId}/accept`)
      .set('Authorization', `Bearer ${cust.accessToken}`)
      .set('Idempotency-Key', 'idem-expired-quote-0001')
      .send({})
      .expect(422);
    expect(expiredAccept.body.error.code).toBe('QUOTATION_EXPIRED');

    // Restore a fresh competing SUBMITTED quote from Tech B to verify auto-rejection on acceptance
    const techBFresh = await request(app)
      .post(`/api/v1/repair-requests/${reqId}/quotes`)
      .set('Authorization', `Bearer ${techB.accessToken}`)
      .send({
        parentQuotationId: techBQuoteId,
        items: [
          {
            itemType: 'LABOUR',
            description: 'Revised comprehensive AC service',
            quantity: '1.00',
            unitPriceInr: '920.00',
          },
        ],
        scopeNotes: 'Updated quote for same-day AC check and wash.',
        submitImmediately: true,
      })
      .expect(201);
    const techBFreshId = techBFresh.body.data.id as string;

    // Missing Idempotency-Key fails validation
    await request(app)
      .post(`/api/v1/quotations/${v2Id}/accept`)
      .set('Authorization', `Bearer ${cust.accessToken}`)
      .send({})
      .expect(400);

    // Accept v2 atomically with Idempotency-Key
    const acceptKey = 'idem-accept-quote-v2-1001';
    const acceptRes = await request(app)
      .post(`/api/v1/quotations/${v2Id}/accept`)
      .set('Authorization', `Bearer ${cust.accessToken}`)
      .set('Idempotency-Key', acceptKey)
      .send({})
      .expect(200);
    expect(acceptRes.body.data.status).toBe('ACCEPTED');
    expect(acceptRes.body.data.acceptedSnapshot).toBeTruthy();

    // Replaying identical Idempotency-Key returns cached 200 with header
    const replayRes = await request(app)
      .post(`/api/v1/quotations/${v2Id}/accept`)
      .set('Authorization', `Bearer ${cust.accessToken}`)
      .set('Idempotency-Key', acceptKey)
      .send({})
      .expect(200);
    expect(replayRes.headers['idempotent-replayed']).toBe('true');
    expect(replayRes.body.data.id).toBe(v2Id);

    // Reusing same Idempotency-Key with different payload returns 422
    const mismatchRes = await request(app)
      .post(`/api/v1/quotations/${v2Id}/accept`)
      .set('Authorization', `Bearer ${cust.accessToken}`)
      .set('Idempotency-Key', acceptKey)
      .send({ unexpectedTamper: true })
      .expect(422);
    expect(mismatchRes.body.error.code).toBe('IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_PAYLOAD');

    // Competing Tech B quote was automatically REJECTED
    const competingAfter = await request(app)
      .get(`/api/v1/quotations/${techBFreshId}`)
      .set('Authorization', `Bearer ${techB.accessToken}`)
      .expect(200);
    expect(competingAfter.body.data.status).toBe('REJECTED');

    // Scenario #11: Accepted quotation cannot be edited via API or direct PostgreSQL UPDATE
    const apiEditRes = await request(app)
      .patch(`/api/v1/quotations/${v2Id}`)
      .set('Authorization', `Bearer ${techA.accessToken}`)
      .send({ scopeNotes: 'Silent price tamper attempt' })
      .expect(409);
    expect(apiEditRes.body.error.code).toBe('QUOTATION_IMMUTABLE');

    await expect(
      pool.query(`UPDATE quotations SET total_inr = '1.00' WHERE id = $1`, [v2Id]),
    ).rejects.toThrow(/immutable/i);

    await expect(
      pool.query(`UPDATE quotation_items SET unit_price_inr = '1.00' WHERE quotation_id = $1`, [
        v2Id,
      ]),
    ).rejects.toThrow(/immutable|ACCEPTED/i);

    // Scenario #12: Additional chargeable work requires explicit customer Change Order approval
    const coRes = await request(app)
      .post(`/api/v1/quotations/${v2Id}/change-orders`)
      .set('Authorization', `Bearer ${techA.accessToken}`)
      .send({
        title: 'Replace failed 35 MFD outdoor run capacitor',
        justification: 'Measured 9 MFD on outdoor run capacitor causing compressor thermal trip.',
        items: [
          {
            itemType: 'PART',
            description: '35 MFD heavy-duty capacitor',
            quantity: '1.00',
            unitPriceInr: '420.00',
          },
          {
            itemType: 'LABOUR',
            description: 'Capacitor wiring replacement',
            quantity: '1.00',
            unitPriceInr: '180.00',
          },
        ],
        taxInr: '0.00',
      })
      .expect(201);
    const coId = coRes.body.data.id as string;
    expect(coRes.body.data.status).toBe('PROPOSED');
    expect(coRes.body.data.additionalTotalInr).toBe('600.00');

    // While PROPOSED, approvedAdditionalTotalInr MUST remain 0.00
    const beforeCoApproval = await request(app)
      .get(`/api/v1/quotations/${v2Id}/change-orders`)
      .set('Authorization', `Bearer ${cust.accessToken}`)
      .expect(200);
    expect(beforeCoApproval.body.data.approvedAdditionalTotalInr).toBe('0.00');

    // Non-owner customer cannot approve Change Order
    await request(app)
      .post(`/api/v1/change-orders/${coId}/respond`)
      .set('Authorization', `Bearer ${intruderCust.accessToken}`)
      .send({ decision: 'APPROVED' })
      .expect(403);

    // Owner customer approves Change Order -> approvedAdditionalTotalInr updates to 600.00
    const coApproved = await request(app)
      .post(`/api/v1/change-orders/${coId}/respond`)
      .set('Authorization', `Bearer ${cust.accessToken}`)
      .send({ decision: 'APPROVED', note: 'Approved capacitor swap on site' })
      .expect(200);
    expect(coApproved.body.data.status).toBe('APPROVED');

    const afterCoApproval = await request(app)
      .get(`/api/v1/quotations/${v2Id}/change-orders`)
      .set('Authorization', `Bearer ${cust.accessToken}`)
      .expect(200);
    expect(afterCoApproval.body.data.approvedAdditionalTotalInr).toBe('600.00');

    // Second response attempt rejected cleanly with 409
    await request(app)
      .post(`/api/v1/change-orders/${coId}/respond`)
      .set('Authorization', `Bearer ${cust.accessToken}`)
      .send({ decision: 'REJECTED' })
      .expect(409);

    const events = await db.select().from(outboxEvents);
    expect(events.some((e) => e.eventName === 'QuotationSubmitted')).toBe(true);
    expect(events.some((e) => e.eventName === 'QuotationRevisionRequested')).toBe(true);
    expect(events.some((e) => e.eventName === 'QuotationAccepted')).toBe(true);
    expect(events.some((e) => e.eventName === 'ChangeOrderProposed')).toBe(true);
    expect(events.some((e) => e.eventName === 'ChangeOrderResponded')).toBe(true);
  });
});
