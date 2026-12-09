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
import { FileStorageService } from '../shared/storage/file-storage.service.js';
import { CustomersRepository } from '../modules/customers/customers.repository.js';
import { CustomersFacade } from '../modules/customers/customers.facade.js';
import { CatalogueRepository } from '../modules/catalogue/catalogue.repository.js';
import { CatalogueFacade } from '../modules/catalogue/catalogue.facade.js';
import { OrganizationsRepository } from '../modules/organizations/organizations.repository.js';
import { OrganizationsFacade } from '../modules/organizations/organizations.facade.js';
import { TechniciansRepository } from '../modules/technicians/technicians.repository.js';
import { TechniciansFacade } from '../modules/technicians/technicians.facade.js';
import { SchedulingRepository } from '../modules/scheduling/scheduling.repository.js';
import { SchedulingFacade } from '../modules/scheduling/scheduling.facade.js';
import { BookingsRepository } from '../modules/bookings/bookings.repository.js';
import { BookingsService } from '../modules/bookings/bookings.service.js';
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

function buildDirtyJpegBuffer(): Buffer {
  const soi = Buffer.from([0xff, 0xd8]);
  const jfif = Buffer.from([0xff, 0xe0, 0x00, 0x06, 0x4a, 0x46, 0x49, 0x46]);
  const exifSecret = Buffer.from('Exif\0\0GPS_SECRET_EVIDENCE_LOC', 'ascii');
  const app1Header = Buffer.alloc(4);
  app1Header.writeUInt8(0xff, 0);
  app1Header.writeUInt8(0xe1, 1);
  app1Header.writeUInt16BE(2 + exifSecret.length, 2);
  const scan = Buffer.from([
    0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x3f, 0x00, 0x42, 0xff, 0xd9,
  ]);
  return Buffer.concat([soi, jfif, app1Header, exifSecret, scan]);
}

