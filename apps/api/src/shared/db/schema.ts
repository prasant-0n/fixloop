import { pgTable, varchar, jsonb, timestamp, uuid, text } from 'drizzle-orm/pg-core';

/**
 * Foundation baseline schema (Phase 1).
 * Domain tables (IAM, Organizations, Technicians, Requests, Quotations, Bookings, etc.)
 * are added via vertical slices in Phases 2–11 using versioned Drizzle migrations.
 */
export const systemSettings = pgTable('system_settings', {
  key: varchar('key', { length: 128 }).primaryKey(),
  value: jsonb('value').notNull(),
  description: text('description').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const auditLogs = pgTable('audit_logs', {
  id: uuid('id').primaryKey().defaultRandom(),
  actorUserId: uuid('actor_user_id'),
  actorRole: varchar('actor_role', { length: 64 }),
  action: varchar('action', { length: 128 }).notNull(),
  entityType: varchar('entity_type', { length: 64 }).notNull(),
  entityId: varchar('entity_id', { length: 128 }).notNull(),
  requestId: varchar('request_id', { length: 64 }).notNull(),
  reason: text('reason'),
  oldValue: jsonb('old_value'),
  newValue: jsonb('new_value'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});
