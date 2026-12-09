import { sql } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { bookings } from './bookings.tables.js';
import { fileObjects } from './customer-files.tables.js';
import { users } from './iam.tables.js';
import { organizations, technicianProfiles } from './organizations-technicians.tables.js';
import { repairRequests } from './requests-matching.tables.js';

export const reviews = pgTable(
  'reviews',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    bookingId: uuid('booking_id')
      .notNull()
      .references(() => bookings.id, { onDelete: 'cascade' }),
    customerId: uuid('customer_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    technicianId: uuid('technician_id').references(() => technicianProfiles.id, {
      onDelete: 'set null',
    }),
    organizationId: uuid('organization_id').references(() => organizations.id, {
      onDelete: 'set null',
    }),
    rating: integer('rating').notNull(),
    title: varchar('title', { length: 160 }),
    comment: text('comment').notNull(),
    technicianResponse: text('technician_response'),
    technicianRespondedByUserId: uuid('technician_responded_by_user_id').references(
      () => users.id,
      {
        onDelete: 'set null',
      },
    ),
    technicianRespondedAt: timestamp('technician_responded_at', { withTimezone: true }),
    moderationStatus: varchar('moderation_status', { length: 24 }).notNull().default('PUBLISHED'),
    moderationReason: text('moderation_reason'),
    moderatedByUserId: uuid('moderated_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    moderatedAt: timestamp('moderated_at', { withTimezone: true }),
    editableUntil: timestamp('editable_until', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('reviews_booking_unique_idx').on(table.bookingId),
    index('reviews_tech_status_created_idx').on(
      table.technicianId,
      table.moderationStatus,
      table.createdAt,
    ),
    index('reviews_org_status_created_idx').on(
      table.organizationId,
      table.moderationStatus,
      table.createdAt,
    ),
  ],
);

