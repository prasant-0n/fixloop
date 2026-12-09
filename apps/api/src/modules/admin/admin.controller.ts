import type { NextFunction, Request, Response } from 'express';
import { getActorContext } from '../../shared/auth/auth.middleware.js';
import { sendSuccess } from '../../shared/http/response.js';
import type { AdminService } from './admin.service.js';

export class AdminController {
  constructor(private readonly service: AdminService) {}

  getDashboard = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const summary = await this.service.getDashboard(getActorContext(res));
      sendSuccess(res, 200, 'Admin dashboard loaded', summary);
    } catch (err) {
      next(err);
    }
  };

  listOpsQueues = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const exceptions = await this.service.listOpsQueues(getActorContext(res));
      sendSuccess(res, 200, 'Operational exception queues loaded', { exceptions });
    } catch (err) {
      next(err);
    }
  };

  retryFailedJob = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const requestId = String(res.locals.requestId ?? 'unknown');
      await this.service.retryFailedJob(
        getActorContext(res),
        req.params['eventId'] as string,
        req.body,
        requestId,
      );
      sendSuccess(res, 200, 'Failed job re-queued for worker retry', { acknowledged: true });
    } catch (err) {
      next(err);
    }
  };

  listPolicies = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const policies = await this.service.listPolicies(getActorContext(res));
      sendSuccess(res, 200, 'System policies loaded', { policies });
    } catch (err) {
      next(err);
    }
  };

  updatePolicy = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const requestId = String(res.locals.requestId ?? 'unknown');
      const policy = await this.service.updatePolicy(
        getActorContext(res),
        req.params['policyKey'] as string,
        req.body,
        requestId,
      );
      sendSuccess(res, 200, 'System policy updated', policy);
    } catch (err) {
      next(err);
    }
  };

  listAuditLogs = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const cursor = typeof req.query['cursor'] === 'string' ? req.query['cursor'] : undefined;
      const limitRaw = typeof req.query['limit'] === 'string' ? Number(req.query['limit']) : 30;
      const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? limitRaw : 30;
      const entityType =
        typeof req.query['entityType'] === 'string' ? req.query['entityType'] : undefined;
      const q = typeof req.query['q'] === 'string' ? req.query['q'] : undefined;

      const result = await this.service.listAuditLogs(getActorContext(res), {
        cursor,
        limit,
        entityType,
        q,
      });
      sendSuccess(res, 200, 'Audit logs loaded', result);
    } catch (err) {
      next(err);
    }
  };

  listFraudFlags = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const flags = await this.service.listFraudFlags(getActorContext(res));
      sendSuccess(res, 200, 'Fraud flags evaluated and loaded', { flags });
    } catch (err) {
      next(err);
    }
  };

  decideFraudFlag = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const requestId = String(res.locals.requestId ?? 'unknown');
      const flag = await this.service.decideFraudFlag(
        getActorContext(res),
        req.params['flagId'] as string,
        req.body,
        requestId,
      );
      sendSuccess(res, 200, 'Fraud flag decision saved', flag);
    } catch (err) {
      next(err);
    }
  };
}
