import express, { type RequestHandler, type Router } from 'express';
import { z } from 'zod';
import {
  CreateChangeOrderRequestSchema,
  CreateQuotationRequestSchema,
  RejectQuotationRequestSchema,
  RequestRevisionRequestSchema,
  RespondChangeOrderRequestSchema,
  UpdateQuotationRequestSchema,
} from '@fixloop/contracts';
import { requirePermission } from '../../shared/auth/auth.middleware.js';
import type { Database } from '../../shared/db/client.js';
import { createIdempotencyMiddleware } from '../../shared/http/idempotency.js';
import { validateBody, validateParams } from '../../shared/http/validate.js';
import type { QuotationsController } from './quotations.controller.js';

const RequestIdParamsSchema = z.object({ requestId: z.string().uuid() });
const QuotationIdParamsSchema = z.object({ quotationId: z.string().uuid() });
const ChangeOrderIdParamsSchema = z.object({ changeOrderId: z.string().uuid() });

export function createQuotationsRouters(deps: {
  controller: QuotationsController;
  authenticate: RequestHandler;
  db: Database;
}): {
  requestQuotationsRouter: Router;
  technicianQuotationsRouter: Router;
  quotationsRouter: Router;
  changeOrdersRouter: Router;
} {
  const { controller, authenticate, db } = deps;
  const requireIdempotency = createIdempotencyMiddleware(db, { required: true });

  // Mounted at /api/v1/repair-requests
  const requestQuotationsRouter = express.Router();

  requestQuotationsRouter.post(
    '/:requestId/quotes',
    authenticate,
    requirePermission('quotation:create'),
    validateParams(RequestIdParamsSchema),
    validateBody(CreateQuotationRequestSchema),
    controller.create,
  );

  requestQuotationsRouter.get(
    '/:requestId/quotations',
    authenticate,
    validateParams(RequestIdParamsSchema),
    controller.listForRequest,
  );

  // Mounted at /api/v1/technicians
  const technicianQuotationsRouter = express.Router();

  technicianQuotationsRouter.get(
    '/me/quotations',
    authenticate,
    requirePermission('quotation:create'),
    controller.listMine,
  );

  // Mounted at /api/v1/quotations
  const quotationsRouter = express.Router();
  quotationsRouter.use(authenticate);

  quotationsRouter.get(
    '/:quotationId',
    validateParams(QuotationIdParamsSchema),
    controller.getById,
  );

  quotationsRouter.patch(
    '/:quotationId',
    requirePermission('quotation:create'),
    validateParams(QuotationIdParamsSchema),
    validateBody(UpdateQuotationRequestSchema),
    controller.updateDraft,
  );

  quotationsRouter.post(
    '/:quotationId/submit',
    requirePermission('quotation:create'),
    validateParams(QuotationIdParamsSchema),
    controller.submitDraft,
  );

  quotationsRouter.post(
    '/:quotationId/accept',
    requirePermission('quotation:respond'),
    validateParams(QuotationIdParamsSchema),
    requireIdempotency,
    controller.accept,
  );

  quotationsRouter.post(
    '/:quotationId/reject',
    requirePermission('quotation:respond'),
    validateParams(QuotationIdParamsSchema),
    validateBody(RejectQuotationRequestSchema),
    controller.reject,
  );

  quotationsRouter.post(
    '/:quotationId/request-revision',
    requirePermission('quotation:respond'),
    validateParams(QuotationIdParamsSchema),
    validateBody(RequestRevisionRequestSchema),
    controller.requestRevision,
  );

  quotationsRouter.post(
    '/:quotationId/change-orders',
    requirePermission('quotation:create'),
    validateParams(QuotationIdParamsSchema),
    validateBody(CreateChangeOrderRequestSchema),
    controller.proposeChangeOrder,
  );

  quotationsRouter.get(
    '/:quotationId/change-orders',
    validateParams(QuotationIdParamsSchema),
    controller.listChangeOrders,
  );

  // Mounted at /api/v1/change-orders
  const changeOrdersRouter = express.Router();
  changeOrdersRouter.use(authenticate);

  changeOrdersRouter.post(
    '/:changeOrderId/respond',
    requirePermission('quotation:respond'),
    validateParams(ChangeOrderIdParamsSchema),
    validateBody(RespondChangeOrderRequestSchema),
    controller.respondChangeOrder,
  );

  return {
    requestQuotationsRouter,
    technicianQuotationsRouter,
    quotationsRouter,
    changeOrdersRouter,
  };
}
