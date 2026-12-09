import type { Request, Response } from 'express';
import {
  OrgDocumentTypeSchema,
  type AcceptInvitationRequest,
  type CreateOrganizationInvitationRequest,
  type CreateOrganizationRequest,
  type UpdateOrganizationRequest,
  type UpdateProviderServiceAreasRequest,
} from '@fixloop/contracts';
import { getActorContext } from '../../shared/auth/auth.middleware.js';
import { sendSuccess } from '../../shared/http/response.js';
import type { OrganizationsService } from './organizations.service.js';

export class OrganizationsController {
  constructor(private readonly service: OrganizationsService) {}

  createOrganization = async (req: Request, res: Response): Promise<void> => {
    const actor = getActorContext(res);
    const requestId = String(res.locals.requestId ?? 'unknown');
    const org = await this.service.createOrganization(
      actor,
      req.body as CreateOrganizationRequest,
      requestId,
    );
    sendSuccess(res, 201, 'Organization created.', org);
  };

  listMine = async (_req: Request, res: Response): Promise<void> => {
    const actor = getActorContext(res);
    const organizations = await this.service.listMyOrganizations(actor);
    sendSuccess(res, 200, 'Organizations retrieved.', { organizations });
  };

  getOrganization = async (req: Request, res: Response): Promise<void> => {
    const actor = getActorContext(res);
    const orgId = req.params.orgId as string;
    const org = await this.service.getOrganization(actor, orgId);
    sendSuccess(res, 200, 'Organization retrieved.', org);
  };

  updateOrganization = async (req: Request, res: Response): Promise<void> => {
    const actor = getActorContext(res);
    const orgId = req.params.orgId as string;
    const requestId = String(res.locals.requestId ?? 'unknown');
    const org = await this.service.updateOrganization(
      actor,
      orgId,
      req.body as UpdateOrganizationRequest,
      requestId,
    );
    sendSuccess(res, 200, 'Organization updated.', org);
  };

  replaceServiceAreas = async (req: Request, res: Response): Promise<void> => {
    const actor = getActorContext(res);
    const orgId = req.params.orgId as string;
    const org = await this.service.replaceServiceAreas(
      actor,
      orgId,
      req.body as UpdateProviderServiceAreasRequest,
    );
    sendSuccess(res, 200, 'Organization service areas updated.', org);
  };

  getStaff = async (req: Request, res: Response): Promise<void> => {
    const actor = getActorContext(res);
    const orgId = req.params.orgId as string;
    const staff = await this.service.getStaffAndInvitations(actor, orgId);
    sendSuccess(res, 200, 'Organization staff retrieved.', staff);
  };

  createInvitation = async (req: Request, res: Response): Promise<void> => {
    const actor = getActorContext(res);
    const orgId = req.params.orgId as string;
    const invitation = await this.service.createInvitation(
      actor,
      orgId,
      req.body as CreateOrganizationInvitationRequest,
    );
    sendSuccess(res, 201, 'Organization invitation sent.', invitation);
  };

  revokeInvitation = async (req: Request, res: Response): Promise<void> => {
    const actor = getActorContext(res);
    const orgId = req.params.orgId as string;
    const invitationId = req.params.invitationId as string;
    await this.service.revokeInvitation(actor, orgId, invitationId);
    sendSuccess(res, 200, 'Invitation revoked.', { acknowledged: true });
  };

  previewInvitation = async (req: Request, res: Response): Promise<void> => {
    const token = req.params.token as string;
    const preview = await this.service.previewInvitation(token);
    sendSuccess(res, 200, 'Invitation preview retrieved.', preview);
  };

  acceptInvitation = async (req: Request, res: Response): Promise<void> => {
    const actor = getActorContext(res);
    const requestId = String(res.locals.requestId ?? 'unknown');
    const body = req.body as AcceptInvitationRequest;
    const org = await this.service.acceptInvitation(actor, body.token, requestId);
    sendSuccess(res, 200, 'Organization invitation accepted.', org);
  };

  uploadDocument = async (req: Request, res: Response): Promise<void> => {
    const actor = getActorContext(res);
    const orgId = req.params.orgId as string;
    const documentType = OrgDocumentTypeSchema.parse(req.body?.documentType);
    const doc = await this.service.uploadDocument(actor, orgId, documentType, req.file);
    sendSuccess(res, 201, 'Organization document uploaded.', doc);
  };
}
