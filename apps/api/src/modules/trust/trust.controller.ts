import type { NextFunction, Request, Response } from 'express';
import { getActorContext } from '../../shared/auth/auth.middleware.js';
import { sendSuccess } from '../../shared/http/response.js';
import type { TrustService } from './trust.service.js';

export class TrustController {
  constructor(private readonly service: TrustService) {}

  // ── Reviews ──

  createReview = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const requestId = String(res.locals.requestId ?? 'unknown');
      const dto = await this.service.createReview(
        getActorContext(res),
        req.params['bookingId'] as string,
        req.body,
        requestId,
      );
      sendSuccess(res, 201, 'Review submitted', dto);
    } catch (err) {
      next(err);
    }
  };

  getBookingReview = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const dto = await this.service.getBookingReview(
        getActorContext(res),
        req.params['bookingId'] as string,
      );
      sendSuccess(res, 200, 'Booking review fetched', dto);
    } catch (err) {
      next(err);
    }
  };

  updateReview = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const dto = await this.service.updateReview(
        getActorContext(res),
        req.params['reviewId'] as string,
        req.body,
      );
      sendSuccess(res, 200, 'Review updated', dto);
    } catch (err) {
      next(err);
    }
  };

  respondToReview = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const dto = await this.service.respondToReview(
        getActorContext(res),
        req.params['reviewId'] as string,
        req.body,
      );
      sendSuccess(res, 200, 'Review response recorded', dto);
    } catch (err) {
      next(err);
    }
  };

  getPublicTechnicianReviews = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const summary = await this.service.getPublicTechnicianReviews(
        req.params['technicianId'] as string,
      );
      sendSuccess(res, 200, 'Public technician reviews fetched', summary);
    } catch (err) {
      next(err);
    }
  };

  moderateReview = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const requestId = String(res.locals.requestId ?? 'unknown');
      const dto = await this.service.moderateReview(
        getActorContext(res),
        req.params['reviewId'] as string,
        req.body,
        requestId,
      );
      sendSuccess(res, 200, 'Review moderation updated', dto);
    } catch (err) {
      next(err);
    }
  };

  // ── Disputes ──

  openDispute = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const requestId = String(res.locals.requestId ?? 'unknown');
      const dto = await this.service.openDispute(
        getActorContext(res),
        req.params['bookingId'] as string,
        req.body,
        requestId,
      );
      sendSuccess(res, 201, 'Dispute opened', dto);
    } catch (err) {
      next(err);
    }
  };

  listDisputes = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const bookingId =
        typeof req.query['bookingId'] === 'string' ? req.query['bookingId'] : undefined;
      const disputes = await this.service.listDisputes(getActorContext(res), bookingId);
      sendSuccess(res, 200, 'Disputes fetched', { disputes });
    } catch (err) {
      next(err);
    }
  };

  getDispute = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const dto = await this.service.getDisputeById(
        getActorContext(res),
        req.params['disputeId'] as string,
      );
      sendSuccess(res, 200, 'Dispute fetched', dto);
    } catch (err) {
      next(err);
    }
  };

  addDisputeEvidence = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const dto = await this.service.addDisputeEvidence(
        getActorContext(res),
        req.params['disputeId'] as string,
        {
          evidenceType: typeof body['evidenceType'] === 'string' ? body['evidenceType'] : undefined,
          caption: typeof body['caption'] === 'string' ? body['caption'] : undefined,
          file: req.file,
        },
      );
      sendSuccess(res, 201, 'Dispute evidence added', dto);
    } catch (err) {
      next(err);
    }
  };

  addDisputeMessage = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const dto = await this.service.addDisputeMessage(
        getActorContext(res),
        req.params['disputeId'] as string,
        req.body,
      );
      sendSuccess(res, 200, 'Dispute message added', dto);
    } catch (err) {
      next(err);
    }
  };

  listAdminDisputes = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const disputes = await this.service.listDisputes(getActorContext(res));
      sendSuccess(res, 200, 'Admin disputes queue fetched', { disputes });
    } catch (err) {
      next(err);
    }
  };

  transitionDispute = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const requestId = String(res.locals.requestId ?? 'unknown');
      const dto = await this.service.transitionDispute(
        getActorContext(res),
        req.params['disputeId'] as string,
        req.body,
        requestId,
      );
      sendSuccess(res, 200, 'Dispute status updated', dto);
    } catch (err) {
      next(err);
    }
  };

  // ── Support Tickets ──

  createSupportTicket = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const requestId = String(res.locals.requestId ?? 'unknown');
      const dto = await this.service.createSupportTicket(getActorContext(res), req.body, requestId);
      sendSuccess(res, 201, 'Support ticket created', dto);
    } catch (err) {
      next(err);
    }
  };

  listSupportTickets = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const tickets = await this.service.listSupportTickets(getActorContext(res), false);
      sendSuccess(res, 200, 'Support tickets fetched', { tickets });
    } catch (err) {
      next(err);
    }
  };

  listAdminSupportTickets = async (
    _req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const tickets = await this.service.listSupportTickets(getActorContext(res), true);
      sendSuccess(res, 200, 'Admin support tickets queue fetched', { tickets });
    } catch (err) {
      next(err);
    }
  };

  getSupportTicket = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const dto = await this.service.getSupportTicketById(
        getActorContext(res),
        req.params['ticketId'] as string,
      );
      sendSuccess(res, 200, 'Support ticket fetched', dto);
    } catch (err) {
      next(err);
    }
  };

  addSupportMessage = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const requestId = String(res.locals.requestId ?? 'unknown');
      const dto = await this.service.addSupportMessage(
        getActorContext(res),
        req.params['ticketId'] as string,
        req.body,
        requestId,
      );
      sendSuccess(res, 200, 'Support message recorded', dto);
    } catch (err) {
      next(err);
    }
  };

  updateSupportTicket = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const requestId = String(res.locals.requestId ?? 'unknown');
      const dto = await this.service.updateSupportTicket(
        getActorContext(res),
        req.params['ticketId'] as string,
        req.body,
        requestId,
      );
      sendSuccess(res, 200, 'Support ticket updated', dto);
    } catch (err) {
      next(err);
    }
  };

  // ── Reports & Blocks ──

  reportReview = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const dto = await this.service.reportReview(
        getActorContext(res),
        req.params['reviewId'] as string,
        req.body,
      );
      sendSuccess(res, 201, 'Review reported', dto);
    } catch (err) {
      next(err);
    }
  };

  reportUser = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const dto = await this.service.reportUser(
        getActorContext(res),
        req.params['userId'] as string,
        req.body,
      );
      sendSuccess(res, 201, 'User reported', dto);
    } catch (err) {
      next(err);
    }
  };

  listAdminReports = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const reports = await this.service.listReports(getActorContext(res));
      sendSuccess(res, 200, 'Trust reports queue fetched', { reports });
    } catch (err) {
      next(err);
    }
  };

  decideReport = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const requestId = String(res.locals.requestId ?? 'unknown');
      const dto = await this.service.decideReport(
        getActorContext(res),
        req.params['reportId'] as string,
        req.body,
        requestId,
      );
      sendSuccess(res, 200, 'Report decision saved', dto);
    } catch (err) {
      next(err);
    }
  };

  blockUser = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const dto = await this.service.blockUser(
        getActorContext(res),
        req.params['userId'] as string,
        req.body,
      );
      sendSuccess(res, 201, 'User blocked', dto);
    } catch (err) {
      next(err);
    }
  };

  unblockUser = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      await this.service.unblockUser(getActorContext(res), req.params['userId'] as string);
      sendSuccess(res, 200, 'User unblocked', { acknowledged: true });
    } catch (err) {
      next(err);
    }
  };

  listMyBlocks = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const blocks = await this.service.listMyBlocks(getActorContext(res));
      sendSuccess(res, 200, 'Active blocks fetched', { blocks });
    } catch (err) {
      next(err);
    }
  };
}
