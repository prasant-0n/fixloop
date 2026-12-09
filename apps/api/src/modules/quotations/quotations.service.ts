import type {
  ChangeOrderDto,
  CreateChangeOrderInput,
  CreateQuotationInput,
  QuotationDto,
  RejectQuotationInput,
  RequestRevisionInput,
  RespondChangeOrderInput,
  UpdateQuotationInput,
} from '@fixloop/contracts';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnprocessableEntityError,
  ValidationError,
} from '@fixloop/shared-kernel';
import type { ActorContext } from '../../shared/auth/auth.middleware.js';
import type { BookingsFacade } from '../bookings/bookings.facade.js';
import type { OrganizationsFacade } from '../organizations/organizations.facade.js';
import type { RequestsFacade } from '../requests/requests.facade.js';
import type { TechniciansFacade } from '../technicians/technicians.facade.js';
import { calculateChangeOrderPricing, calculateQuotationPricing } from './quotations.pricing.js';
import {
  QuotationsRepository,
  generateChangeOrderCode,
  generateQuotationCode,
} from './quotations.repository.js';

export interface QuotationsServiceDeps {
  repo: QuotationsRepository;
  requestsFacade: RequestsFacade;
  techniciansFacade: TechniciansFacade;
  organizationsFacade: OrganizationsFacade;
  bookingsFacade?: BookingsFacade;
}

export class QuotationsService {
  constructor(private readonly deps: QuotationsServiceDeps) {}

  async createQuotation(
    actor: ActorContext,
    repairRequestId: string,
    input: CreateQuotationInput,
    correlationId: string,
  ): Promise<QuotationDto> {
    const tech = await this.deps.techniciansFacade.getTechnicianSummaryByUserId(actor.userId);
    if (!tech || tech.kycStatus !== 'APPROVED') {
      throw new ForbiddenError(
        'TECHNICIAN_NOT_VERIFIED',
        'Only KYC-approved technicians can submit repair quotations',
      );
    }

    const candidate = await this.deps.repo.findTechnicianCandidateForRequest(
      repairRequestId,
      tech.technicianId,
    );
    if (!candidate || candidate.candidateStatus === 'EXCLUDED') {
      throw new ForbiddenError(
        'FORBIDDEN_RESOURCE',
        'You were not offered a matching lead for this repair request',
      );
    }

    if (!['OFFERED', 'QUOTED'].includes(candidate.candidateStatus)) {
      throw new ConflictError(
        'INVALID_STATE_TRANSITION',
        `Cannot quote on candidate in ${candidate.candidateStatus} status`,
      );
    }

    if (!['OPEN_FOR_QUOTES', 'QUOTED'].includes(candidate.requestStatus)) {
      throw new ConflictError(
        'INVALID_STATE_TRANSITION',
        `Repair request in status ${candidate.requestStatus} is not open for quotations`,
      );
    }

    const now = new Date();
    if (
      candidate.candidateStatus === 'OFFERED' &&
      candidate.expiresAt &&
      candidate.expiresAt <= now
    ) {
      throw new UnprocessableEntityError(
        'QUOTATION_EXPIRED',
        'Matching offer window has expired for this request',
      );
    }

    let version = 1;
    let parentQuotationId: string | null = null;
    if (input.parentQuotationId) {
      const parent = await this.deps.repo.runInTx((tx) =>
        this.deps.repo.findRawQuotationWithRequest(tx, input.parentQuotationId!),
      );
      if (!parent || parent.quotation.repairRequestId !== repairRequestId) {
        throw new NotFoundError('Parent quotation not found for this repair request');
      }
      if (parent.quotation.technicianId !== tech.technicianId) {
        throw new ForbiddenError('FORBIDDEN_RESOURCE', 'You can only revise your own quotations');
      }
      if (parent.quotation.status === 'ACCEPTED') {
        throw new ConflictError(
          'QUOTATION_IMMUTABLE',
          'Accepted quotations are immutable and cannot be revised',
        );
      }
      version = parent.quotation.version + 1;
      parentQuotationId = parent.quotation.id;
    }

    const validUntil = input.validUntil
      ? new Date(input.validUntil)
      : new Date(now.getTime() + input.validHours * 60 * 60_000);
    if (Number.isNaN(validUntil.getTime())) {
      throw new ValidationError('Invalid validUntil timestamp');
    }
    if (input.submitImmediately && validUntil <= now) {
      throw new ValidationError('Quotation validUntil must be in the future when submitting');
    }

    const pricing = calculateQuotationPricing({
      items: input.items,
      discountInr: input.discountInr,
      taxInr: input.taxInr,
    });

    const quotationId = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.createQuotationTx(tx, {
        code: generateQuotationCode(),
        repairRequestId,
        technicianId: tech.technicianId,
        organizationId: candidate.organizationId,
        createdByUserId: actor.userId,
        parentQuotationId,
        version,
        status: input.submitImmediately ? 'SUBMITTED' : 'DRAFT',
        visitFeeInr: pricing.visitFeeInr,
        labourSubtotalInr: pricing.labourSubtotalInr,
        partsSubtotalInr: pricing.partsSubtotalInr,
        discountInr: pricing.discountInr,
        taxInr: pricing.taxInr,
        totalInr: pricing.totalInr,
        warrantyDays: input.warrantyDays,
        warrantyTerms: input.warrantyTerms,
        scopeNotes: input.scopeNotes,
        proposedStartAt: input.proposedStartAt ? new Date(input.proposedStartAt) : null,
        proposedEndAt: input.proposedEndAt ? new Date(input.proposedEndAt) : null,
        validUntil,
        items: pricing.items,
        requestId: correlationId,
      }),
    );

