import type { NextFunction, Request, Response } from 'express';
import { BookingEvidenceStageSchema } from '@fixloop/contracts';
import { getActorContext } from '../../shared/auth/auth.middleware.js';
import { sendSuccess } from '../../shared/http/response.js';
import type { BookingsService } from './bookings.service.js';

export class BookingsController {
  constructor(private readonly service: BookingsService) {}

  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const requestId = String(res.locals.requestId ?? 'unknown');
      const dto = await this.service.createBooking(getActorContext(res), req.body, requestId);
      sendSuccess(res, 201, 'Booking created', dto);
    } catch (err) {
      next(err);
    }
  };

  listMine = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const bookings = await this.service.listMyBookings(getActorContext(res));
      sendSuccess(res, 200, 'Bookings fetched', { bookings });
    } catch (err) {
      next(err);
    }
  };

  getById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const dto = await this.service.getBookingById(
        getActorContext(res),
        req.params['bookingId'] as string,
      );
      sendSuccess(res, 200, 'Booking fetched', dto);
    } catch (err) {
      next(err);
    }
  };

  accept = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const requestId = String(res.locals.requestId ?? 'unknown');
      const dto = await this.service.acceptBooking(
        getActorContext(res),
        req.params['bookingId'] as string,
        requestId,
      );
      sendSuccess(res, 200, 'Booking confirmed', dto);
    } catch (err) {
      next(err);
    }
  };

  assignTechnician = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const requestId = String(res.locals.requestId ?? 'unknown');
      const dto = await this.service.assignTechnician(
        getActorContext(res),
        req.params['bookingId'] as string,
        req.body,
        requestId,
      );
      sendSuccess(res, 200, 'Technician assigned and booking confirmed', dto);
    } catch (err) {
      next(err);
    }
  };

  createReschedule = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const requestId = String(res.locals.requestId ?? 'unknown');
      const dto = await this.service.createRescheduleRequest(
        getActorContext(res),
        req.params['bookingId'] as string,
        req.body,
        requestId,
      );
      sendSuccess(res, 201, 'Reschedule request created', dto);
    } catch (err) {
      next(err);
    }
  };

  respondReschedule = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const requestId = String(res.locals.requestId ?? 'unknown');
      const dto = await this.service.respondRescheduleRequest(
        getActorContext(res),
        req.params['rescheduleId'] as string,
        req.body,
        requestId,
      );
      sendSuccess(res, 200, 'Reschedule response recorded', dto);
    } catch (err) {
      next(err);
    }
  };

  cancel = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const requestId = String(res.locals.requestId ?? 'unknown');
      const dto = await this.service.cancelBooking(
        getActorContext(res),
        req.params['bookingId'] as string,
        req.body,
        requestId,
      );
      sendSuccess(res, 200, 'Booking cancelled', dto);
    } catch (err) {
      next(err);
    }
  };

  start = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const requestId = String(res.locals.requestId ?? 'unknown');
      const dto = await this.service.startJob(
        getActorContext(res),
        req.params['bookingId'] as string,
        req.body,
        requestId,
      );
      sendSuccess(res, 200, 'Job started', dto);
    } catch (err) {
      next(err);
    }
  };

  uploadEvidence = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const stage = BookingEvidenceStageSchema.parse(req.body?.stage ?? 'BEFORE');
      const caption =
        typeof req.body?.caption === 'string' && req.body.caption.trim().length > 0
          ? req.body.caption.trim()
          : undefined;
      const dto = await this.service.uploadEvidence(
        getActorContext(res),
        req.params['bookingId'] as string,
        stage,
        caption,
        req.file,
      );
      sendSuccess(res, 201, 'Service evidence uploaded', dto);
    } catch (err) {
      next(err);
    }
  };

  submitCompletion = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const requestId = String(res.locals.requestId ?? 'unknown');
      const dto = await this.service.submitCompletion(
        getActorContext(res),
        req.params['bookingId'] as string,
        req.body,
        requestId,
      );
      sendSuccess(res, 200, 'Completion submitted', dto);
    } catch (err) {
      next(err);
    }
  };

  confirmCompletion = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const requestId = String(res.locals.requestId ?? 'unknown');
      const dto = await this.service.confirmCompletion(
        getActorContext(res),
        req.params['bookingId'] as string,
        requestId,
      );
      sendSuccess(res, 200, 'Booking completed and warranty snapshot issued', dto);
    } catch (err) {
      next(err);
    }
  };

  reportNoShow = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const requestId = String(res.locals.requestId ?? 'unknown');
      const dto = await this.service.reportNoShow(
        getActorContext(res),
        req.params['bookingId'] as string,
        req.body,
        requestId,
      );
      sendSuccess(res, 200, 'No-show recorded', dto);
    } catch (err) {
      next(err);
    }
  };

  failService = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const requestId = String(res.locals.requestId ?? 'unknown');
      const dto = await this.service.failService(
        getActorContext(res),
        req.params['bookingId'] as string,
        req.body,
        requestId,
      );
      sendSuccess(res, 200, 'Booking closed as FAILED_SERVICE', dto);
    } catch (err) {
      next(err);
    }
  };

  getWarranty = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const dto = await this.service.getWarranty(
        getActorContext(res),
        req.params['bookingId'] as string,
      );
      sendSuccess(res, 200, 'Warranty snapshot fetched', dto);
    } catch (err) {
      next(err);
    }
  };
}
