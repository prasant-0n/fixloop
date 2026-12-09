import { describe, expect, it } from 'vitest';
import { ValidationError } from '@fixloop/shared-kernel';
import {
  assertValidIstDate,
  computeAvailableSlots,
  defaultWeeklySchedule,
  getIstDateString,
  getIstDayOfWeek,
  isIntervalWithinAvailability,
  istDateTimeToUtc,
  validateAvailabilityExceptionInput,
  validateWorkingScheduleDays,
} from './scheduling.engine.js';

describe('Scheduling IST timezone & slot boundary engine', () => {
  it('converts midnight and morning IST dates cleanly across UTC day boundaries', () => {
    // 2026-12-10 00:00 IST (Thursday) = 2026-12-09 18:30 UTC
    const midnightIst = istDateTimeToUtc('2026-12-10', '00:00');
    expect(midnightIst.toISOString()).toBe('2026-12-09T18:30:00.000Z');
    expect(getIstDateString(midnightIst)).toBe('2026-12-10');
    expect(getIstDayOfWeek('2026-12-10')).toBe(4); // Thursday

    const morningIst = istDateTimeToUtc('2026-12-10', '09:00');
    expect(morningIst.toISOString()).toBe('2026-12-10T03:30:00.000Z');
  });

  it('validates leap dates and working schedule break boundaries', () => {
    expect(() => assertValidIstDate('2026-02-29')).toThrowError(ValidationError);
    expect(() => assertValidIstDate('2028-02-29')).not.toThrow();

    const week = defaultWeeklySchedule();
    expect(() => validateWorkingScheduleDays(week)).not.toThrow();

    expect(() =>
      validateWorkingScheduleDays([
        {
          dayOfWeek: 1,
          isEnabled: true,
          startTimeLocal: '10:00',
          endTimeLocal: '18:00',
          breakStartLocal: '09:00',
          breakEndLocal: '10:30',
          slotDurationMinutes: 60,
        },
      ]),
    ).toThrowError(ValidationError);

    expect(() =>
      validateAvailabilityExceptionInput({
        exceptionDate: '2026-12-12',
        exceptionType: 'PARTIAL_BLOCK',
        startTimeLocal: '15:00',
        endTimeLocal: '14:00',
      }),
    ).toThrowError(ValidationError);
  });

  it('computes slots excluding breaks, HOLIDAY_OFF, PARTIAL_BLOCK, CUSTOM_HOURS, busy intervals, and lead time', () => {
    const weekly = defaultWeeklySchedule().map((d) =>
      d.dayOfWeek === 4
        ? {
            dayOfWeek: 4,
            isEnabled: true,
            startTimeLocal: '09:00',
            endTimeLocal: '18:00',
            breakStartLocal: '13:00',
            breakEndLocal: '14:00',
            slotDurationMinutes: 60,
          }
        : d,
    );

    const slots = computeAvailableSlots({
      weeklySchedules: weekly,
      exceptions: [
        // Dec 11 (Fri) is full holiday off
        {
          id: '11111111-1111-1111-1111-111111111111',
          exceptionDate: '2026-12-11',
          exceptionType: 'HOLIDAY_OFF',
          startTimeLocal: null,
          endTimeLocal: null,
          reason: 'Family function',
          serviceTimezone: 'Asia/Kolkata',
          createdAt: '2026-12-09T00:00:00.000Z',
        },
        // Dec 10 (Thu) has 15:00-17:00 blocked
        {
          id: '22222222-2222-2222-2222-222222222222',
          exceptionDate: '2026-12-10',
          exceptionType: 'PARTIAL_BLOCK',
          startTimeLocal: '15:00',
          endTimeLocal: '17:00',
          reason: 'Clinic visit',
          serviceTimezone: 'Asia/Kolkata',
          createdAt: '2026-12-09T00:00:00.000Z',
        },
        // Dec 12 (Sat) has custom 10:00-12:00 window
        {
          id: '33333333-3333-3333-3333-333333333333',
          exceptionDate: '2026-12-12',
          exceptionType: 'CUSTOM_HOURS',
          startTimeLocal: '10:00',
          endTimeLocal: '12:00',
          reason: 'Morning shift only',
          serviceTimezone: 'Asia/Kolkata',
          createdAt: '2026-12-09T00:00:00.000Z',
        },
      ],
      busyIntervals: [
        {
          startAt: istDateTimeToUtc('2026-12-10', '10:00'),
          endAt: istDateTimeToUtc('2026-12-10', '11:00'),
        },
      ],
      fromDateIst: '2026-12-10',
      toDateIst: '2026-12-12',
      nowUtc: istDateTimeToUtc('2026-12-10', '08:45'), // 30m lead excludes 09:00
      minLeadMinutes: 30,
    });

    const thuLocals = slots.filter((s) => s.dateIst === '2026-12-10').map((s) => s.startLocal);
    const friLocals = slots.filter((s) => s.dateIst === '2026-12-11').map((s) => s.startLocal);
    const satLocals = slots.filter((s) => s.dateIst === '2026-12-12').map((s) => s.startLocal);

    // Thu: 09:00 excluded by lead time, 10:00 excluded by busy, 13:00 by break, 15:00 & 16:00 by partial block
    expect(thuLocals).toEqual(['11:00', '12:00', '14:00', '17:00']);
    // Fri: full day off
    expect(friLocals).toEqual([]);
    // Sat: custom 10:00-12:00 -> 10:00 and 11:00
    expect(satLocals).toEqual(['10:00', '11:00']);

    expect(
      isIntervalWithinAvailability({
        startAtUtc: istDateTimeToUtc('2026-12-10', '11:00'),
        endAtUtc: istDateTimeToUtc('2026-12-10', '12:00'),
        weeklySchedules: weekly,
        exceptions: [],
      }),
    ).toBe(true);

    // Overlaps break 13:00-14:00
    expect(
      isIntervalWithinAvailability({
        startAtUtc: istDateTimeToUtc('2026-12-10', '13:00'),
        endAtUtc: istDateTimeToUtc('2026-12-10', '14:00'),
        weeklySchedules: weekly,
        exceptions: [],
      }),
    ).toBe(false);
  });
});