    const dto = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.loadQuotationDto(tx, quotationId),
    );
    if (!dto) throw new NotFoundError('Created quotation not found');
    return dto;
  }

  async listQuotationsForRequest(
    actor: ActorContext,
    repairRequestId: string,
  ): Promise<QuotationDto[]> {
    const reqSummary = await this.deps.requestsFacade.getRepairRequestSummary(repairRequestId);
    if (!reqSummary) {
      throw new NotFoundError('Repair request not found');
    }

    if (
      reqSummary.customerId === actor.userId ||
      actor.permissions.includes('admin:dashboard:read')
    ) {
      return this.deps.repo.listQuotationsForRequest(repairRequestId);
    }

    const tech = await this.deps.techniciansFacade.getTechnicianSummaryByUserId(actor.userId);
    if (tech) {
      const candidate = await this.deps.repo.findTechnicianCandidateForRequest(
        repairRequestId,
        tech.technicianId,
      );
      if (candidate) {
        return this.deps.repo.listQuotationsForRequest(repairRequestId, tech.technicianId);
      }
    }

    throw new ForbiddenError(
      'FORBIDDEN_RESOURCE',
      'Access denied: quotations are scoped to the customer owner or offered specialist',
    );
  }

  async listMyTechnicianQuotations(actor: ActorContext): Promise<QuotationDto[]> {
    const tech = await this.deps.techniciansFacade.getTechnicianSummaryByUserId(actor.userId);
    if (!tech) {
      throw new NotFoundError('Technician profile not initialized');
    }
    return this.deps.repo.listQuotationsForTechnician(tech.technicianId);
  }

  async getQuotationById(actor: ActorContext, quotationId: string): Promise<QuotationDto> {
    const dto = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.loadQuotationDto(tx, quotationId),
    );
    if (!dto) throw new NotFoundError('Quotation not found');

    const reqSummary = await this.deps.requestsFacade.getRepairRequestSummary(dto.repairRequestId);
    const isOwner = reqSummary?.customerId === actor.userId;
    const isAuthor = dto.createdByUserId === actor.userId;
    const isAdmin = actor.permissions.includes('admin:dashboard:read');

    if (!isOwner && !isAuthor && !isAdmin) {
      if (dto.organizationId) {
        const orgCheck = await this.deps.organizationsFacade.isOrgManager(
          actor.userId,
          dto.organizationId,
        );
        if (orgCheck === 'OK') return dto;
      }
      throw new ForbiddenError('FORBIDDEN_RESOURCE', 'You cannot view this quotation');
    }

    return dto;
  }

  async updateDraftQuotation(
    actor: ActorContext,
    quotationId: string,
    input: UpdateQuotationInput,
  ): Promise<QuotationDto> {
    const existing = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.loadQuotationDto(tx, quotationId),
    );
    if (!existing) throw new NotFoundError('Quotation not found');

    if (existing.createdByUserId !== actor.userId) {
      throw new ForbiddenError('FORBIDDEN_RESOURCE', 'Only the quotation author can edit a draft');
    }

    if (existing.status === 'ACCEPTED') {
      throw new ConflictError(
        'QUOTATION_IMMUTABLE',
        'Accepted quotations are immutable and cannot be modified',
      );
    }
    if (existing.status !== 'DRAFT') {
      throw new ConflictError(
        'INVALID_STATE_TRANSITION',
        `Quotation in ${existing.status} status cannot be edited directly; submit a revision instead`,
      );
    }

    const nextItems =
      input.items ??
      existing.items.map((item) => ({
        itemType: item.itemType,
        description: item.description,
        quantity: item.quantity,
        unitPriceInr: item.unitPriceInr,
      }));

    const pricing = calculateQuotationPricing({
      items: nextItems,
      discountInr: input.discountInr ?? existing.discountInr,
      taxInr: input.taxInr ?? existing.taxInr,
    });

    await this.deps.repo.runInTx((tx) =>
      this.deps.repo.updateDraftQuotationTx(tx, {
        quotationId,
        visitFeeInr: pricing.visitFeeInr,
        labourSubtotalInr: pricing.labourSubtotalInr,
        partsSubtotalInr: pricing.partsSubtotalInr,
        discountInr: pricing.discountInr,
        taxInr: pricing.taxInr,
        totalInr: pricing.totalInr,
        warrantyDays: input.warrantyDays,
        warrantyTerms: input.warrantyTerms,
        scopeNotes: input.scopeNotes,
        validUntil: input.validUntil ? new Date(input.validUntil) : undefined,
        items: input.items ? pricing.items : undefined,
      }),
    );

    const updated = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.loadQuotationDto(tx, quotationId),
    );
    if (!updated) throw new NotFoundError('Quotation not found');
    return updated;
  }

  async submitDraftQuotation(
    actor: ActorContext,
    quotationId: string,
    correlationId: string,
  ): Promise<QuotationDto> {
    const existing = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.findRawQuotationWithRequest(tx, quotationId),
    );
    if (!existing) throw new NotFoundError('Quotation not found');
    if (existing.quotation.createdByUserId !== actor.userId) {
      throw new ForbiddenError('FORBIDDEN_RESOURCE', 'Only the quotation author can submit it');
    }

    const outcome = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.submitDraftQuotationTx(tx, {
        quotationId,
        actorUserId: actor.userId,
        requestId: correlationId,
      }),
    );

    if (outcome === 'EXPIRED') {
      throw new UnprocessableEntityError(
        'QUOTATION_EXPIRED',
        'Cannot submit a quotation whose validUntil timestamp has passed',
      );
    }
    if (outcome === 'CONFLICT') {
      throw new ConflictError(
        'INVALID_STATE_TRANSITION',
        `Quotation in ${existing.quotation.status} status cannot be submitted`,
      );
    }

    const dto = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.loadQuotationDto(tx, quotationId),
    );
    if (!dto) throw new NotFoundError('Quotation not found');
    return dto;
  }

  async acceptQuotation(
    actor: ActorContext,
    quotationId: string,
    correlationId: string,
  ): Promise<QuotationDto> {
    const precheck = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.findRawQuotationWithRequest(tx, quotationId),
    );
    if (!precheck) throw new NotFoundError('Quotation not found');
    if (precheck.customerId !== actor.userId) {
      throw new ForbiddenError(
        'FORBIDDEN_RESOURCE',
        'Only the repair request owner can accept a quotation',
      );
    }

    const outcome = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.acceptQuotationTx(tx, {
        quotationId,
        repairRequestId: precheck.quotation.repairRequestId,
        customerId: actor.userId,
        requestId: correlationId,
        onAcceptedCreateBookingTx: this.deps.bookingsFacade
          ? (innerTx, ctx) =>
              this.deps.bookingsFacade!.createBookingFromAcceptedQuoteTx(innerTx, ctx)
          : undefined,
      }),
    );

    if (outcome === 'NOT_FOUND') {
      throw new NotFoundError('Quotation not found');
    }
    if (outcome === 'EXPIRED') {
      await this.deps.repo.markQuotationExpired(quotationId);
      throw new UnprocessableEntityError(
        'QUOTATION_EXPIRED',
        'This quotation has expired and cannot be accepted',
      );
    }
    if (outcome === 'INVALID_STATE') {
      throw new ConflictError(
        'INVALID_STATE_TRANSITION',
        'Quotation is no longer in SUBMITTED state or request already has an accepted quote',
      );
    }

    const dto = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.loadQuotationDto(tx, quotationId),
    );
    if (!dto) throw new NotFoundError('Quotation not found');
    return dto;
  }

  async rejectQuotation(
    actor: ActorContext,
    quotationId: string,
    input: RejectQuotationInput,
    correlationId: string,
  ): Promise<QuotationDto> {
    const existing = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.findRawQuotationWithRequest(tx, quotationId),
    );
    if (!existing) throw new NotFoundError('Quotation not found');
    if (existing.customerId !== actor.userId) {
      throw new ForbiddenError(
        'FORBIDDEN_RESOURCE',
        'Only the repair request owner can reject a quotation',
      );
    }

    const updated = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.rejectQuotationTx(tx, {
        quotationId,
        customerId: actor.userId,
        reason: input.reason,
        requestId: correlationId,
      }),
    );

    if (!updated) {
      throw new ConflictError(
        'INVALID_STATE_TRANSITION',
        `Quotation in ${existing.quotation.status} status cannot be rejected`,
      );
    }

    const dto = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.loadQuotationDto(tx, quotationId),
    );
    if (!dto) throw new NotFoundError('Quotation not found');
    return dto;
  }

  async requestRevision(
    actor: ActorContext,
    quotationId: string,
    input: RequestRevisionInput,
    correlationId: string,
  ): Promise<QuotationDto> {
    const existing = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.findRawQuotationWithRequest(tx, quotationId),
    );
    if (!existing) throw new NotFoundError('Quotation not found');
    if (existing.customerId !== actor.userId) {
      throw new ForbiddenError(
        'FORBIDDEN_RESOURCE',
        'Only the repair request owner can request a quotation revision',
      );
    }
    if (existing.quotation.validUntil <= new Date()) {
      await this.deps.repo.markQuotationExpired(quotationId);
      throw new UnprocessableEntityError(
        'QUOTATION_EXPIRED',
        'Expired quotation cannot be revised; ask specialist for a new quote',
      );
    }

    const updated = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.requestRevisionTx(tx, {
        quotationId,
        repairRequestId: existing.quotation.repairRequestId,
        customerId: actor.userId,
        note: input.note,
        requestId: correlationId,
      }),
    );

    if (!updated) {
      throw new ConflictError(
        'INVALID_STATE_TRANSITION',
        `Quotation in ${existing.quotation.status} status cannot enter revision`,
      );
    }

    const dto = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.loadQuotationDto(tx, quotationId),
    );
    if (!dto) throw new NotFoundError('Quotation not found');
    return dto;
  }

  async proposeChangeOrder(
    actor: ActorContext,
    quotationId: string,
    input: CreateChangeOrderInput,
    correlationId: string,
  ): Promise<ChangeOrderDto> {
    const existing = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.findRawQuotationWithRequest(tx, quotationId),
    );
    if (!existing) throw new NotFoundError('Quotation not found');

    if (existing.quotation.status !== 'ACCEPTED') {
      throw new ConflictError(
        'INVALID_STATE_TRANSITION',
        'Change orders can only be proposed against an ACCEPTED quotation',
      );
    }

    let authorized = existing.quotation.createdByUserId === actor.userId;
    if (!authorized && existing.quotation.organizationId) {
      const orgCheck = await this.deps.organizationsFacade.isOrgManager(
        actor.userId,
        existing.quotation.organizationId,
      );
      authorized = orgCheck === 'OK';
    }
    if (!authorized) {
      throw new ForbiddenError(
        'FORBIDDEN_RESOURCE',
        'Only the assigned quoting specialist or organization manager can propose a change order',
      );
    }

    const now = new Date();
    const expiresAt = input.expiresAt
      ? new Date(input.expiresAt)
      : new Date(now.getTime() + input.validHours * 60 * 60_000);
    if (Number.isNaN(expiresAt.getTime())) {
      throw new ValidationError('Invalid change order expiresAt timestamp');
    }

    const pricing = calculateChangeOrderPricing({
      items: input.items,
      taxInr: input.taxInr,
    });

    const coId = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.createChangeOrderTx(tx, {
        code: generateChangeOrderCode(),
        quotationId,
        bookingId: input.bookingId ?? null,
        repairRequestId: existing.quotation.repairRequestId,
        proposedByUserId: actor.userId,
        title: input.title,
        justification: input.justification,
        additionalSubtotalInr: pricing.additionalSubtotalInr,
        additionalTaxInr: pricing.additionalTaxInr,
        additionalTotalInr: pricing.additionalTotalInr,
        expiresAt,
        items: pricing.items,
        requestId: correlationId,
      }),
    );

    const dto = await this.deps.repo.runInTx((tx) => this.deps.repo.loadChangeOrderDto(tx, coId));
    if (!dto) throw new NotFoundError('Change order not found');
    return dto;
  }

  async listChangeOrdersForQuotation(
    actor: ActorContext,
    quotationId: string,
  ): Promise<{ changeOrders: ChangeOrderDto[]; approvedAdditionalTotalInr: string }> {
    // Reuses full ownership/org/admin visibility checks on the parent quotation
    await this.getQuotationById(actor, quotationId);
    return this.deps.repo.listChangeOrdersForQuotation(quotationId);
  }

  async respondChangeOrder(
    actor: ActorContext,
    changeOrderId: string,
    input: RespondChangeOrderInput,
    correlationId: string,
  ): Promise<ChangeOrderDto> {
    const existing = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.findRawChangeOrderWithRequest(tx, changeOrderId),
    );
    if (!existing) throw new NotFoundError('Change order not found');

    if (existing.customerId !== actor.userId) {
      throw new ForbiddenError(
        'FORBIDDEN_RESOURCE',
        'Only the customer owner can approve or reject change orders',
      );
    }

    if (existing.changeOrder.status !== 'PROPOSED') {
      throw new ConflictError(
        'INVALID_STATE_TRANSITION',
        `Change order is already in ${existing.changeOrder.status} state`,
      );
    }

    if (existing.changeOrder.expiresAt <= new Date()) {
      await this.deps.repo.markChangeOrderExpired(changeOrderId);
      throw new UnprocessableEntityError(
        'CHANGE_ORDER_EXPIRED',
        'This change order has expired and cannot be approved',
      );
    }

    const updated = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.respondChangeOrderTx(tx, {
        changeOrderId,
        customerId: actor.userId,
        decision: input.decision,
        note: input.note,
        requestId: correlationId,
      }),
    );

    if (!updated) {
      throw new ConflictError('INVALID_STATE_TRANSITION', 'Change order is no longer PROPOSED');
    }

    const dto = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.loadChangeOrderDto(tx, changeOrderId),
    );
    if (!dto) throw new NotFoundError('Change order not found');
    return dto;
  }

  async runExpirySweep() {
    return this.deps.repo.expireStaleQuotesAndChangeOrders();
  }
}