export const disputes = pgTable(
  'disputes',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    code: varchar('code', { length: 24 }).notNull().unique(),
    bookingId: uuid('booking_id')
      .notNull()
      .references(() => bookings.id, { onDelete: 'cascade' }),
    openedByUserId: uuid('opened_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    category: varchar('category', { length: 32 }).notNull(),
    status: varchar('status', { length: 32 }).notNull().default('OPENED'),
    title: varchar('title', { length: 180 }).notNull(),
    description: text('description').notNull(),
    assignedStaffId: uuid('assigned_staff_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    resolutionOutcome: varchar('resolution_outcome', { length: 48 }),
    resolutionReason: text('resolution_reason'),
    resolvedByUserId: uuid('resolved_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
    escalatedAt: timestamp('escalated_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('disputes_booking_created_idx').on(table.bookingId, table.createdAt),
    index('disputes_status_created_idx').on(table.status, table.createdAt),
    index('disputes_assigned_status_idx').on(table.assignedStaffId, table.status),
  ],
);

export const disputeEvidence = pgTable(
  'dispute_evidence',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    disputeId: uuid('dispute_id')
      .notNull()
      .references(() => disputes.id, { onDelete: 'cascade' }),
    uploadedByUserId: uuid('uploaded_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    fileId: uuid('file_id').references(() => fileObjects.id, { onDelete: 'set null' }),
    evidenceType: varchar('evidence_type', { length: 24 }).notNull(),
    caption: text('caption').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('dispute_evidence_dispute_created_idx').on(table.disputeId, table.createdAt)],
);

export const disputeEvents = pgTable(
  'dispute_events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    disputeId: uuid('dispute_id')
      .notNull()
      .references(() => disputes.id, { onDelete: 'cascade' }),
    actorUserId: uuid('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    actorRole: varchar('actor_role', { length: 48 }).notNull(),
    visibility: varchar('visibility', { length: 24 }).notNull().default('PUBLIC'),
    eventType: varchar('event_type', { length: 32 }).notNull(),
    fromStatus: varchar('from_status', { length: 32 }),
    toStatus: varchar('to_status', { length: 32 }),
    message: text('message').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('dispute_events_dispute_vis_created_idx').on(
      table.disputeId,
      table.visibility,
      table.createdAt,
    ),
  ],
);

export const supportTickets = pgTable(
  'support_tickets',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    code: varchar('code', { length: 24 }).notNull().unique(),
    requesterUserId: uuid('requester_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    assignedAgentId: uuid('assigned_agent_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    category: varchar('category', { length: 32 }).notNull(),
    priority: varchar('priority', { length: 24 }).notNull().default('MEDIUM'),
    status: varchar('status', { length: 32 }).notNull().default('OPEN'),
    subject: varchar('subject', { length: 200 }).notNull(),
    linkedBookingId: uuid('linked_booking_id').references(() => bookings.id, {
      onDelete: 'set null',
    }),
    linkedRepairRequestId: uuid('linked_repair_request_id').references(() => repairRequests.id, {
      onDelete: 'set null',
    }),
    linkedDisputeId: uuid('linked_dispute_id').references(() => disputes.id, {
      onDelete: 'set null',
    }),
    firstResponseDueAt: timestamp('first_response_due_at', { withTimezone: true }).notNull(),
    firstRespondedAt: timestamp('first_responded_at', { withTimezone: true }),
    resolutionDueAt: timestamp('resolution_due_at', { withTimezone: true }).notNull(),
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('support_tickets_requester_created_idx').on(table.requesterUserId, table.createdAt),
    index('support_tickets_status_priority_idx').on(table.status, table.priority, table.createdAt),
    index('support_tickets_assigned_status_idx').on(table.assignedAgentId, table.status),
  ],
);

export const supportTicketMessages = pgTable(
  'support_ticket_messages',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    ticketId: uuid('ticket_id')
      .notNull()
      .references(() => supportTickets.id, { onDelete: 'cascade' }),
    authorUserId: uuid('author_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    authorRole: varchar('author_role', { length: 48 }).notNull(),
    visibility: varchar('visibility', { length: 24 }).notNull().default('PUBLIC'),
    body: text('body').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('support_ticket_messages_ticket_vis_created_idx').on(
      table.ticketId,
      table.visibility,
      table.createdAt,
    ),
  ],
);

export const userReports = pgTable(
  'user_reports',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    reporterUserId: uuid('reporter_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    targetType: varchar('target_type', { length: 24 }).notNull(),
    targetUserId: uuid('target_user_id').references(() => users.id, { onDelete: 'set null' }),
    targetReviewId: uuid('target_review_id').references(() => reviews.id, { onDelete: 'set null' }),
    targetMessageId: uuid('target_message_id'),
    reasonCode: varchar('reason_code', { length: 48 }).notNull(),
    details: text('details').notNull(),
    status: varchar('status', { length: 24 }).notNull().default('OPEN'),
    reviewedByUserId: uuid('reviewed_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    resolutionNote: text('resolution_note'),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('user_reports_status_created_idx').on(table.status, table.createdAt),
    index('user_reports_target_user_idx').on(table.targetUserId, table.createdAt),
    index('user_reports_target_review_idx').on(table.targetReviewId, table.createdAt),
  ],
);

export const userBlocks = pgTable(
  'user_blocks',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    blockerUserId: uuid('blocker_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    blockedUserId: uuid('blocked_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    reason: text('reason'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('user_blocks_blocker_blocked_unique_idx').on(
      table.blockerUserId,
      table.blockedUserId,
    ),
    index('user_blocks_active_blocker_idx')
      .on(table.blockerUserId, table.blockedUserId)
      .where(sql`${table.isActive} = true`),
  ],
);

export const fraudFlags = pgTable(
  'fraud_flags',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    ruleKey: varchar('rule_key', { length: 64 }).notNull(),
    severity: varchar('severity', { length: 16 }).notNull().default('MEDIUM'),
    subjectUserId: uuid('subject_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    evidenceSummary: text('evidence_summary').notNull(),
    metrics: jsonb('metrics').$type<Record<string, unknown>>().notNull(),
    status: varchar('status', { length: 24 }).notNull().default('OPEN'),
    reviewedByUserId: uuid('reviewed_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    decisionNote: text('decision_note'),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('fraud_flags_open_rule_user_unique_idx')
      .on(table.ruleKey, table.subjectUserId)
      .where(sql`${table.status} = 'OPEN'`),
    index('fraud_flags_status_created_idx').on(table.status, table.createdAt),
  ],
);
