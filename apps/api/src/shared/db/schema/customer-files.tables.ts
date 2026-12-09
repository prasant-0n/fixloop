import { boolean, index, integer, pgTable, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';
import { users } from './iam.tables.js';

export const userAddresses = pgTable(
  'user_addresses',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    label: varchar('label', { length: 80 }).notNull(),
    streetLine1: varchar('street_line1', { length: 200 }).notNull(),
    landmark: varchar('landmark', { length: 120 }),
    city: varchar('city', { length: 80 }).notNull().default('Bengaluru'),
    state: varchar('state', { length: 80 }).notNull().default('Karnataka'),
    pincode: varchar('pincode', { length: 6 }).notNull(),
    isDefault: boolean('is_default').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('user_addresses_user_default_idx').on(table.userId, table.isDefault),
    index('user_addresses_user_created_idx').on(table.userId, table.createdAt),
  ],
);

export const fileObjects = pgTable(
  'file_objects',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    storageKey: varchar('storage_key', { length: 512 }).notNull().unique(),
    originalFilename: varchar('original_filename', { length: 255 }).notNull(),
    mimeType: varchar('mime_type', { length: 128 }).notNull(),
    byteSize: integer('byte_size').notNull(),
    sha256: varchar('sha256', { length: 64 }).notNull(),
    uploadedByUserId: uuid('uploaded_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    ownerUserId: uuid('owner_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    organizationId: uuid('organization_id'),
    accessScope: varchar('access_scope', { length: 32 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('file_objects_owner_scope_idx').on(table.ownerUserId, table.accessScope),
    index('file_objects_org_scope_idx').on(table.organizationId, table.accessScope),
  ],
);
