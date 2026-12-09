import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import {
  CreateAvailabilityExceptionRequestSchema,
  ReplaceWorkingScheduleRequestSchema,
} from '@fixloop/contracts';
import { validateBody, validateParams } from '../../shared/http/validate.js';
import type { SchedulingController } from './scheduling.controller.js';

const exceptionIdParamSchema = z.object({
  exceptionId: z.string().uuid(),
});

export function createSchedulingRouter(params: {
  controller: SchedulingController;
  authenticate: RequestHandler;
}): Router {
  const { controller, authenticate } = params;
  const router = Router();

  router.get('/me/schedule', authenticate, controller.getMySchedule);
  router.put(
    '/me/working-schedule',
    authenticate,
    validateBody(ReplaceWorkingScheduleRequestSchema),
    controller.replaceMyWorkingSchedule,
  );
  router.post(
    '/me/availability-exceptions',
    authenticate,
    validateBody(CreateAvailabilityExceptionRequestSchema),
    controller.createMyException,
  );
  router.delete(
    '/me/availability-exceptions/:exceptionId',
    authenticate,
    validateParams(exceptionIdParamSchema),
    controller.deleteMyException,
  );
  router.get('/:technicianId/availability', controller.getTechnicianAvailability);

  return router;
}
