import type { NextFunction, Request, Response } from 'express';
import { getActorContext } from '../../shared/auth/auth.middleware.js';
import { sendSuccess } from '../../shared/http/response.js';
import type { QuotationsService } from './quotations.service.js';

export class QuotationsController {
  constructor(private readonly service: QuotationsService) {}

  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const requestId = String(res.locals.requestId ?? 'unknown');
      const dto = await this.service.createQuotation(
        getActorContext(res),
        req.params['requestId'] as string,
        req.body,
        requestId,
      );
      sendSuccess(res, 201, 'Quotation created', dto);
    } catch (err) {
      next(err);
    }
  };

  listForRequest = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const quotations = await this.service.listQuotationsForRequest(
        getActorContext(res),
        req.params['requestId'] as string,
      );
      sendSuccess(res, 200, 'Quotations fetched', { quotations });
    } catch (err) {
      next(err);
    }
  };

  listMine = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const quotations = await this.service.listMyTechnicianQuotations(getActorContext(res));
      sendSuccess(res, 200, 'Technician quotations fetched', { quotations });
    } catch (err) {
      next(err);
    }
  };

  getById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const dto = await this.service.getQuotationById(
        getActorContext(res),
        req.params['quotationId'] as string,
      );
      sendSuccess(res, 200, 'Quotation fetched', dto);
    } catch (err) {
      next(err);
    }
  };

  updateDraft = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const dto = await this.service.updateDraftQuotation(
        getActorContext(res),
        req.params['quotationId'] as string,
        req.body,
      );
      sendSuccess(res, 200, 'Draft quotation updated', dto);
    } catch (err) {
      next(err);
    }
  };

  submitDraft = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const requestId = String(res.locals.requestId ?? 'unknown');
      const dto = await this.service.submitDraftQuotation(
        getActorContext(res),
        req.params['quotationId'] as string,
        requestId,
      );
      sendSuccess(res, 200, 'Quotation submitted', dto);
    } catch (err) {
      next(err);
    }
  };

  accept = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const requestId = String(res.locals.requestId ?? 'unknown');
      const dto = await this.service.acceptQuotation(
        getActorContext(res),
        req.params['quotationId'] as string,
        requestId,
      );
      sendSuccess(res, 200, 'Quotation accepted', dto);
    } catch (err) {
      next(err);
    }
  };

  reject = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const requestId = String(res.locals.requestId ?? 'unknown');
      const dto = await this.service.rejectQuotation(
        getActorContext(res),
        req.params['quotationId'] as string,
        req.body,
        requestId,
      );
      sendSuccess(res, 200, 'Quotation rejected', dto);
    } catch (err) {
      next(err);
    }
  };

  requestRevision = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const requestId = String(res.locals.requestId ?? 'unknown');
      const dto = await this.service.requestRevision(
        getActorContext(res),
        req.params['quotationId'] as string,
        req.body,
        requestId,
      );
      sendSuccess(res, 200, 'Quotation revision requested', dto);
    } catch (err) {
      next(err);
    }
  };

  proposeChangeOrder = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const requestId = String(res.locals.requestId ?? 'unknown');
      const dto = await this.service.proposeChangeOrder(
        getActorContext(res),
        req.params['quotationId'] as string,
        req.body,
        requestId,
      );
      sendSuccess(res, 201, 'Change order proposed', dto);
    } catch (err) {
      next(err);
    }
  };

  listChangeOrders = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const data = await this.service.listChangeOrdersForQuotation(
        getActorContext(res),
        req.params['quotationId'] as string,
      );
      sendSuccess(res, 200, 'Change orders fetched', data);
    } catch (err) {
      next(err);
    }
  };

  respondChangeOrder = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const requestId = String(res.locals.requestId ?? 'unknown');
      const dto = await this.service.respondChangeOrder(
        getActorContext(res),
        req.params['changeOrderId'] as string,
        req.body,
        requestId,
      );
      sendSuccess(res, 200, 'Change order response recorded', dto);
    } catch (err) {
      next(err);
    }
  };
}
