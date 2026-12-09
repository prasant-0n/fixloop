import {
  computeAvailableSlots,
  isIntervalWithinAvailability,
  istDateTimeToUtc,
} from './scheduling.engine.js';
import type { SchedulingRepository } from './scheduling.repository.js';

export class SchedulingFacade {
  constructor(private readonly repo: SchedulingRepository) {}

  toIstUtcInstant(dateIst: string, hhmm: string): Date {
    return istDateTimeToUtc(dateIst, hhmm);
  }

  async isTechnicianAvailableForInterval(params: {
    technicianId: string;
    startAtUtc: Date;
    endAtUtc: Date;
  }): Promise<boolean> {
    const [weeklySchedules, exceptions, busyIntervals] = await Promise.all([
      this.repo.getWeeklySchedule(params.technicianId),
      this.repo.listExceptions(params.technicianId),
      this.repo.listBusyBookingIntervals(params.technicianId, params.startAtUtc, params.endAtUtc),
    ]);
    return isIntervalWithinAvailability({
      startAtUtc: params.startAtUtc,
      endAtUtc: params.endAtUtc,
      weeklySchedules,
      exceptions,
      busyIntervals,
    });
  }

  async getAvailableSlotsForTechnician(params: {
    technicianId: string;
    fromDateIst: string;
    toDateIst: string;
    slotMinutesOverride?: number;
  }) {
    const rangeStartUtc = istDateTimeToUtc(params.fromDateIst, '00:00');
    const rangeEndUtc = new Date(
      istDateTimeToUtc(params.toDateIst, '00:00').getTime() + 86_400_000,
    );
    const [weeklySchedules, exceptions, busyIntervals] = await Promise.all([
      this.repo.getWeeklySchedule(params.technicianId),
      this.repo.listExceptions(params.technicianId),
      this.repo.listBusyBookingIntervals(params.technicianId, rangeStartUtc, rangeEndUtc),
    ]);
    return computeAvailableSlots({
      weeklySchedules,
      exceptions,
      fromDateIst: params.fromDateIst,
      toDateIst: params.toDateIst,
      slotMinutesOverride: params.slotMinutesOverride,
      busyIntervals,
    });
  }
}
