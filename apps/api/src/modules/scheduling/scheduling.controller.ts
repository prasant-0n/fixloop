import type { Request, Response } from 'express';
import type {
  CreateAvailabilityExceptionRequest,
  ReplaceWorkingScheduleRequest,
} from '@fixloop/contracts';
import { getActorContext } from '../../shared/auth/auth.middleware.js';
import { sendSuccess } from '../../shared/http/response.js';
import type { SchedulingService } from './scheduling.service.js';

export class SchedulingController {
  constructor(private readonly service: SchedulingService) {}

  getMySchedule = async (_req: Request, res: Response): Promise<void> => {
    const actor = getActorContext(res);
    const state = await this.service.getMySchedule(actor);
    sendSuccess(res, 200, 'Technician schedule retrieved.', state);
  };

  replaceMyWorkingSchedule = async (req: Request, res: Response): Promise<void> => {
    const actor = getActorContext(res);
    const state = await this.service.replaceMyWorkingSchedule(
      actor,
      req.body as ReplaceWorkingScheduleRequest,
    );
    sendSuccess(res, 200, 'Technician working schedule updated.', state);
  };

  createMyException = async (req: Request, res: Response): Promise<void> => {
    const actor = getActorContext(res);
    const created = await this.service.createMyException(
      actor,
      req.body as CreateAvailabilityExceptionRequest,
    );
    sendSuccess(res, 201, 'Availability exception added.', created);
  };

  deleteMyException = async (req: Request, res: Response): Promise<void> => {
    const actor = getActorContext(res);
    const exceptionId = req.params.exceptionId as string;
    await this.service.deleteMyException(actor, exceptionId);
    sendSuccess(res, 200, 'Availability exception removed.', { acknowledged: true });
  };

  getTechnicianAvailability = async (req: Request, res: Response): Promise<void> => {
    const codeOrId = req.params.technicianId as string;
    const fromDate = typeof req.query.from === 'string' ? req.query.from : undefined;
    const toDate = typeof req.query.to === 'string' ? req.query.to : undefined;
    const slotMinutesRaw =
      typeof req.query.slotMinutes === 'string' ? Number(req.query.slotMinutes) : undefined;
    const slotMinutes =
      slotMinutesRaw &&
      Number.isInteger(slotMinutesRaw) &&
      slotMinutesRaw >= 15 &&
      slotMinutesRaw <= 240
        ? slotMinutesRaw
        : undefined;

    const availability = await this.service.getPublicAvailability({
      codeOrId,
      fromDate,
      toDate,
      slotMinutes,
    });
    sendSuccess(res, 200, 'Available IST slots computed.', availability);
  };
}
