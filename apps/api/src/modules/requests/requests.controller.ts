import type { Request, Response } from 'express';
import type {
  CancelRepairRequestInput,
  CreateRepairRequestInput,
  DeclineOpportunityRequest,
  UpdateRepairRequestInput,
} from '@fixloop/contracts';
import { getActorContext } from '../../shared/auth/auth.middleware.js';
import { sendSuccess } from '../../shared/http/response.js';
import type { RequestsService } from './requests.service.js';

export class RequestsController {
  constructor(private readonly service: RequestsService) {}

  createRequest = async (req: Request, res: Response): Promise<void> => {
    const actor = getActorContext(res);
    const correlationId = String(res.locals.requestId ?? 'unknown');
    const created = await this.service.createRequest(
      actor,
      req.body as CreateRepairRequestInput,
      correlationId,
    );
    sendSuccess(res, 201, 'Repair request created.', created);
  };

  listMyRequests = async (_req: Request, res: Response): Promise<void> => {
    const actor = getActorContext(res);
    const requests = await this.service.listMyRequests(actor);
    sendSuccess(res, 200, 'Repair requests retrieved.', { requests });
  };

  getRequestById = async (req: Request, res: Response): Promise<void> => {
    const actor = getActorContext(res);
    const requestId = req.params.requestId as string;
    const dto = await this.service.getRequestById(actor, requestId);
    sendSuccess(res, 200, 'Repair request retrieved.', dto);
  };

  updateDraft = async (req: Request, res: Response): Promise<void> => {
    const actor = getActorContext(res);
    const requestId = req.params.requestId as string;
    const updated = await this.service.updateDraft(
      actor,
      requestId,
      req.body as UpdateRepairRequestInput,
    );
    sendSuccess(res, 200, 'Repair request draft updated.', updated);
  };

  uploadPhoto = async (req: Request, res: Response): Promise<void> => {
    const actor = getActorContext(res);
    const requestId = req.params.requestId as string;
    const attachment = await this.service.uploadPhoto(actor, requestId, req.file);
    sendSuccess(res, 201, 'Diagnostic photo uploaded with EXIF stripped.', attachment);
  };

  submitRequest = async (req: Request, res: Response): Promise<void> => {
    const actor = getActorContext(res);
    const requestId = req.params.requestId as string;
    const correlationId = String(res.locals.requestId ?? 'unknown');
    const submitted = await this.service.submitRequest(actor, requestId, correlationId);
    sendSuccess(res, 200, 'Repair request submitted and matched.', submitted);
  };

  cancelRequest = async (req: Request, res: Response): Promise<void> => {
    const actor = getActorContext(res);
    const requestId = req.params.requestId as string;
    const correlationId = String(res.locals.requestId ?? 'unknown');
    const cancelled = await this.service.cancelRequest(
      actor,
      requestId,
      req.body as CancelRepairRequestInput,
      correlationId,
    );
    sendSuccess(res, 200, 'Repair request cancelled.', cancelled);
  };

  listMyOpportunities = async (_req: Request, res: Response): Promise<void> => {
    const actor = getActorContext(res);
    const opportunities = await this.service.listMyOpportunities(actor);
    sendSuccess(res, 200, 'Masked technician opportunities retrieved.', { opportunities });
  };

  declineOpportunity = async (req: Request, res: Response): Promise<void> => {
    const actor = getActorContext(res);
    const candidateId = req.params.candidateId as string;
    const updated = await this.service.declineOpportunity(
      actor,
      candidateId,
      req.body as DeclineOpportunityRequest,
    );
    sendSuccess(res, 200, 'Opportunity declined cleanly.', updated);
  };
}
