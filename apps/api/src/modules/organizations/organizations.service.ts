import crypto from 'node:crypto';
import type { ApiEnv } from '@fixloop/config';
import type { Logger } from '@fixloop/logger';
import type {
  CreateOrganizationInvitationRequest,
  CreateOrganizationRequest,
  InvitationPreviewDto,
  OrgDocumentType,
  OrgMemberRole,
  OrganizationDocumentDto,
  OrganizationDto,
  OrganizationInvitationDto,
  OrganizationMemberDto,
  UpdateOrganizationRequest,
  UpdateProviderServiceAreasRequest,
} from '@fixloop/contracts';
import { ForbiddenError, NotFoundError, ValidationError } from '@fixloop/shared-kernel';
import type { ActorContext } from '../../shared/auth/auth.middleware.js';
import type { EmailPort } from '../../shared/notifications/email.port.js';
import type { FileStorageService } from '../../shared/storage/file-storage.service.js';
import type { IamFacade } from '../iam/iam.facade.js';
import {
  OrganizationsRepository,
  generateOrgCode,
  hashOrgToken,
} from './organizations.repository.js';

export interface OrganizationsServiceDeps {
  repo: OrganizationsRepository;
  iamFacade: IamFacade;
  emailPort: EmailPort;
  fileStorageService: FileStorageService;
  env: ApiEnv;
  logger: Logger;
}

function maskPan(pan?: string | null): string | null {
  if (!pan) return null;
  const upper = pan.trim().toUpperCase();
  if (upper.length < 10) return null;
  return `${upper.slice(0, 5)}****${upper.slice(-1)}`;
}

function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return '***';
  const prefix = local.slice(0, Math.min(2, local.length));
  return `${prefix}***@${domain}`;
}

export class OrganizationsService {
  constructor(private readonly deps: OrganizationsServiceDeps) {}

  async createOrganization(
    actor: ActorContext,
    input: CreateOrganizationRequest,
    requestId: string,
  ): Promise<OrganizationDto> {
    const orgId = await this.deps.repo.runInTx(async (tx) => {
      return this.deps.repo.createOrganizationWithOwner(tx, {
        ownerUserId: actor.userId,
        code: generateOrgCode(),
        legalName: input.legalName,
        tradeName: input.tradeName ?? null,
        gstin: input.gstin ?? null,
        panMasked: maskPan(input.pan),
        primaryCity: input.primaryCity,
        supportPhone: input.supportPhone ?? null,
        requestId,
      });
    });

    const dto = await this.loadOrgDto(orgId);
    if (!dto) throw new NotFoundError('Organization was not found');
    return dto;
  }

  private async loadOrgDto(orgId: string): Promise<OrganizationDto | null> {
    return this.deps.repo.runInTx((tx) => this.deps.repo.loadOrganizationDto(tx, orgId));
  }

  async listMyOrganizations(actor: ActorContext): Promise<OrganizationDto[]> {
    return this.deps.repo.listOrganizationsForUser(actor.userId);
  }

  async getOrganization(actor: ActorContext, orgId: string): Promise<OrganizationDto> {
    await this.assertOrgMember(actor, orgId);
    const dto = await this.loadOrgDto(orgId);
    if (!dto) throw new NotFoundError('Organization was not found');
    return dto;
  }

