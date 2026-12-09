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
  disputeEvents,
  disputeEvidence,
  disputes,
  fileObjects,
  idempotencyKeys,
  matchingCandidates,
  matchingRuns,
  noShowRecords,
  notificationDeliveries,
  notificationPreferences,
  notifications,
  organizationMembers,
  organizations,
  outboxEvents,
  processedEvents,
  providerServices,
  quotationItems,
  quotations,
  repairRequestAttachments,
  repairRequests,
  reviews,
  roles,
  serviceCategories,
  serviceEvidence,
  supportTicketMessages,
  supportTickets,
  technicianProfiles,
  technicianServiceAreas,
  technicianSkills,
  userAddresses,
  userBlocks,
  userReports,
  userRoleAssignments,
  users,
} from '../shared/db/schema/index.js';
import { InMemoryEmailAdapter } from '../shared/notifications/email.port.js';
import { InMemorySmsAdapter } from '../shared/notifications/sms.port.js';
import { LocalDiskStorageAdapter } from '../shared/storage/local-disk-storage.adapter.js';
import { createApp } from '../app.js';
import { evaluateMatchingCandidates } from '../modules/requests/matching.engine.js';

const testDbUrl =
  process.env.TEST_DATABASE_URL ??
  'postgresql://fixloop_migrator:fixloop_migrator_dev_pw@127.0.0.1:5433/fixloop_test';
const valkeyUrl = process.env.VALKEY_URL ?? 'redis://:fixloop_valkey_dev_pw@127.0.0.1:6379';

const SAMPLE_PNG_BUFFER = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);

function extractToken(text: string): string {
  const match = text.match(/token=([^\s&]+)/);
  if (!match?.[1]) throw new Error(`Token not found in email: ${text}`);
  return decodeURIComponent(match[1]);
}

