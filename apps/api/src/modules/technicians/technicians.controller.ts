import type { Request, Response } from 'express';
import {
  TechDocumentTypeSchema,
  type KycDecisionRequest,
  type ReplaceTechnicianServiceAreasRequest,
  type ReplaceTechnicianSkillsRequest,
  type UpdateTechnicianProfileRequest,
} from '@fixloop/contracts';
import { getActorContext } from '../../shared/auth/auth.middleware.js';
import { sendSuccess } from '../../shared/http/response.js';
import type { TechniciansService } from './technicians.service.js';

export class TechniciansController {
  constructor(private readonly service: TechniciansService) {}

  getMyProfile = async (_req: Request, res: Response): Promise<void> => {
    const actor = getActorContext(res);
    const profile = await this.service.getMyProfile(actor);
    sendSuccess(res, 200, 'Technician profile retrieved.', profile);
  };

  updateMyProfile = async (req: Request, res: Response): Promise<void> => {
    const actor = getActorContext(res);
    const profile = await this.service.updateMyProfile(
      actor,
      req.body as UpdateTechnicianProfileRequest,
    );
    sendSuccess(res, 200, 'Technician profile updated.', profile);
  };

  replaceMySkills = async (req: Request, res: Response): Promise<void> => {
    const actor = getActorContext(res);
    const profile = await this.service.replaceMySkills(
      actor,
      req.body as ReplaceTechnicianSkillsRequest,
    );
    sendSuccess(res, 200, 'Technician skills updated.', profile);
  };

  replaceMyServiceAreas = async (req: Request, res: Response): Promise<void> => {
    const actor = getActorContext(res);
    const profile = await this.service.replaceMyServiceAreas(
      actor,
      req.body as ReplaceTechnicianServiceAreasRequest,
    );
    sendSuccess(res, 200, 'Technician service areas updated.', profile);
  };

  uploadMyDocument = async (req: Request, res: Response): Promise<void> => {
    const actor = getActorContext(res);
    const documentType = TechDocumentTypeSchema.parse(req.body?.documentType);
    const doc = await this.service.uploadMyDocument(actor, documentType, req.file);
    sendSuccess(res, 201, 'Technician KYC document uploaded.', doc);
  };

  getPrivateDossier = async (req: Request, res: Response): Promise<void> => {
    const actor = getActorContext(res);
    const technicianId = req.params.technicianId as string;
    const dossier = await this.service.getPrivateDossier(actor, technicianId);
    sendSuccess(res, 200, 'Technician private dossier retrieved.', dossier);
  };

  listVerificationQueue = async (_req: Request, res: Response): Promise<void> => {
    const items = await this.service.listAdminVerificationQueue();
    sendSuccess(res, 200, 'KYC verification queue retrieved.', { items });
  };

  decideTechnicianKyc = async (req: Request, res: Response): Promise<void> => {
    const actor = getActorContext(res);
    const technicianId = req.params.technicianId as string;
    const requestId = String(res.locals.requestId ?? 'unknown');
    const updated = await this.service.decideTechnicianKyc(
      actor,
      technicianId,
      req.body as KycDecisionRequest,
      requestId,
    );
    sendSuccess(res, 200, 'Technician KYC decision recorded.', updated);
  };

  decideOrganizationKyc = async (req: Request, res: Response): Promise<void> => {
    const actor = getActorContext(res);
    const orgId = req.params.orgId as string;
    const requestId = String(res.locals.requestId ?? 'unknown');
    const updated = await this.service.decideOrganizationKyc(
      actor,
      orgId,
      req.body as KycDecisionRequest,
      requestId,
    );
    sendSuccess(res, 200, 'Organization KYC decision recorded.', updated);
  };
}
