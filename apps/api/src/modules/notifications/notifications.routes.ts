import express, { type RequestHandler, type Router } from 'express';
import { z } from 'zod';
import {
  RequestAccountDeletionSchema,
  UpdateNotificationPreferencesRequestSchema,
} from '@fixloop/contracts';
import { validateBody, validateParams } from '../../shared/http/validate.js';
import type { NotificationsController } from './notifications.controller.js';

const NotificationIdParams = z.object({ notificationId: z.string().uuid() });
const JobIdParams = z.object({ jobId: z.string().uuid() });

export function createNotificationsRouters(deps: {
  controller: NotificationsController;
  authenticate: RequestHandler;
}): {
  notificationsRouter: Router;
  usersMeRouter: Router;
} {
  const { controller, authenticate } = deps;

  const notificationsRouter = express.Router();
  notificationsRouter.get('/', authenticate, controller.list);
  notificationsRouter.post('/read-all', authenticate, controller.markAllRead);
  notificationsRouter.patch(
    '/:notificationId/read',
    authenticate,
    validateParams(NotificationIdParams),
    controller.markRead,
  );

  const usersMeRouter = express.Router();
  usersMeRouter.get('/me/notification-preferences', authenticate, controller.getPreferences);
  usersMeRouter.patch(
    '/me/notification-preferences',
    authenticate,
    validateBody(UpdateNotificationPreferencesRequestSchema),
    controller.updatePreferences,
  );
  usersMeRouter.post('/me/data-export-requests', authenticate, controller.requestExport);
  usersMeRouter.get('/me/data-export-requests', authenticate, controller.listExports);
  usersMeRouter.get(
    '/me/data-export-requests/:jobId',
    authenticate,
    validateParams(JobIdParams),
    controller.getExport,
  );
  usersMeRouter.post(
    '/me/deletion-requests',
    authenticate,
    validateBody(RequestAccountDeletionSchema),
    controller.requestDeletion,
  );

  return { notificationsRouter, usersMeRouter };
}
