import type {
  AvailabilityExceptionDto,
  AvailableSlotDto,
  CreateAvailabilityExceptionRequest,
  WorkingScheduleDayDto,
} from '@fixloop/contracts';
import { DEFAULT_SERVICE_TIMEZONE, ValidationError } from '@fixloop/shared-kernel';

export const IST_TIMEZONE = DEFAULT_SERVICE_TIMEZONE; // 'Asia/Kolkata'

interface MinuteInterval {
  startMin: number;
  endMin: number;
}

export interface BusyInterval {
  startAt: Date;
  endAt: Date;
}

export function parseTimeToMinutes(hhmm: string): number {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm.trim());
  if (!match) {
    throw new ValidationError(`Invalid local time "${hhmm}". Expected HH:mm.`);
  }
  return Number(match[1]) * 60 + Number(match[2]);
}

export function minutesToHHmm(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function assertValidIstDate(dateStr: string): void {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) {
    throw new ValidationError(`Invalid date "${dateStr}". Expected YYYY-MM-DD.`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const probe = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() + 1 !== month ||
    probe.getUTCDate() !== day
  ) {
    throw new ValidationError(`Calendar date "${dateStr}" does not exist.`);
  }
}

export function istDateTimeToUtc(dateStr: string, hhmm: string): Date {
  assertValidIstDate(dateStr);
  parseTimeToMinutes(hhmm);
  return new Date(`${dateStr}T${hhmm}:00+05:30`);
}

export function getIstDateString(instant: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: IST_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(instant);
}

export function getIstDayOfWeek(dateStr: string): number {
  assertValidIstDate(dateStr);
  // Noon IST (06:30 UTC) has identical weekday across UTC and IST
  return new Date(`${dateStr}T12:00:00+05:30`).getUTCDay();
}

export function addDaysToIstDate(dateStr: string, days: number): string {
  assertValidIstDate(dateStr);
  const noonUtc = new Date(`${dateStr}T12:00:00+05:30`).getTime();
  return getIstDateString(new Date(noonUtc + days * 86_400_000));
}

export function diffDaysBetweenIstDates(fromDate: string, toDate: string): number {
  assertValidIstDate(fromDate);
  assertValidIstDate(toDate);
  const startMs = new Date(`${fromDate}T12:00:00+05:30`).getTime();
  const endMs = new Date(`${toDate}T12:00:00+05:30`).getTime();
  return Math.round((endMs - startMs) / 86_400_000);
}

export function validateWorkingScheduleDays(days: ReadonlyArray<WorkingScheduleDayDto>): void {
  const seen = new Set<number>();
  for (const day of days) {
    if (seen.has(day.dayOfWeek)) {
      throw new ValidationError(`Duplicate schedule rule for dayOfWeek ${day.dayOfWeek}`);
    }
    seen.add(day.dayOfWeek);

    const startMin = parseTimeToMinutes(day.startTimeLocal);
    const endMin = parseTimeToMinutes(day.endTimeLocal);

    if (day.isEnabled && startMin >= endMin) {
      throw new ValidationError(
        `Day ${day.dayOfWeek}: startTimeLocal (${day.startTimeLocal}) must precede endTimeLocal (${day.endTimeLocal})`,
      );
    }

    const hasBreakStart = Boolean(day.breakStartLocal);
    const hasBreakEnd = Boolean(day.breakEndLocal);
    if (hasBreakStart !== hasBreakEnd) {
      throw new ValidationError(
        `Day ${day.dayOfWeek}: both breakStartLocal and breakEndLocal are required`,
      );
    }

    if (hasBreakStart && hasBreakEnd && day.isEnabled) {
      const breakStart = parseTimeToMinutes(day.breakStartLocal!);
      const breakEnd = parseTimeToMinutes(day.breakEndLocal!);
      if (breakStart >= breakEnd) {
        throw new ValidationError(`Day ${day.dayOfWeek}: break start must precede break end`);
      }
      if (breakStart < startMin || breakEnd > endMin) {
        throw new ValidationError(
          `Day ${day.dayOfWeek}: break window must fall within working hours`,
        );
      }
    }
  }
}

export function validateAvailabilityExceptionInput(
  input: CreateAvailabilityExceptionRequest,
): void {
  assertValidIstDate(input.exceptionDate);
  if (input.exceptionType === 'HOLIDAY_OFF') return;

  if (!input.startTimeLocal || !input.endTimeLocal) {
    throw new ValidationError(
      `${input.exceptionType} exception requires both startTimeLocal and endTimeLocal`,
    );
  }

  const startMin = parseTimeToMinutes(input.startTimeLocal);
  const endMin = parseTimeToMinutes(input.endTimeLocal);
  if (startMin >= endMin) {
    throw new ValidationError('Exception startTimeLocal must precede endTimeLocal');
  }
}

function subtractInterval(
  intervals: ReadonlyArray<MinuteInterval>,
  blocker: MinuteInterval,
): MinuteInterval[] {
  const result: MinuteInterval[] = [];
  for (const iv of intervals) {
    if (blocker.endMin <= iv.startMin || blocker.startMin >= iv.endMin) {
      result.push(iv);
      continue;
    }
    if (blocker.startMin > iv.startMin) {
      result.push({ startMin: iv.startMin, endMin: blocker.startMin });
    }
    if (blocker.endMin < iv.endMin) {
      result.push({ startMin: blocker.endMin, endMin: iv.endMin });
    }
  }
  return result;
}

export function defaultWeeklySchedule(): WorkingScheduleDayDto[] {
  return Array.from({ length: 7 }, (_, dayOfWeek) => ({
    dayOfWeek,
    isEnabled: dayOfWeek !== 0, // Mon-Sat open, Sunday off by default
    startTimeLocal: '09:00',
    endTimeLocal: dayOfWeek === 6 ? '17:00' : '19:00',
    breakStartLocal: '13:00',
    breakEndLocal: '14:00',
    slotDurationMinutes: 60,
  }));
}

export function computeOpenIntervalsForIstDate(params: {
  dateIst: string;
  weeklySchedules: ReadonlyArray<WorkingScheduleDayDto>;
  exceptions: ReadonlyArray<AvailabilityExceptionDto>;
}): { intervals: MinuteInterval[]; slotDurationMinutes: number } {
  const { dateIst, weeklySchedules, exceptions } = params;
  const dayOfWeek = getIstDayOfWeek(dateIst);
  const dayExceptions = exceptions.filter((ex) => ex.exceptionDate === dateIst);

  if (dayExceptions.some((ex) => ex.exceptionType === 'HOLIDAY_OFF')) {
    return { intervals: [], slotDurationMinutes: 60 };
  }

  const weekly = weeklySchedules.find((w) => w.dayOfWeek === dayOfWeek);
  const defaultDuration = weekly?.slotDurationMinutes ?? 60;
  let openIntervals: MinuteInterval[] = [];

  const customHours = dayExceptions.filter((ex) => ex.exceptionType === 'CUSTOM_HOURS');
  if (customHours.length > 0) {
    for (const custom of customHours) {
      if (custom.startTimeLocal && custom.endTimeLocal) {
        openIntervals.push({
          startMin: parseTimeToMinutes(custom.startTimeLocal),
          endMin: parseTimeToMinutes(custom.endTimeLocal),
        });
      }
    }
  } else if (weekly && weekly.isEnabled) {
    openIntervals = [
      {
        startMin: parseTimeToMinutes(weekly.startTimeLocal),
        endMin: parseTimeToMinutes(weekly.endTimeLocal),
      },
    ];
    if (weekly.breakStartLocal && weekly.breakEndLocal) {
      openIntervals = subtractInterval(openIntervals, {
        startMin: parseTimeToMinutes(weekly.breakStartLocal),
        endMin: parseTimeToMinutes(weekly.breakEndLocal),
      });
    }
  }

  for (const block of dayExceptions.filter((ex) => ex.exceptionType === 'PARTIAL_BLOCK')) {
    if (block.startTimeLocal && block.endTimeLocal) {
      openIntervals = subtractInterval(openIntervals, {
        startMin: parseTimeToMinutes(block.startTimeLocal),
        endMin: parseTimeToMinutes(block.endTimeLocal),
      });
    }
  }

  return { intervals: openIntervals, slotDurationMinutes: defaultDuration };
}

export function computeAvailableSlots(params: {
  weeklySchedules: ReadonlyArray<WorkingScheduleDayDto>;
  exceptions: ReadonlyArray<AvailabilityExceptionDto>;
  busyIntervals?: ReadonlyArray<BusyInterval>;
  fromDateIst: string;
  toDateIst: string;
  slotMinutesOverride?: number;
  nowUtc?: Date;
  minLeadMinutes?: number;
}): AvailableSlotDto[] {
  const diff = diffDaysBetweenIstDates(params.fromDateIst, params.toDateIst);
  if (diff < 0) {
    throw new ValidationError('fromDate must precede or equal toDate');
  }
  if (diff > 14) {
    throw new ValidationError('Availability queries cannot span more than 14 days');
  }

  const now = params.nowUtc ?? new Date();
  const minStartMs = now.getTime() + (params.minLeadMinutes ?? 30) * 60_000;
  const busy = params.busyIntervals ?? [];
  const slots: AvailableSlotDto[] = [];

  for (let offset = 0; offset <= diff; offset += 1) {
    const dateIst = addDaysToIstDate(params.fromDateIst, offset);
    const dayOfWeek = getIstDayOfWeek(dateIst);
    const { intervals, slotDurationMinutes } = computeOpenIntervalsForIstDate({
      dateIst,
      weeklySchedules: params.weeklySchedules,
      exceptions: params.exceptions,
    });

    const stepMinutes = params.slotMinutesOverride ?? slotDurationMinutes;
    for (const iv of intervals) {
      for (let cursor = iv.startMin; cursor + stepMinutes <= iv.endMin; cursor += stepMinutes) {
        const startLocal = minutesToHHmm(cursor);
        const endLocal = minutesToHHmm(cursor + stepMinutes);
        const startAt = istDateTimeToUtc(dateIst, startLocal);
        const endAt = istDateTimeToUtc(dateIst, endLocal);

        if (startAt.getTime() < minStartMs) continue;

        const overlapsBusy = busy.some((b) => startAt < b.endAt && endAt > b.startAt);
        if (overlapsBusy) continue;

        slots.push({
          dateIst,
          dayOfWeek,
          startLocal,
          endLocal,
          startAtUtc: startAt.toISOString(),
          endAtUtc: endAt.toISOString(),
          serviceTimezone: IST_TIMEZONE,
        });
      }
    }
  }

  return slots;
}

export function isIntervalWithinAvailability(params: {
  startAtUtc: Date;
  endAtUtc: Date;
  weeklySchedules: ReadonlyArray<WorkingScheduleDayDto>;
  exceptions: ReadonlyArray<AvailabilityExceptionDto>;
  busyIntervals?: ReadonlyArray<BusyInterval>;
}): boolean {
  if (params.startAtUtc >= params.endAtUtc) return false;
  const startDateIst = getIstDateString(params.startAtUtc);
  const endDateIst = getIstDateString(new Date(params.endAtUtc.getTime() - 1));
  if (startDateIst !== endDateIst) return false;

  const formatHHmm = (d: Date) =>
    new Intl.DateTimeFormat('en-GB', {
      timeZone: IST_TIMEZONE,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(d);

  const reqStartMin = parseTimeToMinutes(formatHHmm(params.startAtUtc));
  const endHm = formatHHmm(params.endAtUtc);
  const reqEndMin = endHm === '00:00' ? 1440 : parseTimeToMinutes(endHm);

  const { intervals } = computeOpenIntervalsForIstDate({
    dateIst: startDateIst,
    weeklySchedules: params.weeklySchedules,
    exceptions: params.exceptions,
  });

  const fitsOpen = intervals.some((iv) => reqStartMin >= iv.startMin && reqEndMin <= iv.endMin);
  if (!fitsOpen) return false;

  const overlapsBusy = (params.busyIntervals ?? []).some(
    (b) => params.startAtUtc < b.endAt && params.endAtUtc > b.startAt,
  );
  return !overlapsBusy;
}
