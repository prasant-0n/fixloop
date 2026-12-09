import { sql } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { users } from './iam.tables.js';
import { fileObjects } from './customer-files.tables.js';

export const organizations = pgTable('organizations', {
  id: uuid('id').primaryKey().defaultRandom(),
  code: varchar('code', { length: 24 }).notNull().unique(),
  legalName: varchar('legal_name', { length: 160 }).notNull(),
  tradeName: varchar('trade_name', { length: 160 }),
  gstin: varchar('gstin', { length: 15 }),
  panMasked: varchar('pan_masked', { length: 16 }),
  primaryCity: varchar('primary_city', { length: 80 }).notNull().default('Bengaluru'),
  supportPhone: varchar('support_phone', { length: 20 }),
  kycStatus: varchar('kyc_status', { length: 32 }).notNull().default('DRAFT'),
  kycReviewedBy: uuid('kyc_reviewed_by').references(() => users.id, { onDelete: 'set null' }),
  kycReviewedAt: timestamp('kyc_reviewed_at', { withTimezone: true }),
  kycReasonCode: varchar('kyc_reason_code', { length: 64 }),
  kycReviewNotes: text('kyc_review_notes'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const organizationMembers = pgTable(
  'organization_members',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    memberRole: varchar('member_role', { length: 32 }).notNull(),
    status: varchar('status', { length: 24 }).notNull().default('ACTIVE'),
    joinedAt: timestamp('joined_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('org_members_active_unique_idx')
      .on(table.organizationId, table.userId)
      .where(sql`${table.status} = 'ACTIVE'`),
    index('org_members_user_status_idx').on(table.userId, table.status),
  ],
);

export const organizationInvitations = pgTable(
  'organization_invitations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    invitedByUserId: uuid('invited_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    email: varchar('email', { length: 255 }).notNull(),
    memberRole: varchar('member_role', { length: 32 }).notNull().default('TECHNICIAN'),
    tokenHash: varchar('token_hash', { length: 128 }).notNull().unique(),
    status: varchar('status', { length: 24 }).notNull().default('PENDING'),
    acceptedByUserId: uuid('accepted_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    acceptedAt: timestamp('accepted_at', { withTimezone: true }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('org_invitations_org_status_idx').on(table.organizationId, table.status, table.createdAt),
  ],
);

export const organizationVerificationDocuments = pgTable(
  'organization_verification_documents',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    fileId: uuid('file_id')
      .notNull()
      .references(() => fileObjects.id, { onDelete: 'cascade' }),
    documentType: varchar('document_type', { length: 48 }).notNull(),
    status: varchar('status', { length: 32 }).notNull().default('PENDING'),
    reviewerNote: text('reviewer_note'),
    isCurrent: boolean('is_current').notNull().default(true),
    uploadedByUserId: uuid('uploaded_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('org_verification_docs_current_unique_idx')
      .on(table.organizationId, table.documentType)
      .where(sql`${table.isCurrent} = true`),
  ],
);

export const providerServiceAreas = pgTable(
  'provider_service_areas',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    pincode: varchar('pincode', { length: 6 }).notNull(),
    city: varchar('city', { length: 80 }).notNull().default('Bengaluru'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('provider_service_areas_org_pin_unique_idx').on(
      table.organizationId,
      table.pincode,
    ),
    index('provider_service_areas_pin_active_idx').on(table.pincode, table.isActive),
  ],
);

export const technicianProfiles = pgTable('technician_profiles', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id')
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: 'cascade' }),
  code: varchar('code', { length: 24 }).notNull().unique(),
  primaryOrganizationId: uuid('primary_organization_id').references(() => organizations.id, {
    onDelete: 'set null',
  }),
  displayName: varchar('display_name', { length: 120 }).notNull(),
  headline: varchar('headline', { length: 180 }),
  yearsExperience: integer('years_experience').notNull().default(1),
  primaryCity: varchar('primary_city', { length: 80 }).notNull().default('Bengaluru'),
  panMasked: varchar('pan_masked', { length: 16 }),
  kycStatus: varchar('kyc_status', { length: 32 }).notNull().default('DRAFT'),
  kycSubmittedAt: timestamp('kyc_submitted_at', { withTimezone: true }),
  kycReviewedAt: timestamp('kyc_reviewed_at', { withTimezone: true }),
  kycReviewedBy: uuid('kyc_reviewed_by').references(() => users.id, { onDelete: 'set null' }),
  kycReasonCode: varchar('kyc_reason_code', { length: 64 }),
  kycReviewNotes: text('kyc_review_notes'),
  isAvailableForDispatch: boolean('is_available_for_dispatch').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const technicianSkills = pgTable(
  'technician_skills',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    technicianId: uuid('technician_id')
      .notNull()
      .references(() => technicianProfiles.id, { onDelete: 'cascade' }),
    skillKey: varchar('skill_key', { length: 80 }).notNull(),
    skillName: varchar('skill_name', { length: 120 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('tech_skills_tech_key_unique_idx').on(table.technicianId, table.skillKey),
  ],
);

export const technicianDocuments = pgTable(
  'technician_documents',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    technicianId: uuid('technician_id')
      .notNull()
      .references(() => technicianProfiles.id, { onDelete: 'cascade' }),
    fileId: uuid('file_id')
      .notNull()
      .references(() => fileObjects.id, { onDelete: 'cascade' }),
    documentType: varchar('document_type', { length: 48 }).notNull(),
    status: varchar('status', { length: 32 }).notNull().default('PENDING'),
    reviewerNote: text('reviewer_note'),
    isCurrent: boolean('is_current').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('tech_docs_current_unique_idx')
      .on(table.technicianId, table.documentType)
      .where(sql`${table.isCurrent} = true`),
  ],
);

export const technicianVerificationReviews = pgTable(
  'technician_verification_reviews',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    technicianId: uuid('technician_id')
      .notNull()
      .references(() => technicianProfiles.id, { onDelete: 'cascade' }),
    reviewerUserId: uuid('reviewer_user_id').references(() => users.id, { onDelete: 'set null' }),
    decision: varchar('decision', { length: 32 }).notNull(),
    reasonCode: varchar('reason_code', { length: 64 }),
    notes: text('notes').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('tech_verification_reviews_tech_created_idx').on(table.technicianId, table.createdAt),
  ],
);

export const technicianServiceAreas = pgTable(
  'technician_service_areas',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    technicianId: uuid('technician_id')
      .notNull()
      .references(() => technicianProfiles.id, { onDelete: 'cascade' }),
    pincode: varchar('pincode', { length: 6 }).notNull(),
    serviceAreaStatus: varchar('service_area_status', { length: 24 }).notNull().default('ACTIVE'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('tech_service_areas_tech_pin_unique_idx').on(table.technicianId, table.pincode),
    index('tech_service_areas_pin_status_idx').on(table.pincode, table.serviceAreaStatus),
  ],
);
