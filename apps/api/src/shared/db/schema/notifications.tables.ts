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
import { fileObjects } from './customer-files.tables.js';
import { users } from './iam.tables.js';

export const notifications = pgTable(
  'notifications',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    eventId: uuid('event_id'),
    eventName: varchar('event_name', { length: 128 }).notNull(),
    category: varchar('category', { length: 32 }).notNull().default('SYSTEM'),
    title: varchar('title', { length: 180 }).notNull(),
    body: text('body').notNull(),
    actionPath: varchar('action_path', { length: 240 }),
    metadata: jsonb('metadata').$type<Record<string, unknown>>(),
    isRead: boolean('is_read').notNull().default(false),
    readAt: timestamp('read_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('notifications_user_created_id_idx').on(table.userId, table.createdAt, table.id),
    uniqueIndex('notifications_user_event_unique_idx').on(table.userId, table.eventId),
  ],
);

export const notificationTemplates = pgTable('notification_templates', {
  id: uuid('id').primaryKey().defaultRandom(),
  eventName: varchar('event_name', { length: 128 }).notNull().unique(),
  titleTemplate: varchar('title_template', { length: 180 }).notNull(),
  bodyTemplate: text('body_template').notNull(),
  defaultChannel: varchar('default_channel', { length: 16 }).notNull().default('BOTH'),
  isActive: boolean('is_active').notNull().default(true),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const notificationPreferences = pgTable('notification_preferences', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id')
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: 'cascade' }),
  inAppEnabled: boolean('in_app_enabled').notNull().default(true),
  emailEnabled: boolean('email_enabled').notNull().default(true),
  marketingOptIn: boolean('marketing_opt_in').notNull().default(false),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const notificationDeliveries = pgTable(
  'notification_deliveries',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    notificationId: uuid('notification_id').references(() => notifications.id, {
      onDelete: 'set null',
    }),
    eventId: uuid('event_id').notNull(),
    recipientUserId: uuid('recipient_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    channel: varchar('channel', { length: 16 }).notNull(),
    status: varchar('status', { length: 24 }).notNull(),
    attemptCount: integer('attempt_count').notNull().default(1),
    lastError: text('last_error'),
    deliveredAt: timestamp('delivered_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('notification_deliveries_event_channel_user_unique_idx').on(
      table.eventId,
      table.channel,
      table.recipientUserId,
    ),
    index('notification_deliveries_status_idx').on(table.status, table.createdAt),
  ],
);

export const dataExportJobs = pgTable(
  'data_export_jobs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    status: varchar('status', { length: 24 }).notNull().default('PENDING'),
    fileId: uuid('file_id').references(() => fileObjects.id, { onDelete: 'set null' }),
    errorMessage: text('error_message'),
    requestedAt: timestamp('requested_at', { withTimezone: true }).notNull().defaultNow(),
    completedAt: timestamp('completed_at', { withTimezone: true }),
  },
  (table) => [index('data_export_jobs_user_requested_idx').on(table.userId, table.requestedAt)],
);
