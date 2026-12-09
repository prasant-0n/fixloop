import type {
  CancelRepairRequestInput,
  CreateRepairRequestInput,
  DeclineOpportunityRequest,
  RepairRequestAttachmentDto,
  RepairRequestDto,
  RepairRequestStatus,
  TechnicianOpportunityDto,
  UpdateRepairRequestInput,
} from '@fixloop/contracts';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
  assertTransition,
  type TransitionGraph,
} from '@fixloop/shared-kernel';
import type { ActorContext } from '../../shared/auth/auth.middleware.js';
import type { FileStorageService } from '../../shared/storage/file-storage.service.js';
import type { CatalogueFacade } from '../catalogue/catalogue.facade.js';
import type { CustomersFacade } from '../customers/customers.facade.js';
import type { SchedulingFacade } from '../scheduling/scheduling.facade.js';
import type { TechniciansFacade } from '../technicians/technicians.facade.js';
import type { TrustFacade } from '../trust/trust.facade.js';
import { evaluateMatchingCandidates } from './matching.engine.js';
import { RequestsRepository, generateRequestCode } from './requests.repository.js';

const REQUEST_TRANSITIONS: TransitionGraph<RepairRequestStatus> = {
  DRAFT: ['OPEN_FOR_QUOTES', 'CANCELLED'],
  OPEN_FOR_QUOTES: ['QUOTED', 'BOOKED', 'CANCELLED', 'EXPIRED'],
  QUOTED: ['BOOKED', 'CANCELLED', 'EXPIRED'],
  BOOKED: [],
  CANCELLED: [],
  EXPIRED: [],
};

export interface RequestsServiceDeps {
  repo: RequestsRepository;
  customersFacade: CustomersFacade;
  catalogueFacade: CatalogueFacade;
  schedulingFacade: SchedulingFacade;
  techniciansFacade: TechniciansFacade;
  trustFacade?: TrustFacade;
  fileStorageService: FileStorageService;
}

export class RequestsService {
  constructor(private readonly deps: RequestsServiceDeps) {}

  private computeWindowBounds(dateIst: string, startLocal: string, endLocal: string) {
    const startAt = this.deps.schedulingFacade.toIstUtcInstant(dateIst, startLocal);
    const endAt = this.deps.schedulingFacade.toIstUtcInstant(dateIst, endLocal);
    if (startAt >= endAt) {
      throw new ValidationError('preferredStartLocal must precede preferredEndLocal');
    }
    return { startAt, endAt };
  }

  async createRequest(
    actor: ActorContext,
    input: CreateRepairRequestInput,
    correlationId: string,
  ): Promise<RepairRequestDto> {
    if (!actor.roles.includes('CUSTOMER') && !actor.roles.includes('ADMIN')) {
      throw new ForbiddenError('FORBIDDEN_RESOURCE', 'Customer role required to create requests');
    }

    const [address, service] = await Promise.all([
      this.deps.customersFacade.getOwnedAddress(actor.userId, input.addressId),
      this.deps.catalogueFacade.getActiveService(input.serviceId),
    ]);

    if (!address) {
      throw new NotFoundError('Owned customer service address was not found');
    }
    if (!service) {
      throw new NotFoundError('Requested catalog service is unavailable');
    }

    const { startAt, endAt } = this.computeWindowBounds(
      input.preferredDateIst,
      input.preferredStartLocal,
      input.preferredEndLocal,
    );

    const requestId = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.insertRepairRequestTx(tx, {
        code: generateRequestCode(),
        customerId: actor.userId,
        addressId: address.id,
        serviceId: service.id,
        title: input.title,
        description: input.description,
        urgency: input.urgency,
        preferredDateIst: input.preferredDateIst,
        preferredStartLocal: input.preferredStartLocal,
        preferredEndLocal: input.preferredEndLocal,
        preferredStartAt: startAt,
        preferredEndAt: endAt,
        pincodeSnapshot: address.pincode,
        citySnapshot: address.city,
        streetLineSnapshot: address.streetLine1,
        requestId: correlationId,
      }),
    );

    if (input.submitImmediately) {
      return this.submitRequest(actor, requestId, correlationId);
    }

