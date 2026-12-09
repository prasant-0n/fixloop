import type { NextFunction, Request, Response } from 'express';
import { getActorContext } from '../../shared/auth/auth.middleware.js';
import { sendSuccess } from '../../shared/http/response.js';
import type { NotificationsService } from './notifications.service.js';

export class NotificationsController {
  constructor(private readonly service: NotificationsService) {}

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const cursor = typeof req.query['cursor'] === 'string' ? req.query['cursor'] : undefined;
      const limitRaw = typeof req.query['limit'] === 'string' ? Number(req.query['limit']) : 20;
      const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? limitRaw : 20;
      const result = await this.service.listNotifications(getActorContext(res), cursor, limit);
      sendSuccess(res, 200, 'Notifications fetched', result);
    } catch (err) {
      next(err);
    }
  };

  markRead = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const dto = await this.service.markRead(
        getActorContext(res),
        req.params['notificationId'] as string,
      );
      sendSuccess(res, 200, 'Notification marked as read', dto);
    } catch (err) {
      next(err);
    }
  };

  markAllRead = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      await this.service.markAllRead(getActorContext(res));
      sendSuccess(res, 200, 'All notifications marked as read', { acknowledged: true });
    } catch (err) {
      next(err);
    }
  };

  getPreferences = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const dto = await this.service.getPreferences(getActorContext(res));
      sendSuccess(res, 200, 'Notification preferences fetched', dto);
    } catch (err) {
      next(err);
    }
  };

  updatePreferences = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const dto = await this.service.updatePreferences(getActorContext(res), req.body);
      sendSuccess(res, 200, 'Notification preferences updated', dto);
    } catch (err) {
      next(err);
    }
  };

  requestExport = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const requestId = String(res.locals.requestId ?? 'unknown');
      const dto = await this.service.requestDataExport(getActorContext(res), requestId);
      sendSuccess(res, 201, 'Personal data export generated', dto);
    } catch (err) {
      next(err);
    }
  };

  listExports = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const jobs = await this.service.listDataExportJobs(getActorContext(res));
      sendSuccess(res, 200, 'Data export jobs fetched', { jobs });
    } catch (err) {
      next(err);
    }
  };

  getExport = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const dto = await this.service.getDataExportJob(
        getActorContext(res),
        req.params['jobId'] as string,
      );
      sendSuccess(res, 200, 'Data export job fetched', dto);
    } catch (err) {
      next(err);
    }
  };

  requestDeletion = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const requestId = String(res.locals.requestId ?? 'unknown');
      const dto = await this.service.requestAccountDeletion(
        getActorContext(res),
        req.body,
        requestId,
      );
      sendSuccess(res, 200, 'Account deletion scheduled and sessions revoked', dto);
    } catch (err) {
      next(err);
    }
  };
}