describe('Phase 10 Reviews (#14, #15), Independent Disputes (#16), Internal Notes Isolation, Support SLA & User Blocks', () => {
  let uploadDir = '';
  let app: ReturnType<typeof createApp>;

  const { db, pool } = createDbClient(testDbUrl);
  const valkey = createValkeyClient(valkeyUrl);
  const logger = createLogger({ name: 'phase10-trust-test', level: 'silent' });
  const emailAdapter = new InMemoryEmailAdapter();
  const smsAdapter = new InMemorySmsAdapter();

  beforeAll(async () => {
    uploadDir = await fs.mkdtemp(path.join(os.tmpdir(), 'fixloop-p10-uploads-'));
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
      authRateLimitPrefix: `rl:test:p10:${Date.now()}:`,
    });

    if (valkey.status === 'wait') {
      await valkey.connect();
    }
    await seedRbacCatalog(db);
    await seedCatalogueCatalog(db);
  });

  async function cleanAll() {
    await db.delete(userBlocks);
    await db.delete(userReports);
    await db.delete(supportTicketMessages);
    await db.delete(supportTickets);
    await db.delete(disputeEvents);
    await db.delete(disputeEvidence);
    await db.delete(disputes);
    await db.delete(reviews);
    await db.delete(notificationDeliveries);
    await db.delete(notifications);
    await db.delete(notificationPreferences);
    await db.delete(processedEvents);
    await db.delete(outboxEvents);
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

  async function registerAndVerify(
    email: string,
    role: 'CUSTOMER' | 'TECHNICIAN',
    fullName: string,
  ): Promise<{ accessToken: string; userId: string }> {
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

    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ email, password: 'ValidPassword123' })
      .expect(200);

    return {
      userId: reg.body.data.userId as string,
      accessToken: login.body.data.accessToken as string,
    };
  }

  async function registerElevatedStaff(email: string, roleKey: 'ADMIN' | 'SUPPORT_AGENT') {
    const base = await registerAndVerify(email, 'CUSTOMER', `Staff ${roleKey}`);
    const [role] = await db.select().from(roles).where(eq(roles.key, roleKey)).limit(1);
    await db.insert(userRoleAssignments).values({
      userId: base.userId,
      roleId: role!.id,
      assignedBy: base.userId,
    });
    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ email, password: 'ValidPassword123' })
      .expect(200);
    return {
      userId: base.userId,
      accessToken: login.body.data.accessToken as string,
    };
  }

  it('enforces review eligibility (#14), duplicate guard (#15), independent dispute lifecycle (#16), strict internal note stripping, support SLA & user blocks', async () => {
    const admin = await registerElevatedStaff('admin.p10@fixloop.local', 'ADMIN');
    const staff = await registerElevatedStaff('support.p10@fixloop.local', 'SUPPORT_AGENT');
    const customer = await registerAndVerify(
      'cust.p10@fixloop.local',
      'CUSTOMER',
      'Ananya Customer',
    );
    const outsider = await registerAndVerify(
      'outsider.p10@fixloop.local',
      'CUSTOMER',
      'Outsider User',
    );
    const techUser = await registerAndVerify(
      'tech.p10@fixloop.local',
      'TECHNICIAN',
      'Karthik Technician',
    );

    const meRes = await request(app)
      .get('/api/v1/technicians/me')
      .set('Authorization', `Bearer ${techUser.accessToken}`)
      .expect(200);
    const technicianId = meRes.body.data.id as string;
    const technicianCode = meRes.body.data.code as string;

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
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ decision: 'APPROVED', notes: 'Approved Phase 10 test specialist' })
      .expect(200);

    const fixedSrvRes = await request(app)
      .get('/api/v1/services?categorySlug=electrical')
      .expect(200);
    const fixedService = (
      fixedSrvRes.body.data.services as Array<{ id: string; pricingModel: string }>
    ).find((s) => s.pricingModel === 'FIXED')!;

    const addrRes = await request(app)
      .post('/api/v1/customer/addresses')
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .send({
        label: 'Home',
        streetLine1: '12 4th Block Koramangala',
        city: 'Bengaluru',
        state: 'Karnataka',
        pincode: '560034',
      })
      .expect(201);
    const addressId = addrRes.body.data.id as string;

    // Create FIXED_PRICE booking & accept as approved technician
    const bkgRes = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .set('Idempotency-Key', 'p10-create-booking-1')
      .send({
        mode: 'FIXED_PRICE',
        serviceId: fixedService.id,
        addressId,
        scheduledDateIst: '2099-02-01',
        scheduledStartLocal: '10:00',
        scheduledEndLocal: '12:00',
      })
      .expect(201);
    const bookingId = bkgRes.body.data.id as string;

    await request(app)
      .post(`/api/v1/bookings/${bookingId}/accept`)
      .set('Authorization', `Bearer ${techUser.accessToken}`)
      .set('Idempotency-Key', 'p10-accept-1')
      .send({})
      .expect(200);

    // #14: Attempt review while CONFIRMED (ineligible) -> rejects 422 REVIEW_NOT_ELIGIBLE
    const ineligibleReview = await request(app)
      .post(`/api/v1/bookings/${bookingId}/reviews`)
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .set('Idempotency-Key', 'p10-review-early')
      .send({ rating: 5, comment: 'Trying to review before job completes.' })
      .expect(422);
    expect(ineligibleReview.body.error.code).toBe('REVIEW_NOT_ELIGIBLE');

    // Outsider cannot review -> 403
    await request(app)
      .post(`/api/v1/bookings/${bookingId}/reviews`)
      .set('Authorization', `Bearer ${outsider.accessToken}`)
      .set('Idempotency-Key', 'p10-review-outsider')
      .send({ rating: 5, comment: 'Outsider attempt' })
      .expect(403);

    // Mark booking COMPLETED
    await db
      .update(bookings)
      .set({ status: 'COMPLETED', completedAt: new Date() })
      .where(eq(bookings.id, bookingId));

    // Customer submits post-completion review -> 201
    const revRes = await request(app)
      .post(`/api/v1/bookings/${bookingId}/reviews`)
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .set('Idempotency-Key', 'p10-review-valid-1')
      .send({
        rating: 5,
        title: 'Prompt electrical repair',
        comment: 'Technician arrived on schedule and tested load safety cleanly.',
      })
      .expect(201);
    const reviewId = revRes.body.data.id as string;

    // Idempotent replay with identical key returns exact stored response
    const replayRev = await request(app)
      .post(`/api/v1/bookings/${bookingId}/reviews`)
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .set('Idempotency-Key', 'p10-review-valid-1')
      .send({
        rating: 5,
        title: 'Prompt electrical repair',
        comment: 'Technician arrived on schedule and tested load safety cleanly.',
      })
      .expect(201);
    expect(replayRev.body.data.id).toBe(reviewId);

    // #15: Second review for same booking with new Idempotency-Key rejected -> 409 DUPLICATE_REVIEW
    const dupReview = await request(app)
      .post(`/api/v1/bookings/${bookingId}/reviews`)
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .set('Idempotency-Key', 'p10-review-dup-2')
      .send({
        rating: 4,
        comment: 'Attempting duplicate review on the same completed booking.',
      })
      .expect(409);
    expect(dupReview.body.error.code).toBe('DUPLICATE_REVIEW');

    // Technician replies to customer review
    const replyRes = await request(app)
      .post(`/api/v1/reviews/${reviewId}/response`)
      .set('Authorization', `Bearer ${techUser.accessToken}`)
      .send({ response: 'Thank you for choosing FixLoop service.' })
      .expect(200);
    expect(replyRes.body.data.technicianResponse).toBe('Thank you for choosing FixLoop service.');

    // Public reviews summary exposes published rating aggregate
    const pubReviewsRes = await request(app)
      .get(`/api/v1/public/technicians/${technicianCode}/reviews`)
      .expect(200);
    expect(pubReviewsRes.body.data.averageRating).toBe(5);
    expect(pubReviewsRes.body.data.reviewCount).toBe(1);

    // #16 & #11: Independent Dispute lifecycle + evidence upload + strict INTERNAL_NOTE stripping
    const dspRes = await request(app)
      .post(`/api/v1/bookings/${bookingId}/disputes`)
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .set('Idempotency-Key', 'p10-dispute-open-1')
      .send({
        category: 'WARRANTY',
        title: 'Circuit breaker hum after repair',
        description: 'Breaker trips intermittently under full load after installation.',
      })
      .expect(201);
    const disputeId = dspRes.body.data.id as string;
    expect(dspRes.body.data.bookingStatus).toBe('COMPLETED');

    // Outsider cannot inspect dispute -> 403
    await request(app)
      .get(`/api/v1/disputes/${disputeId}`)
      .set('Authorization', `Bearer ${outsider.accessToken}`)
      .expect(403);

    // Non-staff participant cannot write INTERNAL_NOTE -> 403
    await request(app)
      .post(`/api/v1/disputes/${disputeId}/messages`)
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .send({ message: 'Attempted internal note', visibility: 'INTERNAL_NOTE' })
      .expect(403);

    // Customer attaches valid PNG evidence
    const evRes = await request(app)
      .post(`/api/v1/disputes/${disputeId}/evidence`)
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .field('evidenceType', 'PHOTO')
      .field('caption', 'Breaker panel close-up photo')
      .attach('file', SAMPLE_PNG_BUFFER, { filename: 'breaker.png', contentType: 'image/png' })
      .expect(201);
    expect(evRes.body.data.fileId).toBeTruthy();

    // Evidence download scoped strictly to participants & staff
    await request(app)
      .get(evRes.body.data.downloadPath as string)
      .set('Authorization', `Bearer ${outsider.accessToken}`)
      .expect(403);
    await request(app)
      .get(evRes.body.data.downloadPath as string)
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .expect(200);

    // Support staff posts INTERNAL_NOTE and resolves dispute
    await request(app)
      .post(`/api/v1/disputes/${disputeId}/messages`)
      .set('Authorization', `Bearer ${staff.accessToken}`)
      .send({
        message: 'CONFIDENTIAL_STAFF_NOTE: Verify diagnostic photo before follow-up dispatch.',
        visibility: 'INTERNAL_NOTE',
      })
      .expect(200);

    await request(app)
      .post(`/api/v1/admin/disputes/${disputeId}/transition`)
      .set('Authorization', `Bearer ${staff.accessToken}`)
      .send({
        status: 'UNDER_REVIEW',
        reason: 'Assigned to warranty resolution desk for technician follow-up.',
      })
      .expect(200);

    const resolvedDsp = await request(app)
      .post(`/api/v1/admin/disputes/${disputeId}/transition`)
      .set('Authorization', `Bearer ${staff.accessToken}`)
      .send({
        status: 'RESOLVED',
        resolutionOutcome: 'UPHELD_FOR_CUSTOMER',
        reason: 'Follow-up breaker tightening scheduled under 30-day warranty.',
      })
      .expect(200);
    expect(resolvedDsp.body.data.status).toBe('RESOLVED');
    expect(resolvedDsp.body.data.bookingStatus).toBe('COMPLETED');

    // Non-staff views strictly exclude INTERNAL_NOTE events
    const customerDspView = await request(app)
      .get(`/api/v1/disputes/${disputeId}`)
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .expect(200);
    const customerTimelineDump = JSON.stringify(customerDspView.body.data.timeline);
    expect(customerTimelineDump).not.toContain('INTERNAL_NOTE');
    expect(customerTimelineDump).not.toContain('CONFIDENTIAL_STAFF_NOTE');

    const staffDspView = await request(app)
      .get(`/api/v1/disputes/${disputeId}`)
      .set('Authorization', `Bearer ${staff.accessToken}`)
      .expect(200);
    expect(
      (staffDspView.body.data.timeline as Array<{ visibility: string }>).map((t) => t.visibility),
    ).toContain('INTERNAL_NOTE');

    // Verify audit logs & outbox events emitted atomically
    const logs = await db.select().from(auditLogs).where(eq(auditLogs.entityId, disputeId));
    expect(logs.length).toBeGreaterThanOrEqual(2);
    const outboxRows = await db
      .select()
      .from(outboxEvents)
      .where(eq(outboxEvents.aggregateId, disputeId));
    expect(outboxRows.map((o) => o.eventName)).toContain('DisputeOpened');
    expect(outboxRows.map((o) => o.eventName)).toContain('DisputeResolved');

    // Support ticket lifecycle + SLA stamp + internal note exclusion
    const ticketRes = await request(app)
      .post('/api/v1/support/tickets')
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .send({
        category: 'WARRANTY',
        priority: 'HIGH',
        subject: 'Confirming warranty visit arrival window',
        description: 'Requesting confirmation for afternoon warranty technician visit.',
        linkedBookingId: bookingId,
      })
      .expect(201);
    const ticketId = ticketRes.body.data.id as string;

    await request(app)
      .post(`/api/v1/support/tickets/${ticketId}/messages`)
      .set('Authorization', `Bearer ${staff.accessToken}`)
      .send({
        body: 'SECRET_AGENT_MEMO: Confirm spares inventory with workshop first.',
        visibility: 'INTERNAL_NOTE',
      })
      .expect(200);

    await request(app)
      .post(`/api/v1/support/tickets/${ticketId}/messages`)
      .set('Authorization', `Bearer ${staff.accessToken}`)
      .send({
        body: 'Warranty follow-up confirmed for tomorrow 14:00 IST.',
        visibility: 'PUBLIC',
      })
      .expect(200);

    const custTicketView = await request(app)
      .get(`/api/v1/support/tickets/${ticketId}`)
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .expect(200);
    expect(custTicketView.body.data.firstRespondedAt).toBeTruthy();
    expect(JSON.stringify(custTicketView.body.data.messages)).not.toContain('SECRET_AGENT_MEMO');

    // Review reporting & moderation decision (hides review cleanly without altering customer comment)
    await request(app)
      .post(`/api/v1/reviews/${reviewId}/reports`)
      .set('Authorization', `Bearer ${outsider.accessToken}`)
      .send({ reasonCode: 'SPAM', details: 'Reporting review text for moderation verification.' })
      .expect(201);

    const reportsRes = await request(app)
      .get('/api/v1/admin/reports')
      .set('Authorization', `Bearer ${staff.accessToken}`)
      .expect(200);
    const reportId = reportsRes.body.data.reports[0].id as string;

    await request(app)
      .post(`/api/v1/admin/reports/${reportId}/decision`)
      .set('Authorization', `Bearer ${staff.accessToken}`)
      .send({
        status: 'ACTION_TAKEN',
        resolutionNote: 'Hidden pending manual invoice cross-verification by moderation team.',
        hideTargetReview: true,
      })
      .expect(200);

    const pubAfterHide = await request(app)
      .get(`/api/v1/public/technicians/${technicianCode}/reviews`)
      .expect(200);
    expect(pubAfterHide.body.data.reviewCount).toBe(0);

    // User block + matching exclusion
    await request(app)
      .post(`/api/v1/users/${techUser.userId}/block`)
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .send({ reason: 'Exclude from future repair matching' })
      .expect(201);

    const blocksList = await request(app)
      .get('/api/v1/users/me/blocks')
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .expect(200);
    expect(blocksList.body.data.blocks).toHaveLength(1);

    const evalWithBlock = evaluateMatchingCandidates({
      requiredSkillKeys: ['electrical'],
      targetPincode: '560034',
      targetCity: 'Bengaluru',
      candidates: [
        {
          technicianId,
          organizationId: null,
          accountStatus: 'ACTIVE',
          kycStatus: 'APPROVED',
          isAvailableForDispatch: true,
          isBlocked: true,
          skillKeys: ['electrical'],
          servicePincodes: ['560034'],
          primaryCity: 'Bengaluru',
          orgKycStatus: null,
          orgOffersRequestedService: false,
          orgServicePincodes: [],
          activeOpenQuotesCount: 0,
          isScheduleAvailable: true,
        },
      ],
    });
    expect(evalWithBlock[0]?.status).toBe('EXCLUDED');
    expect(evalWithBlock[0]?.excludedReason).toBe('BLOCKED_COUNTERPARTY');
  });
});
