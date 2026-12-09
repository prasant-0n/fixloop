import {
  boolean,
  char,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { services } from './catalogue.tables.js';
import { fileObjects, userAddresses } from './customer-files.tables.js';
import { users } from './iam.tables.js';
import { organizations, technicianProfiles } from './organizations-technicians.tables.js';
import { quotations } from './quotations.tables.js';
import { repairRequests } from './requests-matching.tables.js';

export const bookings = pgTable(
  'bookings',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    code: varchar('code', { length: 24 }).notNull().unique(),
    bookingMode: varchar('booking_mode', { length: 24 }).notNull(),
    customerId: uuid('customer_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    repairRequestId: uuid('repair_request_id').references(() => repairRequests.id, {
      onDelete: 'set null',
    }),
    quotationId: uuid('quotation_id')
      .unique()
      .references(() => quotations.id, { onDelete: 'set null' }),
    serviceId: uuid('service_id')
      .notNull()
      .references(() => services.id, { onDelete: 'restrict' }),
    addressId: uuid('address_id').references(() => userAddresses.id, { onDelete: 'set null' }),
    organizationId: uuid('organization_id').references(() => organizations.id, {
      onDelete: 'set null',
    }),
    assignedTechnicianId: uuid('assigned_technician_id').references(() => technicianProfiles.id, {
      onDelete: 'restrict',
    }),
    status: varchar('status', { length: 32 }).notNull().default('PENDING_ACCEPTANCE'),
    currency: char('currency', { length: 3 }).notNull().default('INR'),
    quotedTotalInr: numeric('quoted_total_inr', { precision: 12, scale: 2 }).notNull(),
    approvedExtraInr: numeric('approved_extra_inr', { precision: 12, scale: 2 })
      .notNull()
      .default('0.00'),
    finalTotalInr: numeric('final_total_inr', { precision: 12, scale: 2 }).notNull(),
    scheduledDateIst: varchar('scheduled_date_ist', { length: 10 }).notNull(),
    scheduledStartLocal: varchar('scheduled_start_local', { length: 5 }).notNull(),
    scheduledEndLocal: varchar('scheduled_end_local', { length: 5 }).notNull(),
    scheduledStartAt: timestamp('scheduled_start_at', { withTimezone: true }).notNull(),
    scheduledEndAt: timestamp('scheduled_end_at', { withTimezone: true }).notNull(),
    serviceTimezone: varchar('service_timezone', { length: 64 }).notNull().default('Asia/Kolkata'),
    pincodeSnapshot: varchar('pincode_snapshot', { length: 6 }).notNull(),
    citySnapshot: varchar('city_snapshot', { length: 80 }).notNull(),
    streetLineSnapshot: varchar('street_line_snapshot', { length: 200 }).notNull(),
    checkinOtpHash: varchar('checkin_otp_hash', { length: 64 }),
    checkinOtpLast4: varchar('checkin_otp_last4', { length: 4 }),
    acceptanceDeadlineAt: timestamp('acceptance_deadline_at', { withTimezone: true }),
    completionSummary: text('completion_summary'),
    completionSubmittedAt: timestamp('completion_submitted_at', { withTimezone: true }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
    version: integer('version').notNull().default(1),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('bookings_customer_status_idx').on(table.customerId, table.status),
    index('bookings_tech_status_idx').on(table.assignedTechnicianId, table.status),
    index('bookings_org_status_idx').on(table.organizationId, table.status),
  ],
);

export const bookingAssignments = pgTable(
  'booking_assignments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    bookingId: uuid('booking_id')
      .notNull()
      .references(() => bookings.id, { onDelete: 'cascade' }),
    technicianId: uuid('technician_id')
      .notNull()
      .references(() => technicianProfiles.id, { onDelete: 'restrict' }),
    organizationId: uuid('organization_id').references(() => organizations.id, {
      onDelete: 'set null',
    }),
    assignedByUserId: uuid('assigned_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    status: varchar('status', { length: 24 }).notNull().default('ACTIVE'),
    assignedAt: timestamp('assigned_at', { withTimezone: true }).notNull().defaultNow(),
    releasedAt: timestamp('released_at', { withTimezone: true }),
  },
  (table) => [
    index('booking_assignments_booking_status_idx').on(table.bookingId, table.status),
    index('booking_assignments_tech_status_idx').on(table.technicianId, table.status),
  ],
);

