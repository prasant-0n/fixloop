import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  pgTable,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { technicianProfiles } from './organizations-technicians.tables.js';

export const technicianWorkingSchedules = pgTable(
  'technician_working_schedules',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    technicianId: uuid('technician_id')
      .notNull()
      .references(() => technicianProfiles.id, { onDelete: 'cascade' }),
    dayOfWeek: integer('day_of_week').notNull(), // 0 = Sunday .. 6 = Saturday
    isEnabled: boolean('is_enabled').notNull().default(true),
    startTimeLocal: varchar('start_time_local', { length: 5 }).notNull(), // HH:mm in IST
    endTimeLocal: varchar('end_time_local', { length: 5 }).notNull(),
    breakStartLocal: varchar('break_start_local', { length: 5 }),
    breakEndLocal: varchar('break_end_local', { length: 5 }),
    slotDurationMinutes: integer('slot_duration_minutes').notNull().default(60),
    serviceTimezone: varchar('service_timezone', { length: 64 }).notNull().default('Asia/Kolkata'),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('tech_working_schedules_tech_day_unique_idx').on(
      table.technicianId,
      table.dayOfWeek,
    ),
    check(
      'tech_working_schedules_day_chk',
      sql`${table.dayOfWeek} >= 0 AND ${table.dayOfWeek} <= 6`,
    ),
    check(
      'tech_working_schedules_slot_duration_chk',
      sql`${table.slotDurationMinutes} >= 15 AND ${table.slotDurationMinutes} <= 240`,
    ),
  ],
);

export const technicianAvailabilityExceptions = pgTable(
  'technician_availability_exceptions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    technicianId: uuid('technician_id')
      .notNull()
      .references(() => technicianProfiles.id, { onDelete: 'cascade' }),
    exceptionDate: varchar('exception_date', { length: 10 }).notNull(), // YYYY-MM-DD in IST
    exceptionType: varchar('exception_type', { length: 24 }).notNull().default('HOLIDAY_OFF'),
    startTimeLocal: varchar('start_time_local', { length: 5 }),
    endTimeLocal: varchar('end_time_local', { length: 5 }),
    reason: varchar('reason', { length: 240 }),
    serviceTimezone: varchar('service_timezone', { length: 64 }).notNull().default('Asia/Kolkata'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('tech_avail_exceptions_tech_date_idx').on(table.technicianId, table.exceptionDate),
  ],
);
