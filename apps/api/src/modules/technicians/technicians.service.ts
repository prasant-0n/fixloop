import type {
  AdminKycQueueItemDto,
  KycDecisionRequest,
  OrganizationDto,
  ReplaceTechnicianServiceAreasRequest,
  ReplaceTechnicianSkillsRequest,
  TechDocumentType,
  TechnicianDocumentDto,
  TechnicianProfileDto,
  UpdateTechnicianProfileRequest,
} from '@fixloop/contracts';
import { ForbiddenError, NotFoundError, ValidationError } from '@fixloop/shared-kernel';
import type { ActorContext } from '../../shared/auth/auth.middleware.js';
import type { FileStorageService } from '../../shared/storage/file-storage.service.js';
import type { IamFacade } from '../iam/iam.facade.js';
import type { OrganizationsFacade } from '../organizations/organizations.facade.js';
import { TechniciansRepository, generateTechnicianCode } from './technicians.repository.js';

export interface TechniciansServiceDeps {
  repo: TechniciansRepository;
  iamFacade: IamFacade;
  organizationsFacade: OrganizationsFacade;
  fileStorageService: FileStorageService;
}

function maskPan(pan?: string | null): string | null {
  if (!pan) return null;
  const upper = pan.trim().toUpperCase();
  if (upper.length < 10) return null;
  return `${upper.slice(0, 5)}****${upper.slice(-1)}`;
}

export class TechniciansService {
  constructor(private readonly deps: TechniciansServiceDeps) {}

  private assertTechnicianAccess(actor: ActorContext): void {
    if (
      !actor.roles.includes('TECHNICIAN') &&
      !actor.roles.includes('ADMIN') &&
      !actor.roles.includes('SUPER_ADMIN')
    ) {
      throw new ForbiddenError('FORBIDDEN_RESOURCE', 'Technician role is required');
    }
  }

  private async ensureProfileId(actor: ActorContext): Promise<string> {
    this.assertTechnicianAccess(actor);

    const existing = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.findProfileByUserId(tx, actor.userId),
    );
    if (existing) {
      return existing.id;
    }

    const [userSummary, primaryOrg] = await Promise.all([
      this.deps.iamFacade.getUserSummary(actor.userId),
      this.deps.organizationsFacade.getPrimaryOrgForUser(actor.userId),
    ]);

    if (!userSummary) {
      throw new NotFoundError('User account not found');
    }

