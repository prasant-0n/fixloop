import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import {
  KycDecisionRequestSchema,
  ReplaceTechnicianServiceAreasRequestSchema,
  ReplaceTechnicianSkillsRequestSchema,
  UpdateTechnicianProfileRequestSchema,
} from '@fixloop/contracts';
import { requirePermission } from '../../shared/auth/auth.middleware.js';
import { validateBody, validateParams } from '../../shared/http/validate.js';
import { createSingleFileUploadMiddleware } from '../../shared/storage/file-storage.routes.js';
import type { TechniciansController } from './technicians.controller.js';

const technicianIdParamSchema = z.object({
  technicianId: z.string().uuid(),
});

const orgIdParamSchema = z.object({
  orgId: z.string().uuid(),
});

export function createTechniciansRouters(params: {
  controller: TechniciansController;
  authenticate: RequestHandler;
  maxDocUploadBytes: number;
}): {
  techniciansRouter: Router;
  adminVerificationRouter: Router;
} {
  const { controller, authenticate, maxDocUploadBytes } = params;
  const uploadMiddleware = createSingleFileUploadMiddleware(maxDocUploadBytes);

  const techniciansRouter = Router();
  techniciansRouter.use(authenticate);

  techniciansRouter.get('/me', controller.getMyProfile);
  techniciansRouter.patch(
    '/me',
    validateBody(UpdateTechnicianProfileRequestSchema),
    controller.updateMyProfile,
  );
  techniciansRouter.put(
    '/me/skills',
    validateBody(ReplaceTechnicianSkillsRequestSchema),
    controller.replaceMySkills,
  );
  techniciansRouter.put(
    '/me/service-areas',
    validateBody(ReplaceTechnicianServiceAreasRequestSchema),
    controller.replaceMyServiceAreas,
  );
  techniciansRouter.post('/me/documents', uploadMiddleware, controller.uploadMyDocument);
  techniciansRouter.get(
    '/:technicianId/private',
    validateParams(technicianIdParamSchema),
    controller.getPrivateDossier,
  );

  const adminVerificationRouter = Router();
  adminVerificationRouter.use(authenticate, requirePermission('technician:verify'));

  adminVerificationRouter.get('/queue', controller.listVerificationQueue);
  adminVerificationRouter.post(
    '/technicians/:technicianId/decision',
    validateParams(technicianIdParamSchema),
    validateBody(KycDecisionRequestSchema),
    controller.decideTechnicianKyc,
  );
  adminVerificationRouter.post(
    '/organizations/:orgId/decision',
    validateParams(orgIdParamSchema),
    validateBody(KycDecisionRequestSchema),
    controller.decideOrganizationKyc,
  );

  return { techniciansRouter, adminVerificationRouter };
}
