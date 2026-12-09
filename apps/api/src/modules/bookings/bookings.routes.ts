import express, { type RequestHandler, type Router } from 'express';
import { z } from 'zod';
import {
  AssignTechnicianBookingRequestSchema,
  CancelBookingRequestSchema,
  CreateBookingRequestSchema,
  CreateRescheduleRequestSchema,
  FailServiceRequestSchema,
  ReportNoShowRequestSchema,
  RespondRescheduleRequestSchema,
  StartBookingJobRequestSchema,
  SubmitCompletionRequestSchema,
} from '@fixloop/contracts';
import { requirePermission } from '../../shared/auth/auth.middleware.js';
import type { Database } from '../../shared/db/client.js';
import { createIdempotencyMiddleware } from '../../shared/http/idempotency.js';
import { validateBody, validateParams } from '../../shared/http/validate.js';
import { createSingleFileUploadMiddleware } from '../../shared/storage/file-storage.routes.js';
import type { BookingsController } from './bookings.controller.js';

const BookingIdParamsSchema = z.object({ bookingId: z.string().uuid() });
const RescheduleIdParamsSchema = z.object({ rescheduleId: z.string().uuid() });

export function createBookingsRouters(deps: {
  controller: BookingsController;
  authenticate: RequestHandler;
  db: Database;
  maxImageUploadBytes: number;
}): {
  bookingsRouter: Router;
  rescheduleRequestsRouter: Router;
} {
  const { controller, authenticate, db, maxImageUploadBytes } = deps;
  const requireIdempotency = createIdempotencyMiddleware(db, { required: true });
  const uploadEvidenceMiddleware = createSingleFileUploadMiddleware(maxImageUploadBytes);

  const bookingsRouter = express.Router();

  bookingsRouter.post(
    '/',
    authenticate,
    requireIdempotency,
    validateBody(CreateBookingRequestSchema),
    controller.create,
  );

  bookingsRouter.get('/', authenticate, controller.listMine);

  bookingsRouter.get(
    '/:bookingId',
    authenticate,
    validateParams(BookingIdParamsSchema),
    controller.getById,
  );

  bookingsRouter.post(
    '/:bookingId/accept',
    authenticate,
    requirePermission('booking:accept'),
    validateParams(BookingIdParamsSchema),
    requireIdempotency,
    controller.accept,
  );

  bookingsRouter.post(
    '/:bookingId/assign-technician',
    authenticate,
    requirePermission('booking:accept'),
    validateParams(BookingIdParamsSchema),
    validateBody(AssignTechnicianBookingRequestSchema),
    controller.assignTechnician,
  );

  bookingsRouter.post(
    '/:bookingId/reschedule-requests',
    authenticate,
    validateParams(BookingIdParamsSchema),
    validateBody(CreateRescheduleRequestSchema),
    controller.createReschedule,
  );

  bookingsRouter.post(
    '/:bookingId/cancel',
    authenticate,
    requirePermission('booking:cancel'),
    validateParams(BookingIdParamsSchema),
    validateBody(CancelBookingRequestSchema),
    controller.cancel,
  );

  bookingsRouter.post(
    '/:bookingId/start',
    authenticate,
    requirePermission('booking:execute'),
    validateParams(BookingIdParamsSchema),
    validateBody(StartBookingJobRequestSchema),
    controller.start,
  );

  bookingsRouter.post(
    '/:bookingId/evidence',
    authenticate,
    validateParams(BookingIdParamsSchema),
    uploadEvidenceMiddleware,
    controller.uploadEvidence,
  );

  bookingsRouter.post(
    '/:bookingId/submit-completion',
    authenticate,
    requirePermission('booking:execute'),
    validateParams(BookingIdParamsSchema),
    validateBody(SubmitCompletionRequestSchema),
    controller.submitCompletion,
  );

  bookingsRouter.post(
    '/:bookingId/confirm-completion',
    authenticate,
    validateParams(BookingIdParamsSchema),
    controller.confirmCompletion,
  );

  bookingsRouter.post(
    '/:bookingId/no-show',
    authenticate,
    validateParams(BookingIdParamsSchema),
    validateBody(ReportNoShowRequestSchema),
    controller.reportNoShow,
  );

  bookingsRouter.post(
    '/:bookingId/fail-service',
    authenticate,
    requirePermission('booking:execute'),
    validateParams(BookingIdParamsSchema),
    validateBody(FailServiceRequestSchema),
    controller.failService,
  );

  bookingsRouter.get(
    '/:bookingId/warranty',
    authenticate,
    validateParams(BookingIdParamsSchema),
    controller.getWarranty,
  );

  const rescheduleRequestsRouter = express.Router();

  rescheduleRequestsRouter.post(
    '/:rescheduleId/respond',
    authenticate,
    validateParams(RescheduleIdParamsSchema),
    validateBody(RespondRescheduleRequestSchema),
    controller.respondReschedule,
  );

  return { bookingsRouter, rescheduleRequestsRouter };
}
