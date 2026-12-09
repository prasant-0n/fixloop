import type {
  AvailabilityExceptionDto,
  CreateAvailabilityExceptionRequest,
  ReplaceWorkingScheduleRequest,
  TechnicianAvailabilityDto,
  TechnicianScheduleStateDto,
} from '@fixloop/contracts';
import { ForbiddenError, NotFoundError } from '@fixloop/shared-kernel';
import type { ActorContext } from '../../shared/auth/auth.middleware.js';
import type { TechniciansFacade } from '../technicians/technicians.facade.js';
import {
  IST_TIMEZONE,
  addDaysToIstDate,
  computeAvailableSlots,
  getIstDateString,
  validateAvailabilityExceptionInput,
  validateWorkingScheduleDays,
} from './scheduling.engine.js';
import { SchedulingRepository } from './scheduling.repository.js';

export interface SchedulingServiceDeps {
  repo: SchedulingRepository;
  techniciansFacade: TechniciansFacade;
}

export class SchedulingService {
  constructor(private readonly deps: SchedulingServiceDeps) {}

  private async requireTechnicianForActor(actor: ActorContext) {
    if (!actor.roles.includes('TECHNICIAN')) {
      throw new ForbiddenError('FORBIDDEN_RESOURCE', 'Technician role is required');
    }
    const summary = await this.deps.techniciansFacade.getTechnicianSummaryByUserId(actor.userId);
    if (!summary) {
      throw new NotFoundError(
        'Technician profile not initialized yet. Open Technician KYC profile first.',
      );
    }
    return summary;
  }

  async getMySchedule(actor: ActorContext): Promise<TechnicianScheduleStateDto> {
    const tech = await this.requireTechnicianForActor(actor);
    const [weekly, exceptions] = await Promise.all([
      this.deps.repo.getWeeklySchedule(tech.technicianId),
      this.deps.repo.listExceptions(tech.technicianId),
    ]);

    return {
      technicianId: tech.technicianId,
      technicianCode: tech.code,
      serviceTimezone: IST_TIMEZONE,
      weekly,
      exceptions,
    };
  }

  async replaceMyWorkingSchedule(
    actor: ActorContext,
    input: ReplaceWorkingScheduleRequest,
  ): Promise<TechnicianScheduleStateDto> {
    const tech = await this.requireTechnicianForActor(actor);
    validateWorkingScheduleDays(input.days);

    await this.deps.repo.runInTx((tx) =>
      this.deps.repo.replaceWeeklySchedule(tx, tech.technicianId, input.days),
    );

    return this.getMySchedule(actor);
  }

  async createMyException(
    actor: ActorContext,
    input: CreateAvailabilityExceptionRequest,
  ): Promise<AvailabilityExceptionDto> {
    const tech = await this.requireTechnicianForActor(actor);
    validateAvailabilityExceptionInput(input);
    return this.deps.repo.createException(tech.technicianId, input);
  }

  async deleteMyException(actor: ActorContext, exceptionId: string): Promise<void> {
    const tech = await this.requireTechnicianForActor(actor);
    const deleted = await this.deps.repo.deleteOwnedException(tech.technicianId, exceptionId);
    if (!deleted) {
      throw new NotFoundError('Availability exception not found');
    }
  }

  async getPublicAvailability(params: {
    codeOrId: string;
    fromDate?: string;
    toDate?: string;
    slotMinutes?: number;
  }): Promise<TechnicianAvailabilityDto> {
    const tech = await this.deps.techniciansFacade.getApprovedTechnicianByCodeOrId(params.codeOrId);
    if (!tech) {
      throw new NotFoundError('Verified technician profile not found');
    }

    const fromDateIst = params.fromDate ?? getIstDateString(new Date());
    const toDateIst = params.toDate ?? addDaysToIstDate(fromDateIst, 3);

    const [weeklySchedules, exceptions] = await Promise.all([
      this.deps.repo.getWeeklySchedule(tech.technicianId),
      this.deps.repo.listExceptions(tech.technicianId),
    ]);

    const slotDurationMinutes = params.slotMinutes ?? weeklySchedules[0]?.slotDurationMinutes ?? 60;

    const slots = computeAvailableSlots({
      weeklySchedules,
      exceptions,
      busyIntervals: [],
      fromDateIst,
      toDateIst,
      slotMinutesOverride: params.slotMinutes,
    });

    return {
      technicianCode: tech.code,
      serviceTimezone: IST_TIMEZONE,
      fromDate: fromDateIst,
      toDate: toDateIst,
      slotDurationMinutes,
      slots,
    };
  }
}
