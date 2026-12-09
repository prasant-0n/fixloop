import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import {
  AcceptInvitationRequestSchema,
  CreateOrganizationInvitationRequestSchema,
  CreateOrganizationRequestSchema,
  UpdateOrganizationRequestSchema,
  UpdateProviderServiceAreasRequestSchema,
} from '@fixloop/contracts';
import { validateBody, validateParams } from '../../shared/http/validate.js';
import { createSingleFileUploadMiddleware } from '../../shared/storage/file-storage.routes.js';
import type { OrganizationsController } from './organizations.controller.js';

const orgIdParamSchema = z.object({
  orgId: z.string().uuid(),
});

const invitationParamsSchema = z.object({
  orgId: z.string().uuid(),
  invitationId: z.string().uuid(),
});

const tokenParamSchema = z.object({
  token: z.string().min(16).max(256),
});

export function createOrganizationsRouter(params: {
  controller: OrganizationsController;
  authenticate: RequestHandler;
  maxDocUploadBytes: number;
}): Router {
  const { controller, authenticate, maxDocUploadBytes } = params;
  const router = Router();
  const uploadMiddleware = createSingleFileUploadMiddleware(maxDocUploadBytes);

  // Public read-only invitation metadata preview
  router.get(
    '/invitations/preview/:token',
    validateParams(tokenParamSchema),
    controller.previewInvitation,
  );

  router.post(
    '/invitations/accept',
    authenticate,
    validateBody(AcceptInvitationRequestSchema),
    controller.acceptInvitation,
  );

  router.get('/mine', authenticate, controller.listMine);
  router.post(
    '/',
    authenticate,
    validateBody(CreateOrganizationRequestSchema),
    controller.createOrganization,
  );

  router.get('/:orgId', authenticate, validateParams(orgIdParamSchema), controller.getOrganization);
  router.patch(
    '/:orgId',
    authenticate,
    validateParams(orgIdParamSchema),
    validateBody(UpdateOrganizationRequestSchema),
    controller.updateOrganization,
  );
  router.put(
    '/:orgId/service-areas',
    authenticate,
    validateParams(orgIdParamSchema),
    validateBody(UpdateProviderServiceAreasRequestSchema),
    controller.replaceServiceAreas,
  );
  router.get('/:orgId/staff', authenticate, validateParams(orgIdParamSchema), controller.getStaff);
  router.post(
    '/:orgId/invitations',
    authenticate,
    validateParams(orgIdParamSchema),
    validateBody(CreateOrganizationInvitationRequestSchema),
    controller.createInvitation,
  );
  router.delete(
    '/:orgId/invitations/:invitationId',
    authenticate,
    validateParams(invitationParamsSchema),
    controller.revokeInvitation,
  );
  router.post(
    '/:orgId/documents',
    authenticate,
    validateParams(orgIdParamSchema),
    uploadMiddleware,
    controller.uploadDocument,
  );

  return router;
}