export const bookingEvents = pgTable(
  'booking_events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    bookingId: uuid('booking_id')
      .notNull()
      .references(() => bookings.id, { onDelete: 'cascade' }),
    actorUserId: uuid('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    actorRole: varchar('actor_role', { length: 64 }),
    eventType: varchar('event_type', { length: 64 }).notNull(),
    fromStatus: varchar('from_status', { length: 32 }),
    toStatus: varchar('to_status', { length: 32 }),
    reasonCode: varchar('reason_code', { length: 64 }),
    notes: text('notes'),
    metadata: jsonb('metadata'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('booking_events_booking_created_idx').on(table.bookingId, table.createdAt)],
);

export const bookingRescheduleRequests = pgTable(
  'booking_reschedule_requests',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    bookingId: uuid('booking_id')
      .notNull()
      .references(() => bookings.id, { onDelete: 'cascade' }),
    requestedByUserId: uuid('requested_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    requestedByRole: varchar('requested_by_role', { length: 32 }).notNull(),
    status: varchar('status', { length: 24 }).notNull().default('PENDING'),
    proposedDateIst: varchar('proposed_date_ist', { length: 10 }).notNull(),
    proposedStartLocal: varchar('proposed_start_local', { length: 5 }).notNull(),
    proposedEndLocal: varchar('proposed_end_local', { length: 5 }).notNull(),
    proposedStartAt: timestamp('proposed_start_at', { withTimezone: true }).notNull(),
    proposedEndAt: timestamp('proposed_end_at', { withTimezone: true }).notNull(),
    reason: varchar('reason', { length: 300 }).notNull(),
    respondedByUserId: uuid('responded_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    respondedAt: timestamp('responded_at', { withTimezone: true }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('booking_reschedule_booking_status_idx').on(table.bookingId, table.status)],
);

export const bookingCancellationRecords = pgTable('booking_cancellation_records', {
  id: uuid('id').primaryKey().defaultRandom(),
  bookingId: uuid('booking_id')
    .notNull()
    .unique()
    .references(() => bookings.id, { onDelete: 'cascade' }),
  cancelledByUserId: uuid('cancelled_by_user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'restrict' }),
  cancelledByRole: varchar('cancelled_by_role', { length: 32 }).notNull(),
  reasonCode: varchar('reason_code', { length: 64 }).notNull(),
  notes: varchar('notes', { length: 300 }).notNull(),
  isLateCancellation: boolean('is_late_cancellation').notNull().default(false),
  cancelledAt: timestamp('cancelled_at', { withTimezone: true }).notNull().defaultNow(),
});

export const noShowRecords = pgTable('no_show_records', {
  id: uuid('id').primaryKey().defaultRandom(),
  bookingId: uuid('booking_id')
    .notNull()
    .unique()
    .references(() => bookings.id, { onDelete: 'cascade' }),
  reportedByUserId: uuid('reported_by_user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'restrict' }),
  noShowParty: varchar('no_show_party', { length: 24 }).notNull(),
  reasonCode: varchar('reason_code', { length: 64 }).notNull(),
  notes: varchar('notes', { length: 300 }).notNull(),
  verifiedAt: timestamp('verified_at', { withTimezone: true }).notNull().defaultNow(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const serviceEvidence = pgTable(
  'service_evidence',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    bookingId: uuid('booking_id')
      .notNull()
      .references(() => bookings.id, { onDelete: 'cascade' }),
    fileId: uuid('file_id')
      .notNull()
      .references(() => fileObjects.id, { onDelete: 'cascade' }),
    uploadedByUserId: uuid('uploaded_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    evidenceStage: varchar('evidence_stage', { length: 24 }).notNull(),
    caption: varchar('caption', { length: 240 }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('service_evidence_booking_stage_idx').on(table.bookingId, table.evidenceStage)],
);

export const bookingWarrantySnapshots = pgTable('booking_warranty_snapshots', {
  id: uuid('id').primaryKey().defaultRandom(),
  bookingId: uuid('booking_id')
    .notNull()
    .unique()
    .references(() => bookings.id, { onDelete: 'cascade' }),
  warrantyDays: integer('warranty_days').notNull().default(30),
  warrantyTerms: varchar('warranty_terms', { length: 400 }).notNull(),
  coveredScope: varchar('covered_scope', { length: 400 }).notNull(),
  excludedScope: varchar('excluded_scope', { length: 400 }).notNull(),
  startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});
