import {
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { fileObjects, userAddresses } from './customer-files.tables.js';
import { services } from './catalogue.tables.js';
import { users } from './iam.tables.js';
import { organizations, technicianProfiles } from './organizations-technicians.tables.js';

export const repairRequests = pgTable(
  'repair_requests',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    code: varchar('code', { length: 24 }).notNull().unique(),
    customerId: uuid('customer_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    addressId: uuid('address_id').references(() => userAddresses.id, { onDelete: 'set null' }),
    serviceId: uuid('service_id')
      .notNull()
      .references(() => services.id, { onDelete: 'restrict' }),
    title: varchar('title', { length: 180 }).notNull(),
    description: text('description').notNull(),
    status: varchar('status', { length: 32 }).notNull().default('DRAFT'),
    urgency: varchar('urgency', { length: 16 }).notNull().default('STANDARD'),
    preferredDateIst: varchar('preferred_date_ist', { length: 10 }).notNull(),
    preferredStartLocal: varchar('preferred_start_local', { length: 5 }).notNull(),
    preferredEndLocal: varchar('preferred_end_local', { length: 5 }).notNull(),
    preferredStartAt: timestamp('preferred_start_at', { withTimezone: true }).notNull(),
    preferredEndAt: timestamp('preferred_end_at', { withTimezone: true }).notNull(),
    serviceTimezone: varchar('service_timezone', { length: 64 }).notNull().default('Asia/Kolkata'),
    pincodeSnapshot: varchar('pincode_snapshot', { length: 6 }).notNull(),
    citySnapshot: varchar('city_snapshot', { length: 80 }).notNull(),
    streetLineSnapshot: varchar('street_line_snapshot', { length: 200 }).notNull(),
    cancelReason: varchar('cancel_reason', { length: 240 }),
    version: integer('version').notNull().default(1),
    submittedAt: timestamp('submitted_at', { withTimezone: true }),
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('repair_requests_customer_status_idx').on(
      table.customerId,
      table.status,
      table.createdAt,
    ),
    index('repair_requests_pincode_status_idx').on(table.pincodeSnapshot, table.status),
  ],
);

export const repairRequestAttachments = pgTable(
  'repair_request_attachments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    repairRequestId: uuid('repair_request_id')
      .notNull()
      .references(() => repairRequests.id, { onDelete: 'cascade' }),
    fileId: uuid('file_id')
      .notNull()
      .references(() => fileObjects.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('repair_req_attachments_req_file_unique_idx').on(
      table.repairRequestId,
      table.fileId,
    ),
  ],
);

export const matchingRuns = pgTable(
  'matching_runs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    repairRequestId: uuid('repair_request_id')
      .notNull()
      .references(() => repairRequests.id, { onDelete: 'cascade' }),
    waveNumber: integer('wave_number').notNull().default(1),
    totalEvaluated: integer('total_evaluated').notNull().default(0),
    totalOffered: integer('total_offered').notNull().default(0),
    executedAt: timestamp('executed_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('matching_runs_req_wave_idx').on(table.repairRequestId, table.waveNumber)],
);

export const matchingCandidates = pgTable(
  'matching_candidates',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    matchingRunId: uuid('matching_run_id')
      .notNull()
      .references(() => matchingRuns.id, { onDelete: 'cascade' }),
    repairRequestId: uuid('repair_request_id')
      .notNull()
      .references(() => repairRequests.id, { onDelete: 'cascade' }),
    technicianId: uuid('technician_id')
      .notNull()
      .references(() => technicianProfiles.id, { onDelete: 'cascade' }),
    organizationId: uuid('organization_id').references(() => organizations.id, {
      onDelete: 'set null',
    }),
    status: varchar('status', { length: 32 }).notNull(),
    matchTier: integer('match_tier').notNull().default(1),
    rankPosition: integer('rank_position'),
    excludedReason: varchar('excluded_reason', { length: 64 }),
    declineReasonCode: varchar('decline_reason_code', { length: 64 }),
    declineNotes: varchar('decline_notes', { length: 240 }),
    offeredAt: timestamp('offered_at', { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    respondedAt: timestamp('responded_at', { withTimezone: true }),
  },
  (table) => [
    uniqueIndex('matching_candidates_req_tech_unique_idx').on(
      table.repairRequestId,
      table.technicianId,
    ),
    index('matching_candidates_tech_status_idx').on(
      table.technicianId,
      table.status,
      table.offeredAt,
    ),
  ],
);