    const created = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.insertProfile(tx, {
        userId: actor.userId,
        code: generateTechnicianCode(),
        primaryOrganizationId: primaryOrg?.organizationId ?? null,
        displayName: userSummary.fullName,
        primaryCity: 'Bengaluru',
      }),
    );

    return created.id;
  }

  async getMyProfile(actor: ActorContext): Promise<TechnicianProfileDto> {
    const technicianId = await this.ensureProfileId(actor);
    const dto = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.loadTechnicianDto(tx, technicianId),
    );
    if (!dto) throw new NotFoundError('Technician profile not found');
    return dto;
  }

  async updateMyProfile(
    actor: ActorContext,
    input: UpdateTechnicianProfileRequest,
  ): Promise<TechnicianProfileDto> {
    const technicianId = await this.ensureProfileId(actor);
    await this.deps.repo.runInTx((tx) =>
      this.deps.repo.updateProfileDetails(tx, technicianId, {
        ...input,
        panMasked: input.pan !== undefined ? maskPan(input.pan) : undefined,
      }),
    );
    const dto = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.loadTechnicianDto(tx, technicianId),
    );
    if (!dto) throw new NotFoundError('Technician profile not found');
    return dto;
  }

  async replaceMySkills(
    actor: ActorContext,
    input: ReplaceTechnicianSkillsRequest,
  ): Promise<TechnicianProfileDto> {
    const technicianId = await this.ensureProfileId(actor);
    await this.deps.repo.runInTx((tx) =>
      this.deps.repo.replaceSkills(tx, technicianId, input.skills),
    );
    const dto = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.loadTechnicianDto(tx, technicianId),
    );
    if (!dto) throw new NotFoundError('Technician profile not found');
    return dto;
  }

  async replaceMyServiceAreas(
    actor: ActorContext,
    input: ReplaceTechnicianServiceAreasRequest,
  ): Promise<TechnicianProfileDto> {
    const technicianId = await this.ensureProfileId(actor);
    await this.deps.repo.runInTx((tx) =>
      this.deps.repo.replaceServiceAreas(tx, technicianId, input.pincodes),
    );
    const dto = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.loadTechnicianDto(tx, technicianId),
    );
    if (!dto) throw new NotFoundError('Technician profile not found');
    return dto;
  }

  async uploadMyDocument(
    actor: ActorContext,
    documentType: TechDocumentType,
    file: Express.Multer.File | undefined,
  ): Promise<TechnicianDocumentDto> {
    const technicianId = await this.ensureProfileId(actor);
    if (!file) {
      throw new ValidationError('Document file is required in multipart field "file"');
    }

    const stored = await this.deps.fileStorageService.storeValidatedUpload({
      buffer: file.buffer,
      originalFilename: file.originalname,
      claimedMimeType: file.mimetype,
      allowedKinds: ['PDF', 'PNG', 'JPEG', 'WEBP'],
      accessScope: 'TECH_KYC',
      uploadedByUserId: actor.userId,
      ownerUserId: actor.userId,
      stripMetadata: true,
    });

    const doc = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.upsertTechnicianDocument(tx, {
        technicianId,
        fileId: stored.id,
        documentType,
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

  async getPrivateDossier(
    actor: ActorContext,
    technicianId: string,
  ): Promise<TechnicianProfileDto> {
    const profile = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.findProfileById(tx, technicianId),
    );
    if (!profile) {
      throw new NotFoundError('Technician profile not found');
    }

    const isVerifier = actor.permissions.includes('technician:verify');
    if (profile.userId !== actor.userId && !isVerifier) {
      throw new ForbiddenError(
        'FORBIDDEN_RESOURCE',
        'Access denied: you cannot access another technician private dossier',
      );
    }

    const dto = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.loadTechnicianDto(tx, technicianId),
    );
    if (!dto) throw new NotFoundError('Technician profile not found');
    return dto;
  }

  async listAdminVerificationQueue(): Promise<AdminKycQueueItemDto[]> {
    const [techItems, orgItems] = await Promise.all([
      this.deps.repo.listTechniciansForAdminQueue(),
      this.deps.organizationsFacade.listOrganizationsForKycQueue(),
    ]);

    const priority: Record<string, number> = {
      PENDING: 0,
      RESUBMIT_REQUIRED: 1,
      DRAFT: 2,
      REJECTED: 3,
      APPROVED: 4,
    };

    return [...orgItems, ...techItems].sort(
      (a, b) => (priority[a.kycStatus] ?? 9) - (priority[b.kycStatus] ?? 9),
    );
  }

  async decideTechnicianKyc(
    actor: ActorContext,
    technicianId: string,
    input: KycDecisionRequest,
    requestId: string,
  ): Promise<TechnicianProfileDto> {
    return this.deps.repo.runInTx(async (tx) => {
      const existing = await this.deps.repo.findProfileById(tx, technicianId);
      if (!existing) {
        throw new NotFoundError('Technician profile not found');
      }

      await this.deps.repo.recordKycDecisionTx(tx, {
        technicianId,
        reviewerUserId: actor.userId,
        reviewerRole: actor.roles[0] ?? null,
        input,
        requestId,
      });

      const updated = await this.deps.repo.loadTechnicianDto(tx, technicianId);
      if (!updated) throw new NotFoundError('Technician profile not found');
      return updated;
    });
  }

  async decideOrganizationKyc(
    actor: ActorContext,
    orgId: string,
    input: KycDecisionRequest,
    requestId: string,
  ): Promise<OrganizationDto> {
    return this.deps.organizationsFacade.decideOrganizationKyc({
      orgId,
      reviewerUserId: actor.userId,
      reviewerRole: actor.roles[0] ?? null,
      decision: input.decision,
      reasonCode: input.reasonCode,
      notes: input.notes,
      requestId,
    });
  }
}
