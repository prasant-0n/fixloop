import express, { type RequestHandler, type Router } from 'express';
import { z } from 'zod';
import {
  AddDisputeMessageRequestSchema,
  AddSupportMessageRequestSchema,
  CreateDisputeRequestSchema,
  CreateReportRequestSchema,
  CreateReviewRequestSchema,
  CreateSupportTicketRequestSchema,
  CreateUserBlockRequestSchema,
  DecideReportRequestSchema,
  ModerateReviewRequestSchema,
  RespondReviewRequestSchema,
  TransitionDisputeRequestSchema,
  UpdateReviewRequestSchema,
  UpdateSupportTicketRequestSchema,
} from '@fixloop/contracts';
import { requirePermission } from '../../shared/auth/auth.middleware.js';
import type { Database } from '../../shared/db/client.js';
import { createIdempotencyMiddleware } from '../../shared/http/idempotency.js';
import { validateBody, validateParams } from '../../shared/http/validate.js';
import { createSingleFileUploadMiddleware } from '../../shared/storage/file-storage.routes.js';
import type { TrustController } from './trust.controller.js';

const BookingIdParamsSchema = z.object({ bookingId: z.string().uuid() });
const ReviewIdParamsSchema = z.object({ reviewId: z.string().uuid() });
const DisputeIdParamsSchema = z.object({ disputeId: z.string().uuid() });
const TicketIdParamsSchema = z.object({ ticketId: z.string().uuid() });
const UserIdParamsSchema = z.object({ userId: z.string().uuid() });
const ReportIdParamsSchema = z.object({ reportId: z.string().uuid() });

export function createTrustRouters(deps: {
  controller: TrustController;
  authenticate: RequestHandler;
  db: Database;
  maxDocUploadBytes: number;
}): {
  trustApiRouter: Router;
  publicReviewsRouter: Router;
} {
  const { controller, authenticate, db, maxDocUploadBytes } = deps;
  const requireIdempotency = createIdempotencyMiddleware(db, { required: true });
  const uploadEvidenceMiddleware = createSingleFileUploadMiddleware(maxDocUploadBytes);

  const trustApiRouter = express.Router();

  // Booking-nested Review & Dispute endpoints
  trustApiRouter.post(
    '/bookings/:bookingId/reviews',
    authenticate,
    requireIdempotency,
    validateParams(BookingIdParamsSchema),
    validateBody(CreateReviewRequestSchema),
    controller.createReview,
  );
  trustApiRouter.get(
    '/bookings/:bookingId/review',
    authenticate,
    validateParams(BookingIdParamsSchema),
    controller.getBookingReview,
  );
  trustApiRouter.post(
    '/bookings/:bookingId/disputes',
    authenticate,
    requireIdempotency,
    validateParams(BookingIdParamsSchema),
    validateBody(CreateDisputeRequestSchema),
    controller.openDispute,
  );

  // Reviews
  trustApiRouter.patch(
    '/reviews/:reviewId',
    authenticate,
    validateParams(ReviewIdParamsSchema),
    validateBody(UpdateReviewRequestSchema),
    controller.updateReview,
  );
  trustApiRouter.post(
    '/reviews/:reviewId/response',
    authenticate,
    validateParams(ReviewIdParamsSchema),
    validateBody(RespondReviewRequestSchema),
    controller.respondToReview,
  );
  trustApiRouter.post(
    '/reviews/:reviewId/reports',
    authenticate,
    validateParams(ReviewIdParamsSchema),
    validateBody(CreateReportRequestSchema),
    controller.reportReview,
  );
  trustApiRouter.get('/technicians/:technicianId/reviews', controller.getPublicTechnicianReviews);

  // Disputes
  trustApiRouter.get('/disputes', authenticate, controller.listDisputes);
  trustApiRouter.get(
    '/disputes/:disputeId',
    authenticate,
    validateParams(DisputeIdParamsSchema),
    controller.getDispute,
  );
  trustApiRouter.post(
    '/disputes/:disputeId/evidence',
    authenticate,
    validateParams(DisputeIdParamsSchema),
    uploadEvidenceMiddleware,
    controller.addDisputeEvidence,
  );
  trustApiRouter.post(
    '/disputes/:disputeId/messages',
    authenticate,
    validateParams(DisputeIdParamsSchema),
    validateBody(AddDisputeMessageRequestSchema),
    controller.addDisputeMessage,
  );

  // Support Tickets
  trustApiRouter.post(
    '/support/tickets',
    authenticate,
    validateBody(CreateSupportTicketRequestSchema),
    controller.createSupportTicket,
  );
  trustApiRouter.get('/support/tickets', authenticate, controller.listSupportTickets);
  trustApiRouter.get(
    '/support/tickets/:ticketId',
    authenticate,
    validateParams(TicketIdParamsSchema),
    controller.getSupportTicket,
  );
  trustApiRouter.post(
    '/support/tickets/:ticketId/messages',
    authenticate,
    validateParams(TicketIdParamsSchema),
    validateBody(AddSupportMessageRequestSchema),
    controller.addSupportMessage,
  );

  // User reports & blocks
  trustApiRouter.post(
    '/users/:userId/report',
    authenticate,
    validateParams(UserIdParamsSchema),
    validateBody(CreateReportRequestSchema),
    controller.reportUser,
  );
  trustApiRouter.post(
    '/users/:userId/block',
    authenticate,
    validateParams(UserIdParamsSchema),
    validateBody(CreateUserBlockRequestSchema),
    controller.blockUser,
  );
  trustApiRouter.delete(
    '/users/:userId/block',
    authenticate,
    validateParams(UserIdParamsSchema),
    controller.unblockUser,
  );
  trustApiRouter.get('/users/me/blocks', authenticate, controller.listMyBlocks);

  // Admin / Support / Moderator queue routes
  trustApiRouter.get(
    '/admin/disputes',
    authenticate,
    requirePermission('dispute:resolve'),
    controller.listAdminDisputes,
  );
  trustApiRouter.post(
    '/admin/disputes/:disputeId/transition',
    authenticate,
    requirePermission('dispute:resolve'),
    validateParams(DisputeIdParamsSchema),
    validateBody(TransitionDisputeRequestSchema),
    controller.transitionDispute,
  );
  trustApiRouter.post(
    '/admin/reviews/:reviewId/moderate',
    authenticate,
    requirePermission('dispute:resolve'),
    validateParams(ReviewIdParamsSchema),
    validateBody(ModerateReviewRequestSchema),
    controller.moderateReview,
  );
  trustApiRouter.get(
    '/admin/support/tickets',
    authenticate,
    requirePermission('dispute:resolve'),
    controller.listAdminSupportTickets,
  );
  trustApiRouter.patch(
    '/admin/support/tickets/:ticketId',
    authenticate,
    requirePermission('dispute:resolve'),
    validateParams(TicketIdParamsSchema),
    validateBody(UpdateSupportTicketRequestSchema),
    controller.updateSupportTicket,
  );
  trustApiRouter.get(
    '/admin/reports',
    authenticate,
    requirePermission('dispute:resolve'),
    controller.listAdminReports,
  );
  trustApiRouter.post(
    '/admin/reports/:reportId/decision',
    authenticate,
    requirePermission('dispute:resolve'),
    validateParams(ReportIdParamsSchema),
    validateBody(DecideReportRequestSchema),
    controller.decideReport,
  );

  const publicReviewsRouter = express.Router();
  publicReviewsRouter.get(
    '/technicians/:technicianId/reviews',
    controller.getPublicTechnicianReviews,
  );

  return { trustApiRouter, publicReviewsRouter };
}
