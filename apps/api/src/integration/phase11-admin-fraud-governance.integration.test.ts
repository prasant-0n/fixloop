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
  fraudFlags,
  idempotencyKeys,
  loginEvents,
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
  systemPolicies,
  technicianProfiles,
  technicianServiceAreas,
  technicianSkills,
  userAddresses,
  userBlocks,
  userReports,
  userRoleAssignments,
  userSessions,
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

describe('Phase 11 Trust, Safety, Deterministic Fraud Rules, Policy Versioning & Least-Privilege Admin Governance', () => {
  let uploadDir = '';
  let app: ReturnType<typeof createApp>;

  const { db, pool } = createDbClient(testDbUrl);
  const valkey = createValkeyClient(valkeyUrl);
  const logger = createLogger({ name: 'phase11-admin-test', level: 'silent' });
  const emailAdapter = new InMemoryEmailAdapter();
  const smsAdapter = new InMemorySmsAdapter();

  beforeAll(async () => {
    uploadDir = await fs.mkdtemp(path.join(os.tmpdir(), 'fixloop-p11-uploads-'));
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
      authRateLimitPrefix: `rl:test:p11:${Date.now()}:`,
    });

    if (valkey.status === 'wait') {
      await valkey.connect();
    }
    await seedRbacCatalog(db);
    await seedCatalogueCatalog(db);
  });

  async function cleanAll() {
    await db.delete(fraudFlags);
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
    await db.delete(systemPolicies);
    await db.delete(userAddresses);
    await db.delete(technicianServiceAreas);
    await db.delete(technicianSkills);
    await db.delete(technicianProfiles);
    await db.delete(organizationMembers);
    await db.delete(organizations);
    await db.delete(fileObjects);
    await db.delete(auditLogs);
    await db.delete(loginEvents);
    await db.delete(userSessions);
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

  it('enforces least-privilege governance, deterministic fraud flagging + suspension, versioned policy audits & masked vs unmasked audit logs', async () => {
    const customer = await registerAndVerify('cust.p11@fixloop.local', 'CUSTOMER', 'Riya Customer');
    const supportAgent = await registerElevatedStaff('support.p11@fixloop.local', 'SUPPORT_AGENT');
    const admin = await registerElevatedStaff('admin.p11@fixloop.local', 'ADMIN');

    // Customer is denied all admin ops endpoints -> 403
    await request(app)
      .get('/api/v1/admin/dashboard')
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .expect(403);
    await request(app)
      .get('/api/v1/admin/policies')
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .expect(403);
    await request(app)
      .get('/api/v1/admin/audit-logs')
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .expect(403);

    // Seed stale failed outbox event + 5 failed logins on customer account
    const staleEventId = crypto.randomUUID();
    await db.insert(outboxEvents).values({
      eventId: staleEventId,
      eventName: 'BookingConfirmed',
      aggregateType: 'Booking',
      aggregateId: crypto.randomUUID(),
      actorId: customer.userId,
      correlationId: crypto.randomUUID(),
      payload: { test: true },
      status: 'FAILED',
      createdAt: new Date(Date.now() - 10 * 60_000),
    });

    for (let i = 0; i < 5; i++) {
      await db.insert(loginEvents).values({
        userId: customer.userId,
        emailAttemptedHash: 'hash',
        outcome: 'INVALID_CREDENTIALS',
        ipAddressHash: 'ip',
        userAgent: 'vitest',
        requestId: `req-${i}`,
      });
    }

    // Dashboard & Ops Queues report failed job + open exceptions
    const dashRes = await request(app)
      .get('/api/v1/admin/dashboard')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .expect(200);
    expect(dashRes.body.data.counts.failedJobsCount).toBeGreaterThanOrEqual(1);

    const queuesRes = await request(app)
      .get('/api/v1/admin/ops/queues')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .expect(200);
    expect(
      (queuesRes.body.data.exceptions as Array<{ entityId: string; bucket: string }>).some(
        (e) => e.entityId === staleEventId && e.bucket === 'dlq',
      ),
    ).toBe(true);

    // Least privilege: SUPPORT_AGENT cannot retry DLQ jobs or update system policies -> 403
    await request(app)
      .post(`/api/v1/admin/queues/failed-jobs/${staleEventId}/retry`)
      .set('Authorization', `Bearer ${supportAgent.accessToken}`)
      .send({ reason: 'Support agent attempting unauthorized DLQ retry' })
      .expect(403);

    await request(app)
      .patch('/api/v1/admin/policies/OPERATIONAL_GUARDRAILS')
      .set('Authorization', `Bearer ${supportAgent.accessToken}`)
      .send({
        rules: { assignmentSlaMins: 90 },
        reason: 'Support agent attempting unauthorized policy change',
      })
      .expect(403);

    // Admin retries failed event with mandatory audit reason (< 10 chars rejected 400, >= 10 chars -> 200)
    await request(app)
      .post(`/api/v1/admin/queues/failed-jobs/${staleEventId}/retry`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ reason: 'short' })
      .expect(400);

    await request(app)
      .post(`/api/v1/admin/queues/failed-jobs/${staleEventId}/retry`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ reason: 'Downstream mail relay recovered after transient timeout.' })
      .expect(200);

    const [retriedEvent] = await db
      .select()
      .from(outboxEvents)
      .where(eq(outboxEvents.eventId, staleEventId))
      .limit(1);
    expect(retriedEvent?.status).toBe('PENDING');

    // Admin updates OPERATIONAL_GUARDRAILS policy -> creates version 2 & writes audit log
    const policyRes = await request(app)
      .patch('/api/v1/admin/policies/OPERATIONAL_GUARDRAILS')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        rules: { assignmentSlaMins: 90 },
        reason: 'Tighten pilot SLA from 120m to 90m across Bengaluru clusters.',
      })
      .expect(200);
    expect(policyRes.body.data.version).toBe(2);
    expect(policyRes.body.data.rules.assignmentSlaMins).toBe(90);

    // Deterministic fraud scanner detects EXCESSIVE_AUTH_FAILURES flag for customer
    const fraudRes = await request(app)
      .get('/api/v1/admin/fraud-flags')
      .set('Authorization', `Bearer ${supportAgent.accessToken}`)
      .expect(200);
    const authFlag = (
      fraudRes.body.data.flags as Array<{ id: string; ruleKey: string; subjectUserId: string }>
    ).find((f) => f.ruleKey === 'EXCESSIVE_AUTH_FAILURES' && f.subjectUserId === customer.userId);
    expect(authFlag).toBeTruthy();

    // SUPPORT_AGENT cannot restrict user accounts via fraud flag decision -> 403
    await request(app)
      .post(`/api/v1/admin/fraud-flags/${authFlag!.id}/decision`)
      .set('Authorization', `Bearer ${supportAgent.accessToken}`)
      .send({
        status: 'ACCOUNT_RESTRICTED',
        reason: 'Support agent attempting account suspension without permission.',
      })
      .expect(403);

    // ADMIN confirms fraud flag & suspends account + revokes active sessions
    const decidedFlag = await request(app)
      .post(`/api/v1/admin/fraud-flags/${authFlag!.id}/decision`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        status: 'ACCOUNT_RESTRICTED',
        reason: 'Repeated credential stuffing burst verified in login telemetry.',
      })
      .expect(200);
    expect(decidedFlag.body.data.status).toBe('ACCOUNT_RESTRICTED');

    const [suspendedUser] = await db
      .select({ accountStatus: users.accountStatus })
      .from(users)
      .where(eq(users.id, customer.userId))
      .limit(1);
    expect(suspendedUser?.accountStatus).toBe('SUSPENDED');

    // Audit log scoping: write an audit entry with PII and verify SUPPORT_AGENT sees [MASKED] while ADMIN sees unmasked details
    await db.insert(auditLogs).values({
      actorUserId: customer.userId,
      actorRole: 'CUSTOMER',
      action: 'PII_TEST_EVENT',
      entityType: 'User',
      entityId: customer.userId,
      requestId: 'req-pii-mask-test',
      reason: 'Verifying field-level PII redaction in audit log responses.',
      oldValue: { email: 'cust.p11@fixloop.local' },
      newValue: { phone: '+919876543210' },
    });

    const supportAudit = await request(app)
      .get('/api/v1/admin/audit-logs?q=PII_TEST_EVENT')
      .set('Authorization', `Bearer ${supportAgent.accessToken}`)
      .expect(200);
    expect(supportAudit.body.data.entries[0].oldValue.email).toBe('[MASKED]');
    expect(supportAudit.body.data.entries[0].newValue.phone).toBe('[MASKED]');
    expect(supportAudit.body.data.entries[0].actorDisplay).toContain('(masked)');

    const adminAudit = await request(app)
      .get('/api/v1/admin/audit-logs?q=PII_TEST_EVENT')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .expect(200);
    expect(adminAudit.body.data.entries[0].oldValue.email).toBe('cust.p11@fixloop.local');
  });
});
