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
    const [weeklySchedules, exceptions] = await Promise.all([
      this.repo.getWeeklySchedule(params.technicianId),
      this.repo.listExceptions(params.technicianId),
    ]);
    return isIntervalWithinAvailability({
      startAtUtc: params.startAtUtc,
      endAtUtc: params.endAtUtc,
      weeklySchedules,
      exceptions,
      busyIntervals: [],
    });
  }

  async getAvailableSlotsForTechnician(params: {
    technicianId: string;
    fromDateIst: string;
    toDateIst: string;
    slotMinutesOverride?: number;
  }) {
    const [weeklySchedules, exceptions] = await Promise.all([
      this.repo.getWeeklySchedule(params.technicianId),
      this.repo.listExceptions(params.technicianId),
    ]);
    return computeAvailableSlots({
      weeklySchedules,
      exceptions,
      fromDateIst: params.fromDateIst,
      toDateIst: params.toDateIst,
      slotMinutesOverride: params.slotMinutesOverride,
    });
  }
}
