import express, { type RequestHandler, type Router } from 'express';
import { z } from 'zod';
import {
  DecideFraudFlagRequestSchema,
  RetryFailedJobRequestSchema,
  UpdateSystemPolicyRequestSchema,
} from '@fixloop/contracts';
import { requirePermission } from '../../shared/auth/auth.middleware.js';
import { validateBody, validateParams } from '../../shared/http/validate.js';
import type { AdminController } from './admin.controller.js';

const EventIdParamsSchema = z.object({ eventId: z.string().uuid() });
const PolicyKeyParamsSchema = z.object({ policyKey: z.string().min(2).max(80) });
const FlagIdParamsSchema = z.object({ flagId: z.string().uuid() });

export function createAdminOpsRouter(deps: {
  controller: AdminController;
  authenticate: RequestHandler;
}): Router {
  const { controller, authenticate } = deps;
  const router = express.Router();

  router.use(authenticate);

  router.get('/dashboard', requirePermission('admin:dashboard:read'), controller.getDashboard);
  router.get('/ops/queues', requirePermission('admin:dashboard:read'), controller.listOpsQueues);
  router.post(
    '/queues/failed-jobs/:eventId/retry',
    validateParams(EventIdParamsSchema),
    validateBody(RetryFailedJobRequestSchema),
    controller.retryFailedJob,
  );
  router.get('/policies', requirePermission('admin:dashboard:read'), controller.listPolicies);
  router.patch(
    '/policies/:policyKey',
    validateParams(PolicyKeyParamsSchema),
    validateBody(UpdateSystemPolicyRequestSchema),
    controller.updatePolicy,
  );
  router.get('/audit-logs', requirePermission('audit_log:read'), controller.listAuditLogs);
  router.get('/fraud-flags', requirePermission('admin:dashboard:read'), controller.listFraudFlags);
  router.post(
    '/fraud-flags/:flagId/decision',
    requirePermission('dispute:resolve'),
    validateParams(FlagIdParamsSchema),
    validateBody(DecideFraudFlagRequestSchema),
    controller.decideFraudFlag,
  );

  return router;
}
