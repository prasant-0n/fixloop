import { sql } from 'drizzle-orm';
import {
  boolean,
  char,
  check,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { organizations } from './organizations-technicians.tables.js';

export const serviceCategories = pgTable('service_categories', {
  id: uuid('id').primaryKey().defaultRandom(),
  code: varchar('code', { length: 24 }).notNull().unique(),
  slug: varchar('slug', { length: 80 }).notNull().unique(),
  name: varchar('name', { length: 120 }).notNull(),
  description: text('description').notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const services = pgTable(
  'services',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    categoryId: uuid('category_id')
      .notNull()
      .references(() => serviceCategories.id, { onDelete: 'cascade' }),
    code: varchar('code', { length: 24 }).notNull().unique(),
    slug: varchar('slug', { length: 100 }).notNull().unique(),
    name: varchar('name', { length: 160 }).notNull(),
    description: text('description').notNull(),
    pricingModel: varchar('pricing_model', { length: 24 }).notNull().default('QUOTE_OR_FIXED'),
    currency: char('currency', { length: 3 }).notNull().default('INR'),
    defaultVisitFee: numeric('default_visit_fee', { precision: 12, scale: 2 }).notNull(),
    minEstimateInr: numeric('min_estimate_inr', { precision: 12, scale: 2 }).notNull(),
    maxEstimateInr: numeric('max_estimate_inr', { precision: 12, scale: 2 }).notNull(),
    medianSlaMinutes: integer('median_sla_minutes').notNull().default(60),
    defaultWarrantyDays: integer('default_warranty_days').notNull().default(30),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('services_category_active_idx').on(table.categoryId, table.isActive),
    check(
      'services_amounts_non_negative_chk',
      sql`${table.defaultVisitFee} >= 0 AND ${table.minEstimateInr} >= 0 AND ${table.maxEstimateInr} >= ${table.minEstimateInr}`,
    ),
  ],
);

export const serviceSkills = pgTable(
  'service_skills',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    serviceId: uuid('service_id')
      .notNull()
      .references(() => services.id, { onDelete: 'cascade' }),
    skillKey: varchar('skill_key', { length: 80 }).notNull(),
    skillName: varchar('skill_name', { length: 120 }).notNull(),
  },
  (table) => [
    uniqueIndex('service_skills_service_key_unique_idx').on(table.serviceId, table.skillKey),
  ],
);

export const providerServices = pgTable(
  'provider_services',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    serviceId: uuid('service_id')
      .notNull()
      .references(() => services.id, { onDelete: 'cascade' }),
    pricingType: varchar('pricing_type', { length: 24 }).notNull().default('QUOTED'),
    currency: char('currency', { length: 3 }).notNull().default('INR'),
    visitFeeInr: numeric('visit_fee_inr', { precision: 12, scale: 2 }).notNull(),
    basePriceInr: numeric('base_price_inr', { precision: 12, scale: 2 }),
    warrantyDays: integer('warranty_days').notNull().default(30),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('provider_services_org_service_unique_idx').on(
      table.organizationId,
      table.serviceId,
    ),
    index('provider_services_service_active_idx').on(table.serviceId, table.isActive),
    check(
      'provider_services_amounts_chk',
      sql`${table.visitFeeInr} >= 0 AND (${table.basePriceInr} IS NULL OR ${table.basePriceInr} >= 0)`,
    ),
  ],
);

export const systemPolicies = pgTable(
  'system_policies',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    policyKey: varchar('policy_key', { length: 80 }).notNull(),
    version: integer('version').notNull().default(1),
    title: varchar('title', { length: 160 }).notNull(),
    rules: jsonb('rules').$type<Record<string, unknown>>().notNull(),
    isCurrent: boolean('is_current').notNull().default(true),
    effectiveFrom: timestamp('effective_from', { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('system_policies_key_version_unique_idx').on(table.policyKey, table.version),
  ],
);