    const created = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.loadRequestDto(tx, requestId),
    );
    if (!created) throw new NotFoundError('Created repair request not found');
    return created;
  }

  async listMyRequests(actor: ActorContext): Promise<RepairRequestDto[]> {
    return this.deps.repo.listCustomerRequests(actor.userId);
  }

  async getRequestById(actor: ActorContext, requestId: string): Promise<RepairRequestDto> {
    const dto = await this.deps.repo.runInTx((tx) => this.deps.repo.loadRequestDto(tx, requestId));
    if (!dto) {
      throw new NotFoundError('Repair request not found');
    }

    if (dto.customerId !== actor.userId && !actor.permissions.includes('admin:dashboard:read')) {
      throw new ForbiddenError(
        'FORBIDDEN_RESOURCE',
        'Access denied: repair requests are restricted to their customer owner',
      );
    }

    return dto;
  }

  async updateDraft(
    actor: ActorContext,
    requestId: string,
    input: UpdateRepairRequestInput,
  ): Promise<RepairRequestDto> {
    const existing = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.findRawRequestById(tx, requestId),
    );
    if (!existing) throw new NotFoundError('Repair request not found');
    if (existing.customerId !== actor.userId) {
      throw new ForbiddenError('FORBIDDEN_RESOURCE', 'You do not own this repair request');
    }
    if (existing.status !== 'DRAFT') {
      throw new ConflictError('INVALID_STATE_TRANSITION', 'Only DRAFT requests can be edited');
    }

    const dateIst = input.preferredDateIst ?? existing.preferredDateIst;
    const startLocal = input.preferredStartLocal ?? existing.preferredStartLocal;
    const endLocal = input.preferredEndLocal ?? existing.preferredEndLocal;
    const { startAt, endAt } = this.computeWindowBounds(dateIst, startLocal, endLocal);

    const updated = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.updateDraftTx(tx, {
        requestId,
        expectedVersion: input.version,
        title: input.title,
        description: input.description,
        urgency: input.urgency,
        preferredDateIst: dateIst,
        preferredStartLocal: startLocal,
        preferredEndLocal: endLocal,
        preferredStartAt: startAt,
        preferredEndAt: endAt,
      }),
    );

    if (!updated) {
      throw new ConflictError(
        'OPTIMISTIC_LOCK_CONFLICT',
        'Repair request was modified concurrently. Refresh and retry.',
      );
    }

    const dto = await this.deps.repo.runInTx((tx) => this.deps.repo.loadRequestDto(tx, requestId));
    if (!dto) throw new NotFoundError('Repair request not found');
    return dto;
  }

  async uploadPhoto(
    actor: ActorContext,
    requestId: string,
    file: Express.Multer.File | undefined,
  ): Promise<RepairRequestAttachmentDto> {
    const existing = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.findRawRequestById(tx, requestId),
    );
    if (!existing) throw new NotFoundError('Repair request not found');
    if (existing.customerId !== actor.userId) {
      throw new ForbiddenError('FORBIDDEN_RESOURCE', 'You do not own this repair request');
    }
    if (existing.status !== 'DRAFT' && existing.status !== 'OPEN_FOR_QUOTES') {
      throw new ConflictError('INVALID_STATE_TRANSITION', 'Cannot add photos in current state');
    }
    if (!file) {
      throw new ValidationError('Image file is required in multipart field "file"');
    }

    const count = await this.deps.repo.countAttachments(requestId);
    if (count >= 5) {
      throw new ValidationError('Maximum 5 diagnostic photos allowed per repair request');
    }

    const stored = await this.deps.fileStorageService.storeValidatedUpload({
      buffer: file.buffer,
      originalFilename: file.originalname,
      claimedMimeType: file.mimetype,
      allowedKinds: ['PNG', 'JPEG', 'WEBP'],
      accessScope: 'REQUEST_PHOTO',
      uploadedByUserId: actor.userId,
      ownerUserId: actor.userId,
      stripMetadata: true,
    });

    const attachment = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.attachPhotoTx(tx, requestId, stored.id),
    );

    return {
      id: attachment.id,
      fileId: stored.id,
      originalFilename: stored.originalFilename,
      mimeType: stored.mimeType,
      byteSize: stored.byteSize,
      downloadPath: stored.downloadPath,
      createdAt: attachment.createdAt.toISOString(),
    };
  }

  async submitRequest(
    actor: ActorContext,
    requestId: string,
    correlationId: string,
  ): Promise<RepairRequestDto> {
    const existing = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.findRawRequestById(tx, requestId),
    );
    if (!existing) throw new NotFoundError('Repair request not found');
    if (existing.customerId !== actor.userId) {
      throw new ForbiddenError('FORBIDDEN_RESOURCE', 'You do not own this repair request');
    }

    assertTransition(
      'RepairRequest',
      REQUEST_TRANSITIONS,
      existing.status as RepairRequestStatus,
      'OPEN_FOR_QUOTES',
    );

    if (existing.preferredStartAt <= new Date()) {
      throw new ValidationError('Preferred IST visit window must be in the future');
    }

    const service = await this.deps.catalogueFacade.getActiveService(existing.serviceId);
    if (!service) {
      throw new NotFoundError('Active service definition no longer exists');
    }

    const [rawPool, blockedUserIds] = await Promise.all([
      this.deps.repo.loadCandidateEvaluationPool(existing.serviceId),
      this.deps.trustFacade
        ? this.deps.trustFacade.listBlockedCounterpartyUserIds(existing.customerId)
        : Promise.resolve(new Set<string>()),
    ]);
    const enrichedPool = await Promise.all(
      rawPool.map(async (c) => {
        const isBlocked = blockedUserIds.has(c.userId);
        const isScheduleAvailable =
          !isBlocked && c.kycStatus === 'APPROVED' && c.isAvailableForDispatch
            ? await this.deps.schedulingFacade.isTechnicianAvailableForInterval({
                technicianId: c.technicianId,
                startAtUtc: existing.preferredStartAt,
                endAtUtc: existing.preferredEndAt,
              })
            : false;
        return { ...c, isBlocked, isScheduleAvailable };
      }),
    );

    const evaluated = evaluateMatchingCandidates({
      requiredSkillKeys: service.requiredSkills.map((s) => s.skillKey),
      targetPincode: existing.pincodeSnapshot,
      targetCity: existing.citySnapshot,
      candidates: enrichedPool,
    });

    await this.deps.repo.runInTx((tx) =>
      this.deps.repo.commitSubmissionAndMatchingTx(tx, {
        repairRequestId: requestId,
        customerId: actor.userId,
        urgency: existing.urgency as 'STANDARD' | 'URGENT',
        evaluated,
        correlationId,
      }),
    );

    const updated = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.loadRequestDto(tx, requestId),
    );
    if (!updated) throw new NotFoundError('Repair request not found');
    return updated;
  }

  async cancelRequest(
    actor: ActorContext,
    requestId: string,
    input: CancelRepairRequestInput,
    correlationId: string,
  ): Promise<RepairRequestDto> {
    const existing = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.findRawRequestById(tx, requestId),
    );
    if (!existing) throw new NotFoundError('Repair request not found');
    if (existing.customerId !== actor.userId) {
      throw new ForbiddenError('FORBIDDEN_RESOURCE', 'You do not own this repair request');
    }

    assertTransition(
      'RepairRequest',
      REQUEST_TRANSITIONS,
      existing.status as RepairRequestStatus,
      'CANCELLED',
    );

    await this.deps.repo.runInTx((tx) =>
      this.deps.repo.cancelRequestTx(tx, {
        repairRequestId: requestId,
        customerId: actor.userId,
        cancelReason: input.cancelReason,
        requestId: correlationId,
      }),
    );

    const dto = await this.deps.repo.runInTx((tx) => this.deps.repo.loadRequestDto(tx, requestId));
    if (!dto) throw new NotFoundError('Repair request not found');
    return dto;
  }

  private async requireTechnicianId(actor: ActorContext): Promise<string> {
    if (!actor.roles.includes('TECHNICIAN')) {
      throw new ForbiddenError('FORBIDDEN_RESOURCE', 'Technician role required');
    }
    const summary = await this.deps.techniciansFacade.getTechnicianSummaryByUserId(actor.userId);
    if (!summary) {
      throw new NotFoundError('Technician profile not initialized');
    }
    return summary.technicianId;
  }

  async listMyOpportunities(actor: ActorContext): Promise<TechnicianOpportunityDto[]> {
    const technicianId = await this.requireTechnicianId(actor);
    return this.deps.repo.listMaskedOpportunitiesForTechnician(technicianId);
  }

  async declineOpportunity(
    actor: ActorContext,
    candidateId: string,
    input: DeclineOpportunityRequest,
  ): Promise<TechnicianOpportunityDto> {
    const technicianId = await this.requireTechnicianId(actor);
    const updated = await this.deps.repo.declineOpportunityTx(
      technicianId,
      candidateId,
      input.reasonCode,
      input.notes,
    );
    if (!updated) {
      throw new NotFoundError('Open opportunity candidate not found');
    }

    const list = await this.deps.repo.listMaskedOpportunitiesForTechnician(technicianId);
    const match = list.find((o) => o.candidateId === candidateId);
    if (!match) {
      throw new NotFoundError('Declined opportunity record unavailable');
    }
    return match;
  }
}
