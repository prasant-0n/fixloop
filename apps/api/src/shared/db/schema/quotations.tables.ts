import {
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
import { users } from './iam.tables.js';
import { organizations, technicianProfiles } from './organizations-technicians.tables.js';
import { repairRequests } from './requests-matching.tables.js';

export const quotations = pgTable(
  'quotations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    code: varchar('code', { length: 24 }).notNull().unique(),
    repairRequestId: uuid('repair_request_id')
      .notNull()
      .references(() => repairRequests.id, { onDelete: 'cascade' }),
    technicianId: uuid('technician_id').references(() => technicianProfiles.id, {
      onDelete: 'restrict',
    }),
    organizationId: uuid('organization_id').references(() => organizations.id, {
      onDelete: 'set null',
    }),
    createdByUserId: uuid('created_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    parentQuotationId: uuid('parent_quotation_id'),
    version: integer('version').notNull().default(1),
    status: varchar('status', { length: 32 }).notNull().default('DRAFT'),
    currency: char('currency', { length: 3 }).notNull().default('INR'),
    visitFeeInr: numeric('visit_fee_inr', { precision: 12, scale: 2 }).notNull().default('0.00'),
    labourSubtotalInr: numeric('labour_subtotal_inr', { precision: 12, scale: 2 })
      .notNull()
      .default('0.00'),
    partsSubtotalInr: numeric('parts_subtotal_inr', { precision: 12, scale: 2 })
      .notNull()
      .default('0.00'),
    discountInr: numeric('discount_inr', { precision: 12, scale: 2 }).notNull().default('0.00'),
    taxInr: numeric('tax_inr', { precision: 12, scale: 2 }).notNull().default('0.00'),
    totalInr: numeric('total_inr', { precision: 12, scale: 2 }).notNull().default('0.00'),
    warrantyDays: integer('warranty_days').notNull().default(30),
    warrantyTerms: varchar('warranty_terms', { length: 400 }).notNull(),
    scopeNotes: text('scope_notes').notNull(),
    revisionNote: varchar('revision_note', { length: 400 }),
    decisionReason: varchar('decision_reason', { length: 300 }),
    proposedStartAt: timestamp('proposed_start_at', { withTimezone: true }),
    proposedEndAt: timestamp('proposed_end_at', { withTimezone: true }),
    validUntil: timestamp('valid_until', { withTimezone: true }).notNull(),
    acceptedSnapshot: jsonb('accepted_snapshot'),
    submittedAt: timestamp('submitted_at', { withTimezone: true }),
    acceptedAt: timestamp('accepted_at', { withTimezone: true }),
    rejectedAt: timestamp('rejected_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('quotations_req_status_idx').on(table.repairRequestId, table.status),
    index('quotations_tech_status_idx').on(table.technicianId, table.status),
    index('quotations_valid_status_idx').on(table.validUntil, table.status),
  ],
);

export const quotationItems = pgTable(
  'quotation_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    quotationId: uuid('quotation_id')
      .notNull()
      .references(() => quotations.id, { onDelete: 'cascade' }),
    itemType: varchar('item_type', { length: 24 }).notNull(),
    description: varchar('description', { length: 240 }).notNull(),
    quantity: numeric('quantity', { precision: 10, scale: 2 }).notNull().default('1.00'),
    unitPriceInr: numeric('unit_price_inr', { precision: 12, scale: 2 }).notNull(),
    lineTotalInr: numeric('line_total_inr', { precision: 12, scale: 2 }).notNull(),
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (table) => [index('quotation_items_quotation_sort_idx').on(table.quotationId, table.sortOrder)],
);

export const changeOrders = pgTable(
  'change_orders',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    code: varchar('code', { length: 24 }).notNull().unique(),
    quotationId: uuid('quotation_id')
      .notNull()
      .references(() => quotations.id, { onDelete: 'cascade' }),
    bookingId: uuid('booking_id'),
    repairRequestId: uuid('repair_request_id')
      .notNull()
      .references(() => repairRequests.id, { onDelete: 'cascade' }),
    proposedByUserId: uuid('proposed_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    status: varchar('status', { length: 24 }).notNull().default('PROPOSED'),
    reasonCode: varchar('reason_code', { length: 64 })
      .notNull()
      .default('SCOPE_CHANGE_ADDITIONAL_WORK'),
    title: varchar('title', { length: 180 }).notNull(),
    justification: text('justification').notNull(),
    currency: char('currency', { length: 3 }).notNull().default('INR'),
    additionalSubtotalInr: numeric('additional_subtotal_inr', {
      precision: 12,
      scale: 2,
    }).notNull(),
    additionalTaxInr: numeric('additional_tax_inr', { precision: 12, scale: 2 })
      .notNull()
      .default('0.00'),
    additionalTotalInr: numeric('additional_total_inr', { precision: 12, scale: 2 }).notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    decisionNote: varchar('decision_note', { length: 300 }),
    respondedByUserId: uuid('responded_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    respondedAt: timestamp('responded_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('change_orders_quotation_status_idx').on(table.quotationId, table.status),
    index('change_orders_booking_status_idx').on(table.bookingId, table.status),
  ],
);

export const changeOrderItems = pgTable(
  'change_order_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    changeOrderId: uuid('change_order_id')
      .notNull()
      .references(() => changeOrders.id, { onDelete: 'cascade' }),
    itemType: varchar('item_type', { length: 24 }).notNull(),
    description: varchar('description', { length: 240 }).notNull(),
    quantity: numeric('quantity', { precision: 10, scale: 2 }).notNull().default('1.00'),
    unitPriceInr: numeric('unit_price_inr', { precision: 12, scale: 2 }).notNull(),
    lineTotalInr: numeric('line_total_inr', { precision: 12, scale: 2 }).notNull(),
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (table) => [index('change_order_items_co_sort_idx').on(table.changeOrderId, table.sortOrder)],
);