  private async assertOrgMember(actor: ActorContext, orgId: string): Promise<void> {
    const exists = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.findOrganizationRowById(tx, orgId),
    );
    if (!exists) {
      throw new NotFoundError('Organization was not found');
    }
    const member = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.findActiveMembership(tx, orgId, actor.userId),
    );
    if (!member) {
      throw new ForbiddenError(
        'TENANT_SCOPE_VIOLATION',
        'Access denied: organization belongs to a different tenant',
      );
    }
  }

  async updateOrganization(
    actor: ActorContext,
    orgId: string,
    input: UpdateOrganizationRequest,
    requestId: string,
  ): Promise<OrganizationDto> {
    await this.assertOrgManagerOrFail(actor, orgId);

    const existing = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.findOrganizationRowById(tx, orgId),
    );
    if (!existing) throw new NotFoundError('Organization was not found');

    const identityChanged =
      (input.legalName !== undefined && input.legalName !== existing.legalName) ||
      (input.gstin !== undefined && input.gstin !== existing.gstin);

    await this.deps.repo.runInTx((tx) =>
      this.deps.repo.updateOrganizationDetails(tx, {
        orgId,
        actorUserId: actor.userId,
        requestId,
        legalName: input.legalName,
        tradeName: input.tradeName,
        gstin: input.gstin,
        panMasked: input.pan !== undefined ? maskPan(input.pan) : undefined,
        primaryCity: input.primaryCity,
        supportPhone: input.supportPhone,
        reopenKyc: existing.kycStatus === 'APPROVED' && identityChanged,
      }),
    );

    const updated = await this.loadOrgDto(orgId);
    if (!updated) throw new NotFoundError('Organization was not found');
    return updated;
  }

  private async assertOrgManagerOrFail(actor: ActorContext, orgId: string): Promise<void> {
    const exists = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.findOrganizationRowById(tx, orgId),
    );
    if (!exists) {
      throw new NotFoundError('Organization was not found');
    }
    const member = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.findActiveMembership(tx, orgId, actor.userId),
    );
    if (!member || (member.memberRole !== 'OWNER' && member.memberRole !== 'MANAGER')) {
      throw new ForbiddenError(
        'TENANT_SCOPE_VIOLATION',
        'Access denied: organization management requires OWNER or MANAGER membership in this org',
      );
    }
  }

  async replaceServiceAreas(
    actor: ActorContext,
    orgId: string,
    input: UpdateProviderServiceAreasRequest,
  ): Promise<OrganizationDto> {
    await this.assertOrgManagerOrFail(actor, orgId);
    await this.deps.repo.runInTx((tx) =>
      this.deps.repo.replaceServiceAreas(tx, orgId, input.pincodes, input.city),
    );
    const updated = await this.loadOrgDto(orgId);
    if (!updated) throw new NotFoundError('Organization was not found');
    return updated;
  }

  async getStaffAndInvitations(
    actor: ActorContext,
    orgId: string,
  ): Promise<{
    organization: OrganizationDto;
    members: OrganizationMemberDto[];
    invitations: OrganizationInvitationDto[];
  }> {
    await this.assertOrgManagerOrFail(actor, orgId);
    const organization = await this.loadOrgDto(orgId);
    if (!organization) throw new NotFoundError('Organization was not found');
    const [members, invitations] = await Promise.all([
      this.deps.repo.listStaffMembers(orgId),
      this.deps.repo.listInvitations(orgId),
    ]);
    return { organization, members, invitations };
  }

  async createInvitation(
    actor: ActorContext,
    orgId: string,
    input: CreateOrganizationInvitationRequest,
  ): Promise<OrganizationInvitationDto> {
    await this.assertOrgManagerOrFail(actor, orgId);
    const org = await this.loadOrgDto(orgId);
    if (!org) throw new NotFoundError('Organization was not found');

    const rawToken = crypto.randomBytes(24).toString('base64url');
    const tokenHash = hashOrgToken(rawToken);
    const expiresAt = new Date(Date.now() + 24 * 60 * 60_000);

    const invitation = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.insertInvitation(tx, {
        organizationId: orgId,
        invitedByUserId: actor.userId,
        email: input.email,
        memberRole: input.memberRole as OrgMemberRole,
        tokenHash,
        expiresAt,
      }),
    );

    const inviteUrl = `${this.deps.env.WEB_ORIGIN}/invite/${encodeURIComponent(rawToken)}`;
    try {
      await this.deps.emailPort.send({
        to: input.email,
        subject: `Invitation to join ${org.legalName} on FixLoop`,
        text: `You have been invited to join ${org.legalName} (${org.code}) as ${input.memberRole}. Accept your single-use invitation (expires in 24h): ${inviteUrl}`,
      });
    } catch (err) {
      this.deps.logger.warn({ err, orgId }, 'Organization invitation email failed');
    }

    return invitation;
  }

  async revokeInvitation(actor: ActorContext, orgId: string, invitationId: string): Promise<void> {
    await this.assertOrgManagerOrFail(actor, orgId);
    const revoked = await this.deps.repo.revokeInvitation(orgId, invitationId);
    if (!revoked) {
      throw new NotFoundError('Pending invitation not found');
    }
  }

  async previewInvitation(rawToken: string): Promise<InvitationPreviewDto> {
    const tokenHash = hashOrgToken(rawToken);
    const found = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.findInvitationByTokenHash(tx, tokenHash),
    );

    if (!found) {
      throw new NotFoundError('Organization invitation was not found');
    }

    const effectiveStatus =
      found.invitation.status === 'PENDING' && found.invitation.expiresAt <= new Date()
        ? 'EXPIRED'
        : found.invitation.status;

    return {
      organizationName: found.organizationName,
      organizationCode: found.organizationCode,
      emailMasked: maskEmail(found.invitation.email),
      memberRole: found.invitation.memberRole as OrgMemberRole,
      status: effectiveStatus as InvitationPreviewDto['status'],
      expiresAt: found.invitation.expiresAt.toISOString(),
    };
  }

  async acceptInvitation(
    actor: ActorContext,
    rawToken: string,
    requestId: string,
  ): Promise<OrganizationDto> {
    const tokenHash = hashOrgToken(rawToken);
    const userSummary = await this.deps.iamFacade.getUserSummary(actor.userId);
    if (!userSummary) {
      throw new NotFoundError('Authenticated user not found');
    }

    const acceptedOrgId = await this.deps.repo.runInTx(async (tx) => {
      const found = await this.deps.repo.findInvitationByTokenHash(tx, tokenHash);
      if (!found) {
        throw new NotFoundError('Invitation token is invalid');
      }

      if (found.invitation.status !== 'PENDING') {
        throw new ValidationError(`Invitation is already ${found.invitation.status.toLowerCase()}`);
      }
      if (found.invitation.expiresAt <= new Date()) {
        throw new ValidationError('Invitation token has expired');
      }
      if (found.invitation.email.toLowerCase() !== userSummary.email.toLowerCase()) {
        throw new ForbiddenError(
          'FORBIDDEN_RESOURCE',
          'Invitation email does not match your signed-in account email',
        );
      }

      await this.deps.repo.acceptInvitationTx(tx, {
        invitationId: found.invitation.id,
        organizationId: found.invitation.organizationId,
        userId: actor.userId,
        memberRole: found.invitation.memberRole as OrgMemberRole,
        requestId,
      });

      return found.invitation.organizationId;
    });

    const foundRoleCheck = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.findActiveMembership(tx, acceptedOrgId, actor.userId),
    );
    if (foundRoleCheck) {
      const roleToEnsure =
        foundRoleCheck.memberRole === 'MANAGER' || foundRoleCheck.memberRole === 'OWNER'
          ? 'PROVIDER_MANAGER'
          : 'TECHNICIAN';
      await this.deps.iamFacade.ensureUserHasRole(actor.userId, roleToEnsure, actor.userId);
    }

    const dto = await this.loadOrgDto(acceptedOrgId);
    if (!dto) throw new NotFoundError('Organization was not found');
    return dto;
  }

  async uploadDocument(
    actor: ActorContext,
    orgId: string,
    documentType: OrgDocumentType,
    file: Express.Multer.File | undefined,
  ): Promise<OrganizationDocumentDto> {
    await this.assertOrgManagerOrFail(actor, orgId);
    if (!file) {
      throw new ValidationError('Document file is required in multipart field "file"');
    }

    const stored = await this.deps.fileStorageService.storeValidatedUpload({
      buffer: file.buffer,
      originalFilename: file.originalname,
      claimedMimeType: file.mimetype,
      allowedKinds: ['PDF', 'PNG', 'JPEG', 'WEBP'],
      accessScope: 'ORG_KYC',
      uploadedByUserId: actor.userId,
      ownerUserId: actor.userId,
      organizationId: orgId,
      stripMetadata: true,
    });

    const doc = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.upsertVerificationDocument(tx, {
        organizationId: orgId,
        fileId: stored.id,
        documentType,
        uploadedByUserId: actor.userId,
      }),
    );

    return {
      id: doc.id,
      fileId: stored.id,
      documentType,
      status: 'PENDING',
      reviewerNote: doc.reviewerNote,
      originalFilename: stored.originalFilename,
      mimeType: stored.mimeType,
      byteSize: stored.byteSize,
      downloadPath: stored.downloadPath,
      createdAt: doc.createdAt.toISOString(),
    };
  }
}