describe('Phase 8 Bookings Concurrency (#7, #8, #9), Execution, Rollback (#21) & Immutability (#13)', () => {
  let uploadDir = '';
  let app: ReturnType<typeof createApp>;
  let bookingsServiceDirect: BookingsService;

  const { db, pool } = createDbClient(testDbUrl);
  const valkey = createValkeyClient(valkeyUrl);
  const logger = createLogger({ name: 'phase8-bookings-test', level: 'silent' });
  const emailAdapter = new InMemoryEmailAdapter();
  const smsAdapter = new InMemorySmsAdapter();

  beforeAll(async () => {
    uploadDir = await fs.mkdtemp(path.join(os.tmpdir(), 'fixloop-p8-uploads-'));
    const env = loadApiEnv({
      NODE_ENV: 'test',
      DATABASE_URL: testDbUrl,
      VALKEY_URL: valkeyUrl,
      WEB_ORIGIN: 'http://localhost:3000',
      JWT_SIGNING_SECRET: 'integration_test_jwt_secret_32_characters',
      REFRESH_TOKEN_HMAC_SECRET: 'integration_test_refresh_secret_32_characters',
      STORAGE_ROOT_DIR: uploadDir,
    });

    const storagePort = new LocalDiskStorageAdapter(uploadDir);
    app = createApp({
      env,
      logger,
      pool,
      db,
      valkey,
      emailPort: emailAdapter,
      smsPort: smsAdapter,
      storagePort,
      authRateLimitMax: 250,
      authRateLimitPrefix: `rl:test:p8:${Date.now()}:`,
    });

    const fileStorage = new FileStorageService(
      db,
      storagePort,
      env.MAX_DOC_UPLOAD_BYTES,
      env.MAX_IMAGE_UPLOAD_BYTES,
    );
    bookingsServiceDirect = new BookingsService({
      repo: new BookingsRepository(db),
      customersFacade: new CustomersFacade(new CustomersRepository(db)),
      catalogueFacade: new CatalogueFacade(new CatalogueRepository(db)),
      organizationsFacade: new OrganizationsFacade(new OrganizationsRepository(db)),
      techniciansFacade: new TechniciansFacade(new TechniciansRepository(db)),
      schedulingFacade: new SchedulingFacade(new SchedulingRepository(db)),
      fileStorageService: fileStorage,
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

  async function setupApprovedTech(email: string, name: string, adminToken: string) {
    const user = await registerAndLogin(email, 'TECHNICIAN', name);
    const me = await request(app)
      .get('/api/v1/technicians/me')
      .set('Authorization', `Bearer ${user.accessToken}`)
      .expect(200);
    await request(app)
      .put('/api/v1/technicians/me/skills')
      .set('Authorization', `Bearer ${user.accessToken}`)
      .send({ skills: [{ skillKey: 'electrical', skillName: 'Home Electrical' }] })
      .expect(200);
    await request(app)
      .put('/api/v1/technicians/me/service-areas')
      .set('Authorization', `Bearer ${user.accessToken}`)
      .send({ pincodes: ['560034'] })
      .expect(200);
    await request(app)
      .post(`/api/v1/admin/verification/technicians/${me.body.data.id}/decision`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'APPROVED', notes: 'Approved specialist' })
      .expect(200);
    return {
      userId: user.userId,
      accessToken: user.accessToken,
      technicianId: me.body.data.id as string,
      code: me.body.data.code as string,
    };
  }

  it('enforces exclusive assignment race (#7), btree_gist double-booking exclusion (#8), idempotency (#9), rollback (#21), and execution + warranty (#13)', async () => {
    const admin = await registerAdmin('admin.p8@test.in');
    const cust1 = await registerAndLogin('cust1.p8@test.in', 'CUSTOMER', 'Ananya Customer');
    const cust2 = await registerAndLogin('cust2.p8@test.in', 'CUSTOMER', 'Rohan Customer');
    const tech1 = await setupApprovedTech('tech1.p8@test.in', 'Tech One', admin.accessToken);
    const tech2 = await setupApprovedTech('tech2.p8@test.in', 'Tech Two', admin.accessToken);

    const fixedSrvRes = await request(app)
      .get('/api/v1/services?categorySlug=electrical')
      .expect(200);
    const fixedService = (
      fixedSrvRes.body.data.services as Array<{ id: string; pricingModel: string }>
    ).find((s) => s.pricingModel === 'FIXED')!;

    const addr1Res = await request(app)
      .post('/api/v1/customer/addresses')
      .set('Authorization', `Bearer ${cust1.accessToken}`)
      .send({
        label: 'Home 1',
        streetLine1: 'Flat 101, 4th Block Koramangala',
        city: 'Bengaluru',
        state: 'Karnataka',
        pincode: '560034',
      })
      .expect(201);
    const addr2Res = await request(app)
      .post('/api/v1/customer/addresses')
      .set('Authorization', `Bearer ${cust2.accessToken}`)
      .send({
        label: 'Home 2',
        streetLine1: 'Flat 202, 4th Block Koramangala',
        city: 'Bengaluru',
        state: 'Karnataka',
        pincode: '560034',
      })
      .expect(201);

    // Scenario #9: Create FIXED_PRICE booking with Idempotency-Key & replay cleanly
    const createPayload = {
      mode: 'FIXED_PRICE',
      serviceId: fixedService.id,
      addressId: addr1Res.body.data.id,
      scheduledDateIst: '2099-01-01',
      scheduledStartLocal: '10:00',
      scheduledEndLocal: '12:00',
    };
    const createBkgRes = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${cust1.accessToken}`)
      .set('Idempotency-Key', 'idem-create-bkg-p8-01')
      .send(createPayload)
      .expect(201);
    const bkg1Id = createBkgRes.body.data.id as string;
    expect(createBkgRes.body.data.status).toBe('PENDING_ACCEPTANCE');

    const createReplay = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${cust1.accessToken}`)
      .set('Idempotency-Key', 'idem-create-bkg-p8-01')
      .send(createPayload)
      .expect(201);
    expect(createReplay.headers['idempotent-replayed']).toBe('true');
    expect(createReplay.body.data.id).toBe(bkg1Id);

    // Scenario #21: Forced TX failure before commit leaves zero partial assignment
    await expect(
      bookingsServiceDirect.acceptBooking(
        {
          userId: tech1.userId,
          sessionId: '00000000-0000-0000-0000-000000000001',
          roles: ['TECHNICIAN'],
          permissions: ['booking:accept', 'booking:execute'],
          requestId: 'rollback-test-1',
        },
        bkg1Id,
        'rollback-test-1',
        { simulateFailureBeforeCommit: true },
      ),
    ).rejects.toThrow(/rollback/i);

    const afterRollback = await db
      .select()
      .from(bookingAssignments)
      .where(eq(bookingAssignments.bookingId, bkg1Id));
    expect(afterRollback).toHaveLength(0);

    // Scenario #7: Two technicians race with Promise.all to claim the same unassigned booking
    const [race1, race2] = await Promise.all([
      request(app)
        .post(`/api/v1/bookings/${bkg1Id}/accept`)
        .set('Authorization', `Bearer ${tech1.accessToken}`)
        .set('Idempotency-Key', 'idem-race-t1-01')
        .send({}),
      request(app)
        .post(`/api/v1/bookings/${bkg1Id}/accept`)
        .set('Authorization', `Bearer ${tech2.accessToken}`)
        .set('Idempotency-Key', 'idem-race-t2-01')
        .send({}),
    ]);

    const raceStatuses = [race1.status, race2.status].sort((a, b) => a - b);
    expect(raceStatuses).toEqual([200, 409]);

    const winningTech = race1.status === 200 ? tech1 : tech2;
    const losingTech = race1.status === 200 ? tech2 : tech1;

    const activeAssignments = await db
      .select()
      .from(bookingAssignments)
      .where(eq(bookingAssignments.bookingId, bkg1Id));
    expect(activeAssignments).toHaveLength(1);
    expect(activeAssignments[0]!.technicianId).toBe(winningTech.technicianId);

    // Real-time availability excludes booked 10:00-12:00 IST window cleanly
    const availRes = await request(app)
      .get(`/api/v1/technicians/${winningTech.code}/availability?from=2099-01-01&to=2099-01-01`)
      .expect(200);
    const has10AmSlot = (availRes.body.data.slots as Array<{ startTimeLocal: string }>).some(
      (s) => s.startTimeLocal === '10:00',
    );
    expect(has10AmSlot).toBe(false);

    // Scenario #8: btree_gist prevents overlapping confirmation for the SAME technician
    const overlappingRes = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${cust2.accessToken}`)
      .set('Idempotency-Key', 'idem-create-overlap-01')
      .send({
        mode: 'FIXED_PRICE',
        serviceId: fixedService.id,
        addressId: addr2Res.body.data.id,
        scheduledDateIst: '2099-01-01',
        scheduledStartLocal: '11:00',
        scheduledEndLocal: '13:00',
      })
      .expect(201);
    const overlapId = overlappingRes.body.data.id as string;

    const overlapAccept = await request(app)
      .post(`/api/v1/bookings/${overlapId}/accept`)
      .set('Authorization', `Bearer ${winningTech.accessToken}`)
      .set('Idempotency-Key', 'idem-overlap-accept-01')
      .send({})
      .expect(409);
    expect(overlapAccept.body.error.code).toBe('BOOKING_SLOT_CONFLICT');

    // Losing tech CAN still claim the overlapping booking cleanly
    await request(app)
      .post(`/api/v1/bookings/${overlapId}/accept`)
      .set('Authorization', `Bearer ${losingTech.accessToken}`)
      .set('Idempotency-Key', 'idem-losing-tech-accept-01')
      .send({})
      .expect(200);

    // Mutual reschedule flow + btree_gist overlap check
    const reschedProposal = await request(app)
      .post(`/api/v1/bookings/${bkg1Id}/reschedule-requests`)
      .set('Authorization', `Bearer ${cust1.accessToken}`)
      .send({
        proposedDateIst: '2099-01-02',
        proposedStartLocal: '15:00',
        proposedEndLocal: '17:00',
        reason: 'Customer prefers afternoon visit next day',
      })
      .expect(201);
    const reschedId = reschedProposal.body.data.rescheduleRequests[0].id as string;

    const reschedApproved = await request(app)
      .post(`/api/v1/reschedule-requests/${reschedId}/respond`)
      .set('Authorization', `Bearer ${winningTech.accessToken}`)
      .send({ decision: 'APPROVED' })
      .expect(200);
    expect(reschedApproved.body.data.scheduledDateIst).toBe('2099-01-02');
    expect(reschedApproved.body.data.scheduledStartLocal).toBe('15:00');

    // Full Job Execution: Customer reveals OTP, wrong OTP fails, valid OTP starts job, evidence uploaded (EXIF stripped) & ACL checked, completion -> warranty -> COMPLETED cannot cancel (#13)
    const custView = await request(app)
      .get(`/api/v1/bookings/${bkg1Id}`)
      .set('Authorization', `Bearer ${cust1.accessToken}`)
      .expect(200);
    const otp = custView.body.data.checkinOtpLast4 as string;
    expect(otp).toMatch(/^\d{4}$/);

    // Tech view masks OTP
    const techView = await request(app)
      .get(`/api/v1/bookings/${bkg1Id}`)
      .set('Authorization', `Bearer ${winningTech.accessToken}`)
      .expect(200);
    expect(techView.body.data.checkinOtpLast4).toBeNull();
    expect(techView.body.data.streetLineSnapshot).toContain('Flat 101');

    // Wrong OTP blocked with 403
    await request(app)
      .post(`/api/v1/bookings/${bkg1Id}/start`)
      .set('Authorization', `Bearer ${winningTech.accessToken}`)
      .send({ otp: otp === '0000' ? '9999' : '0000' })
      .expect(403);

    // Valid OTP transitions CONFIRMED -> IN_PROGRESS
    const started = await request(app)
      .post(`/api/v1/bookings/${bkg1Id}/start`)
      .set('Authorization', `Bearer ${winningTech.accessToken}`)
      .send({ otp })
      .expect(200);
    expect(started.body.data.status).toBe('IN_PROGRESS');

    // Cannot submit completion without AFTER evidence photo
    await request(app)
      .post(`/api/v1/bookings/${bkg1Id}/submit-completion`)
      .set('Authorization', `Bearer ${winningTech.accessToken}`)
      .send({ summary: 'Completed full MCB wiring replacement and insulation load test.' })
      .expect(400);

    // Upload EXIF-dirty AFTER evidence photo
    const evRes = await request(app)
      .post(`/api/v1/bookings/${bkg1Id}/evidence`)
      .set('Authorization', `Bearer ${winningTech.accessToken}`)
      .field('stage', 'AFTER')
      .field('caption', 'Post-repair MCB load reading check')
      .attach('file', buildDirtyJpegBuffer(), {
        filename: 'after_mcb.jpg',
        contentType: 'image/jpeg',
      })
      .expect(201);
    const evFileId = evRes.body.data.fileId as string;

    // Customer downloads stripped evidence; unauthorized cust2 is blocked 403
    const custDownload = await request(app)
      .get(`/api/v1/files/${evFileId}`)
      .set('Authorization', `Bearer ${cust1.accessToken}`)
      .expect(200);
    expect(custDownload.body.toString('latin1')).not.toContain('GPS_SECRET_EVIDENCE_LOC');

    await request(app)
      .get(`/api/v1/files/${evFileId}`)
      .set('Authorization', `Bearer ${cust2.accessToken}`)
      .expect(403);

    const submitted = await request(app)
      .post(`/api/v1/bookings/${bkg1Id}/submit-completion`)
      .set('Authorization', `Bearer ${winningTech.accessToken}`)
      .send({ summary: 'Completed full MCB wiring replacement and insulation load test.' })
      .expect(200);
    expect(submitted.body.data.status).toBe('COMPLETION_PENDING');

    const completed = await request(app)
      .post(`/api/v1/bookings/${bkg1Id}/confirm-completion`)
      .set('Authorization', `Bearer ${cust1.accessToken}`)
      .expect(200);
    expect(completed.body.data.status).toBe('COMPLETED');
    expect(completed.body.data.warranty).toBeTruthy();

    const warrantyRes = await request(app)
      .get(`/api/v1/bookings/${bkg1Id}/warranty`)
      .set('Authorization', `Bearer ${cust1.accessToken}`)
      .expect(200);
    expect(warrantyRes.body.data.warrantyDays).toBeGreaterThan(0);

    // Scenario #13: Completed booking cannot be ordinarily cancelled
    await request(app)
      .post(`/api/v1/bookings/${bkg1Id}/cancel`)
      .set('Authorization', `Bearer ${cust1.accessToken}`)
      .send({ reasonCode: 'CUSTOMER_CANCELLED', notes: 'Should never cancel completed job' })
      .expect(409);

    const events = await db.select().from(outboxEvents);
    expect(events.some((e) => e.eventName === 'BookingCreated')).toBe(true);
    expect(events.some((e) => e.eventName === 'BookingConfirmed')).toBe(true);
    expect(events.some((e) => e.eventName === 'BookingRescheduled')).toBe(true);
    expect(events.some((e) => e.eventName === 'JobStarted')).toBe(true);
    expect(events.some((e) => e.eventName === 'JobCompletionSubmitted')).toBe(true);
    expect(events.some((e) => e.eventName === 'JobCompleted')).toBe(true);
  });
});
