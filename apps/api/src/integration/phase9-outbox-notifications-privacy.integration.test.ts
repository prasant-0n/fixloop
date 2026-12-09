import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { Queue } from 'bullmq';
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
  dataExportJobs,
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
  quotationItems,
  quotations,
  repairRequestAttachments,
  repairRequests,
  serviceCategories,
  serviceEvidence,
  technicianProfiles,
  technicianServiceAreas,
  technicianSkills,
  userAddresses,
  userProfiles,
  users,
} from '../shared/db/schema/index.js';
import { InMemoryEmailAdapter } from '../shared/notifications/email.port.js';
import { InMemorySmsAdapter } from '../shared/notifications/sms.port.js';
import { LocalDiskStorageAdapter } from '../shared/storage/local-disk-storage.adapter.js';
import { NotificationsRepository } from '../modules/notifications/notifications.repository.js';
import { OutboxConsumerService } from '../modules/notifications/outbox-consumer.js';
import {
  relayPendingOutboxEvents,
  type OutboxRelayPayload,
} from '../modules/notifications/outbox-relay.js';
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

describe('Phase 9 Transactional Outbox (#20), Idempotent Worker (#19), Notifications & DPDPA Privacy (#24)', () => {
  let uploadDir = '';
  let app: ReturnType<typeof createApp>;
  let queue: Queue<OutboxRelayPayload>;

  const { db, pool } = createDbClient(testDbUrl);
  const valkey = createValkeyClient(valkeyUrl);
  const logger = createLogger({ name: 'phase9-notifications-test', level: 'silent' });
  const emailAdapter = new InMemoryEmailAdapter();
  const smsAdapter = new InMemorySmsAdapter();
  const notificationsRepo = new NotificationsRepository(db);

  beforeAll(async () => {
    uploadDir = await fs.mkdtemp(path.join(os.tmpdir(), 'fixloop-p9-uploads-'));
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
      authRateLimitPrefix: `rl:test:p9:${Date.now()}:`,
    });

    if (valkey.status === 'wait') {
      await valkey.connect();
    }
    queue = new Queue<OutboxRelayPayload>(`fixloop-test-events-${Date.now()}`, {
      connection: valkey,
    });
    await seedRbacCatalog(db);
    await seedCatalogueCatalog(db);
  });

  async function cleanAll() {
    await db.delete(notificationDeliveries);
    await db.delete(notifications);
    await db.delete(notificationPreferences);
    await db.delete(dataExportJobs);
    await db.delete(processedEvents);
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
    await Promise.allSettled([queue.close(), pool.end(), valkey.quit()]);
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

  it('publishes outbox events to BullMQ (#20), enforces idempotent delivery retries (#19), and executes DPDPA export + anonymization (#24)', async () => {
    const cust = await registerAndLogin('cust.p9@test.in', 'CUSTOMER', 'Kavya Menon');
    const otherCust = await registerAndLogin('other.p9@test.in', 'CUSTOMER', 'Other User');

    const srvRes = await request(app).get('/api/v1/services?categorySlug=electrical').expect(200);
    const fixedService = (
      srvRes.body.data.services as Array<{ id: string; pricingModel: string }>
    ).find((s) => s.pricingModel === 'FIXED')!;

    const addrRes = await request(app)
      .post('/api/v1/customer/addresses')
      .set('Authorization', `Bearer ${cust.accessToken}`)
      .send({
        label: 'Home',
        streetLine1: '99 Indiranagar 100ft Road',
        city: 'Bengaluru',
        state: 'Karnataka',
        pincode: '560038',
      })
      .expect(201);

    // Create fixed-price booking -> commits BookingCreated outbox event in PG
    const bkgRes = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${cust.accessToken}`)
      .set('Idempotency-Key', 'idem-p9-bkg-01')
      .send({
        mode: 'FIXED_PRICE',
        serviceId: fixedService.id,
        addressId: addrRes.body.data.id,
        scheduledDateIst: '2099-01-01',
        scheduledStartLocal: '10:00',
        scheduledEndLocal: '12:00',
      })
      .expect(201);
    const bookingId = bkgRes.body.data.id as string;

    const emailsBeforeRelay = emailAdapter.sent.length;
    const relayedPayloads: OutboxRelayPayload[] = [];

    // Scenario #20: Outbox relay (SKIP LOCKED) publishes PENDING events into BullMQ Queue
    const relayedCount = await relayPendingOutboxEvents({
      db,
      enqueueEvent: async (evt) => {
        relayedPayloads.push(evt);
        await queue.add(evt.eventName, evt, { jobId: evt.eventId });
      },
    });
    expect(relayedCount).toBeGreaterThanOrEqual(1);

    const outboxAfter = await db.select().from(outboxEvents);
    expect(outboxAfter.every((e) => e.status === 'PUBLISHED')).toBe(true);

    // Scenario #19: Running consumer TWICE for same eventId executes business side effects ONCE
    const consumer = new OutboxConsumerService(db, emailAdapter, logger);
    const bookingCreatedEvt = relayedPayloads.find((e) => e.eventName === 'BookingCreated')!;
    expect(bookingCreatedEvt).toBeTruthy();

    const firstPass = await consumer.processEvent(bookingCreatedEvt);
    expect(firstPass.processed).toBe(true);
    expect(firstPass.notificationsCreated).toBe(1);

    const secondPass = await consumer.processEvent(bookingCreatedEvt);
    expect(secondPass.processed).toBe(false);
    expect(secondPass.notificationsCreated).toBe(0);

    expect(emailAdapter.sent.length - emailsBeforeRelay).toBe(1);

    // Notifications API + cursor pagination + preferences + mark read
    const inboxRes = await request(app)
      .get('/api/v1/notifications?limit=10')
      .set('Authorization', `Bearer ${cust.accessToken}`)
      .expect(200);
    expect(inboxRes.body.data.unreadCount).toBe(1);
    const notifId = inboxRes.body.data.notifications[0].id as string;

    await request(app)
      .patch(`/api/v1/notifications/${notifId}/read`)
      .set('Authorization', `Bearer ${cust.accessToken}`)
      .expect(200);

    const afterRead = await request(app)
      .get('/api/v1/notifications?limit=10')
      .set('Authorization', `Bearer ${cust.accessToken}`)
      .expect(200);
    expect(afterRead.body.data.unreadCount).toBe(0);

    await request(app)
      .patch('/api/v1/users/me/notification-preferences')
      .set('Authorization', `Bearer ${cust.accessToken}`)
      .send({ emailEnabled: false })
      .expect(200);

    // Scenario #24: DPDPA Data Export Archive
    const exportRes = await request(app)
      .post('/api/v1/users/me/data-export-requests')
      .set('Authorization', `Bearer ${cust.accessToken}`)
      .expect(201);
    expect(exportRes.body.data.status).toBe('COMPLETED');
    const downloadPath = exportRes.body.data.downloadPath as string;

    const ownerDownload = await request(app)
      .get(downloadPath)
      .set('Authorization', `Bearer ${cust.accessToken}`)
      .expect(200);
    expect(ownerDownload.body.account.email).toBe('cust.p9@test.in');
    expect(ownerDownload.body.profile.fullName).toBe('Kavya Menon');

    // Other customer cannot download Kavya's DPDPA export
    await request(app)
      .get(downloadPath)
      .set('Authorization', `Bearer ${otherCust.accessToken}`)
      .expect(403);

    // Cancel pending booking before account deletion, then request deletion + run anonymization
    await request(app)
      .post(`/api/v1/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${cust.accessToken}`)
      .send({ reasonCode: 'CUSTOMER_CANCELLED', notes: 'Closing before deletion' })
      .expect(200);

    const delRes = await request(app)
      .post('/api/v1/users/me/deletion-requests')
      .set('Authorization', `Bearer ${cust.accessToken}`)
      .send({
        reason: 'Completed repair, removing personal account',
        confirmText: 'DELETE MY ACCOUNT',
      })
      .expect(200);
    expect(delRes.body.data.accountStatus).toBe('DELETION_PENDING');
    expect(delRes.body.data.sessionsRevoked).toBe(true);

    // Revoked session token is rejected immediately
    await request(app)
      .get('/api/v1/notifications')
      .set('Authorization', `Bearer ${cust.accessToken}`)
      .expect(401);

    // Anonymization scrubs PII while retaining immutable booking ledger row
    const anonDone = await notificationsRepo.anonymizePendingAccount(cust.userId);
    expect(anonDone).toBe(true);

    const [anonUser] = await db.select().from(users).where(eq(users.id, cust.userId));
    const [anonProfile] = await db
      .select()
      .from(userProfiles)
      .where(eq(userProfiles.userId, cust.userId));
    const [retainedBooking] = await db.select().from(bookings).where(eq(bookings.id, bookingId));

    expect(anonUser!.accountStatus).toBe('ANONYMIZED');
    expect(anonUser!.email).toContain('anonymized-');
    expect(anonProfile!.fullName).toBe('Deleted User');
    expect(retainedBooking!.id).toBe(bookingId);
    expect(retainedBooking!.streetLineSnapshot).toBe('REDACTED_ON_DELETION');
  });
});
