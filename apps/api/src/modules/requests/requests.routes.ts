import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import {
  CancelRepairRequestSchema,
  CreateRepairRequestSchema,
  DeclineOpportunityRequestSchema,
  UpdateRepairRequestSchema,
} from '@fixloop/contracts';
import { validateBody, validateParams } from '../../shared/http/validate.js';
import { createSingleFileUploadMiddleware } from '../../shared/storage/file-storage.routes.js';
import type { RequestsController } from './requests.controller.js';

const requestIdParamSchema = z.object({
  requestId: z.string().uuid(),
});

const candidateIdParamSchema = z.object({
  candidateId: z.string().uuid(),
});

export function createRequestsRouters(params: {
  controller: RequestsController;
  authenticate: RequestHandler;
  maxImageUploadBytes: number;
}): {
  repairRequestsRouter: Router;
  technicianOpportunitiesRouter: Router;
} {
  const { controller, authenticate, maxImageUploadBytes } = params;
  const uploadPhotoMiddleware = createSingleFileUploadMiddleware(maxImageUploadBytes);

  const repairRequestsRouter = Router();
  repairRequestsRouter.use(authenticate);

  repairRequestsRouter.post('/', validateBody(CreateRepairRequestSchema), controller.createRequest);
  repairRequestsRouter.get('/', controller.listMyRequests);
  repairRequestsRouter.get(
    '/:requestId',
    validateParams(requestIdParamSchema),
    controller.getRequestById,
  );
  repairRequestsRouter.patch(
    '/:requestId',
    validateParams(requestIdParamSchema),
    validateBody(UpdateRepairRequestSchema),
    controller.updateDraft,
  );
  repairRequestsRouter.post(
    '/:requestId/photos',
    validateParams(requestIdParamSchema),
    uploadPhotoMiddleware,
    controller.uploadPhoto,
  );
  repairRequestsRouter.post(
    '/:requestId/submit',
    validateParams(requestIdParamSchema),
    controller.submitRequest,
  );
  repairRequestsRouter.post(
    '/:requestId/cancel',
    validateParams(requestIdParamSchema),
    validateBody(CancelRepairRequestSchema),
    controller.cancelRequest,
  );

  const technicianOpportunitiesRouter = Router();
  technicianOpportunitiesRouter.get(
    '/me/opportunities',
    authenticate,
    controller.listMyOpportunities,
  );
  technicianOpportunitiesRouter.post(
    '/me/opportunities/:candidateId/decline',
    authenticate,
    validateParams(candidateIdParamSchema),
    validateBody(DeclineOpportunityRequestSchema),
    controller.declineOpportunity,
  );

  return { repairRequestsRouter, technicianOpportunitiesRouter };
}
