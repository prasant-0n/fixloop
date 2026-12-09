import { and, asc, eq, gt, inArray, lt } from 'drizzle-orm';
import type {
  AvailabilityExceptionDto,
  AvailabilityExceptionType,
  CreateAvailabilityExceptionRequest,
  WorkingScheduleDayDto,
} from '@fixloop/contracts';
import type { Database } from '../../shared/db/client.js';
import {
  bookings,
  technicianAvailabilityExceptions,
  technicianWorkingSchedules,
} from '../../shared/db/schema/index.js';
import { IST_TIMEZONE, defaultWeeklySchedule, type BusyInterval } from './scheduling.engine.js';

export type SchedulingDbTx = Parameters<Parameters<Database['transaction']>[0]>[0];

function toScheduleDto(row: typeof technicianWorkingSchedules.$inferSelect): WorkingScheduleDayDto {
  return {
    dayOfWeek: row.dayOfWeek,
    isEnabled: row.isEnabled,
    startTimeLocal: row.startTimeLocal,
    endTimeLocal: row.endTimeLocal,
    breakStartLocal: row.breakStartLocal,
    breakEndLocal: row.breakEndLocal,
    slotDurationMinutes: row.slotDurationMinutes,
  };
}

function toExceptionDto(
  row: typeof technicianAvailabilityExceptions.$inferSelect,
): AvailabilityExceptionDto {
  return {
    id: row.id,
    exceptionDate: row.exceptionDate,
    exceptionType: row.exceptionType as AvailabilityExceptionType,
    startTimeLocal: row.startTimeLocal,
    endTimeLocal: row.endTimeLocal,
    reason: row.reason,
    serviceTimezone: row.serviceTimezone,
    createdAt: row.createdAt.toISOString(),
  };
}

export class SchedulingRepository {
  constructor(private readonly db: Database) {}

  async runInTx<T>(fn: (tx: SchedulingDbTx) => Promise<T>): Promise<T> {
    return this.db.transaction(fn);
  }

  async getWeeklySchedule(technicianId: string): Promise<WorkingScheduleDayDto[]> {
    const rows = await this.db
      .select()
      .from(technicianWorkingSchedules)
      .where(eq(technicianWorkingSchedules.technicianId, technicianId))
      .orderBy(asc(technicianWorkingSchedules.dayOfWeek));

    if (rows.length === 0) {
      return defaultWeeklySchedule();
    }

    const byDay = new Map(rows.map((r) => [r.dayOfWeek, toScheduleDto(r)]));
    return defaultWeeklySchedule().map((def) => byDay.get(def.dayOfWeek) ?? def);
  }

  async replaceWeeklySchedule(
    tx: SchedulingDbTx,
    technicianId: string,
    days: WorkingScheduleDayDto[],
  ): Promise<void> {
    await tx
      .delete(technicianWorkingSchedules)
      .where(eq(technicianWorkingSchedules.technicianId, technicianId));

    const defaults = defaultWeeklySchedule();
    const byDay = new Map(days.map((d) => [d.dayOfWeek, d]));
    const fullWeek = defaults.map((def) => byDay.get(def.dayOfWeek) ?? def);

    await tx.insert(technicianWorkingSchedules).values(
      fullWeek.map((d) => ({
        technicianId,
        dayOfWeek: d.dayOfWeek,
        isEnabled: d.isEnabled,
        startTimeLocal: d.startTimeLocal,
        endTimeLocal: d.endTimeLocal,
        breakStartLocal: d.breakStartLocal ?? null,
        breakEndLocal: d.breakEndLocal ?? null,
        slotDurationMinutes: d.slotDurationMinutes,
        serviceTimezone: IST_TIMEZONE,
      })),
    );
  }

  async listExceptions(technicianId: string): Promise<AvailabilityExceptionDto[]> {
    const rows = await this.db
      .select()
      .from(technicianAvailabilityExceptions)
      .where(eq(technicianAvailabilityExceptions.technicianId, technicianId))
      .orderBy(asc(technicianAvailabilityExceptions.exceptionDate));

    return rows.map(toExceptionDto);
  }

  async listBusyBookingIntervals(
    technicianId: string,
    rangeStartUtc: Date,
    rangeEndUtc: Date,
  ): Promise<BusyInterval[]> {
    const rows = await this.db
      .select({
        startAt: bookings.scheduledStartAt,
        endAt: bookings.scheduledEndAt,
      })
      .from(bookings)
      .where(
        and(
          eq(bookings.assignedTechnicianId, technicianId),
          inArray(bookings.status, ['CONFIRMED', 'IN_PROGRESS', 'COMPLETION_PENDING']),
          lt(bookings.scheduledStartAt, rangeEndUtc),
          gt(bookings.scheduledEndAt, rangeStartUtc),
        ),
      );
    return rows;
  }

  async createException(
    technicianId: string,
    input: CreateAvailabilityExceptionRequest,
  ): Promise<AvailabilityExceptionDto> {
    const [created] = await this.db
      .insert(technicianAvailabilityExceptions)
      .values({
        technicianId,
        exceptionDate: input.exceptionDate,
        exceptionType: input.exceptionType,
        startTimeLocal:
          input.exceptionType === 'HOLIDAY_OFF' ? null : (input.startTimeLocal ?? null),
        endTimeLocal: input.exceptionType === 'HOLIDAY_OFF' ? null : (input.endTimeLocal ?? null),
        reason: input.reason ?? null,
        serviceTimezone: IST_TIMEZONE,
      })
      .returning();

    if (!created) throw new Error('Failed to create availability exception');
    return toExceptionDto(created);
  }

  async deleteOwnedException(technicianId: string, exceptionId: string): Promise<boolean> {
    const [deleted] = await this.db
      .delete(technicianAvailabilityExceptions)
      .where(
        and(
          eq(technicianAvailabilityExceptions.id, exceptionId),
          eq(technicianAvailabilityExceptions.technicianId, technicianId),
        ),
      )
      .returning({ id: technicianAvailabilityExceptions.id });

    return Boolean(deleted);
  }
}
