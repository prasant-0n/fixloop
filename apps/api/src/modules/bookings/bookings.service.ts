import type {
  AssignTechnicianBookingInput,
  BookingDto,
  BookingEvidenceStage,
  BookingWarrantySnapshotDto,
  CancelBookingInput,
  CreateBookingInput,
  CreateRescheduleRequestInput,
  FailServiceInput,
  ReportNoShowInput,
  RespondRescheduleInput,
  ServiceEvidenceDto,
  StartBookingJobInput,
  SubmitCompletionInput,
} from '@fixloop/contracts';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '@fixloop/shared-kernel';
import type { ActorContext } from '../../shared/auth/auth.middleware.js';
import type { FileStorageService } from '../../shared/storage/file-storage.service.js';
import type { CatalogueFacade } from '../catalogue/catalogue.facade.js';
import type { CustomersFacade } from '../customers/customers.facade.js';
import type { OrganizationsFacade } from '../organizations/organizations.facade.js';
import type { SchedulingFacade } from '../scheduling/scheduling.facade.js';
import type { TechniciansFacade } from '../technicians/technicians.facade.js';
import { BookingsRepository } from './bookings.repository.js';

export interface BookingsServiceDeps {
  repo: BookingsRepository;
  customersFacade: CustomersFacade;
  catalogueFacade: CatalogueFacade;
  organizationsFacade: OrganizationsFacade;
  techniciansFacade: TechniciansFacade;
  schedulingFacade: SchedulingFacade;
  fileStorageService: FileStorageService;
}

export class BookingsService {
  constructor(private readonly deps: BookingsServiceDeps) {}

  private async resolveViewerRights(actor: ActorContext, bookingId: string) {
    const raw = await this.deps.repo.runInTx((tx) => this.deps.repo.findBookingRaw(tx, bookingId));
    if (!raw) throw new NotFoundError('Booking not found');

    const isAdmin = actor.permissions.includes('admin:dashboard:read');
    const isCustomer = raw.customerId === actor.userId;

    const tech = actor.roles.includes('TECHNICIAN')
      ? await this.deps.techniciansFacade.getTechnicianSummaryByUserId(actor.userId)
      : null;
    const isAssignedTech = Boolean(tech && raw.assignedTechnicianId === tech.technicianId);

    let isOrgManager = false;
    if (raw.organizationId && actor.roles.includes('PROVIDER_MANAGER')) {
      const res = await this.deps.organizationsFacade.isOrgManager(
        actor.userId,
        raw.organizationId,
      );
      isOrgManager = res === 'OK';
    }

    return { raw, tech, isAdmin, isCustomer, isAssignedTech, isOrgManager };
  }

  private computeIstBounds(dateIst: string, startLocal: string, endLocal: string) {
    const startAt = this.deps.schedulingFacade.toIstUtcInstant(dateIst, startLocal);
    const endAt = this.deps.schedulingFacade.toIstUtcInstant(dateIst, endLocal);
    if (endAt <= startAt) {
      throw new ValidationError('Scheduled end time must be after start time');
    }
    if (startAt <= new Date()) {
      throw new ValidationError('Scheduled IST booking window must be in the future');
    }
    return { startAt, endAt };
  }

  async createBooking(
    actor: ActorContext,
    input: CreateBookingInput,
    correlationId: string,
  ): Promise<BookingDto> {
    if (input.mode === 'QUOTE_LED') {
      const bookingId = await this.deps.repo.runInTx(async (tx) => {
        const existing = await this.deps.repo.findBookingByQuotationId(tx, input.quotationId);
        if (existing) {
          const raw = await this.deps.repo.findBookingRaw(tx, existing.id);
          if (raw && raw.customerId !== actor.userId) {
            throw new ForbiddenError('FORBIDDEN_RESOURCE', 'You do not own this booking');
          }
          return existing.id;
        }

        const ctx = await this.deps.repo.findAcceptedQuoteCreationContext(tx, input.quotationId);
        if (!ctx) throw new NotFoundError('Quotation not found');
        if (ctx.request.customerId !== actor.userId) {
          throw new ForbiddenError('FORBIDDEN_RESOURCE', 'You do not own this quotation');
        }
        if (ctx.quotation.status !== 'ACCEPTED') {
          throw new ConflictError(
            'INVALID_STATE_TRANSITION',
            'Only an ACCEPTED quotation can create a quote-led booking',
          );
        }

        return this.deps.repo.createBookingFromQuoteTx(tx, {
          customerId: actor.userId,
          repairRequestId: ctx.request.id,
          quotationId: ctx.quotation.id,
          serviceId: ctx.request.serviceId,
          addressId: ctx.request.addressId,
          organizationId: ctx.quotation.organizationId,
          technicianId: ctx.quotation.technicianId,
          quotedTotalInr: ctx.quotation.totalInr,
          scheduledDateIst: ctx.request.preferredDateIst,
          scheduledStartLocal: ctx.request.preferredStartLocal,
          scheduledEndLocal: ctx.request.preferredEndLocal,
          scheduledStartAt: ctx.quotation.proposedStartAt ?? ctx.request.preferredStartAt,
          scheduledEndAt: ctx.quotation.proposedEndAt ?? ctx.request.preferredEndAt,
          pincodeSnapshot: ctx.request.pincodeSnapshot,
          citySnapshot: ctx.request.citySnapshot,
          streetLineSnapshot: ctx.request.streetLineSnapshot,
          requestId: correlationId,
        });
      });

      const dto = await this.deps.repo.runInTx((tx) =>
        this.deps.repo.loadBookingDto(tx, bookingId, { isCustomerOrAdmin: true }),
      );
      if (!dto) throw new NotFoundError('Booking not found');
      return dto;
    }

    // FIXED_PRICE direct booking path
    const address = await this.deps.customersFacade.getOwnedAddress(actor.userId, input.addressId);
    if (!address) {
      throw new ForbiddenError(
        'FORBIDDEN_RESOURCE',
        'Service address not found or does not belong to you',
      );
    }

    const fixedPrice = await this.deps.catalogueFacade.getFixedPriceAmountInr(
      input.serviceId,
      input.organizationId,
    );
    if (!fixedPrice) {
      throw new ValidationError(
        'Selected catalog service does not support direct fixed-price booking',
      );
    }

    let preassignedTechId: string | null = null;
    if (input.technicianId) {
      const techSummary = await this.deps.techniciansFacade.getApprovedTechnicianByCodeOrId(
        input.technicianId,
      );
      if (!techSummary || !techSummary.isAvailableForDispatch) {
        throw new ValidationError(
          'Selected technician is not KYC-approved and active for dispatch',
        );
      }
      preassignedTechId = techSummary.technicianId;
    }

    const { startAt, endAt } = this.computeIstBounds(
      input.scheduledDateIst,
      input.scheduledStartLocal,
      input.scheduledEndLocal,
    );

    const bookingId = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.createFixedPriceBookingTx(tx, {
        customerId: actor.userId,
        serviceId: input.serviceId,
        addressId: address.id,
        organizationId: input.organizationId ?? null,
        technicianId: preassignedTechId,
        quotedTotalInr: fixedPrice,
        scheduledDateIst: input.scheduledDateIst,
        scheduledStartLocal: input.scheduledStartLocal,
        scheduledEndLocal: input.scheduledEndLocal,
        scheduledStartAt: startAt,
        scheduledEndAt: endAt,
        pincodeSnapshot: address.pincode,
        citySnapshot: address.city,
        streetLineSnapshot: address.streetLine1,
        requestId: correlationId,
      }),
    );

    const dto = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.loadBookingDto(tx, bookingId, { isCustomerOrAdmin: true }),
    );
    if (!dto) throw new NotFoundError('Created booking not found');
    return dto;
  }

  async listMyBookings(actor: ActorContext): Promise<BookingDto[]> {
    const isAdmin = actor.permissions.includes('admin:dashboard:read');
    const tech = actor.roles.includes('TECHNICIAN')
      ? await this.deps.techniciansFacade.getTechnicianSummaryByUserId(actor.userId)
      : null;
    const orgIds = actor.roles.includes('PROVIDER_MANAGER')
      ? await this.deps.organizationsFacade.listManagedOrganizationIds(actor.userId)
      : [];

    return this.deps.repo.listBookingsForActor({
      userId: actor.userId,
      technicianId: tech?.technicianId ?? null,
      organizationIds: orgIds,
      isAdmin,
    });
  }

  async getBookingById(actor: ActorContext, bookingId: string): Promise<BookingDto> {
    const access = await this.resolveViewerRights(actor, bookingId);
    if (!access.isAdmin && !access.isCustomer && !access.isAssignedTech && !access.isOrgManager) {
      throw new ForbiddenError('FORBIDDEN_RESOURCE', 'You are not authorized to view this booking');
    }

    const dto = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.loadBookingDto(tx, bookingId, {
        isCustomerOrAdmin: access.isCustomer || access.isAdmin,
      }),
    );
    if (!dto) throw new NotFoundError('Booking not found');
    return dto;
  }

  async acceptBooking(
    actor: ActorContext,
    bookingId: string,
    correlationId: string,
    options?: { simulateFailureBeforeCommit?: boolean },
  ): Promise<BookingDto> {
    const raw = await this.deps.repo.runInTx((tx) => this.deps.repo.findBookingRaw(tx, bookingId));
    if (!raw) throw new NotFoundError('Booking not found');

    const tech = await this.deps.techniciansFacade.getTechnicianSummaryByUserId(actor.userId);
    if (!tech || tech.kycStatus !== 'APPROVED' || !tech.isAvailableForDispatch) {
      throw new ForbiddenError(
        'TECHNICIAN_NOT_VERIFIED',
        'Only KYC-approved active technicians can accept bookings',
      );
    }

    if (raw.organizationId) {
      const isMember = await this.deps.organizationsFacade.isActiveOrgMember(
        raw.organizationId,
        actor.userId,
      );
      if (!isMember) {
        throw new ForbiddenError(
          'TENANT_SCOPE_VIOLATION',
          'Booking belongs to a different provider organization',
        );
      }
    }

    await this.deps.repo.runInTx((tx) =>
      this.deps.repo.acceptOrAssignBookingTx(tx, {
        bookingId,
        targetTechnicianId: tech.technicianId,
        actorUserId: actor.userId,
        actorRole: 'TECHNICIAN',
        requestId: correlationId,
        simulateFailureBeforeCommit: options?.simulateFailureBeforeCommit,
      }),
    );

    const dto = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.loadBookingDto(tx, bookingId, { isCustomerOrAdmin: false }),
    );
    if (!dto) throw new NotFoundError('Booking not found');
    return dto;
  }

  async assignTechnician(
    actor: ActorContext,
    bookingId: string,
    input: AssignTechnicianBookingInput,
    correlationId: string,
  ): Promise<BookingDto> {
    const raw = await this.deps.repo.runInTx((tx) => this.deps.repo.findBookingRaw(tx, bookingId));
    if (!raw) throw new NotFoundError('Booking not found');

    if (!raw.organizationId) {
      throw new ForbiddenError(
        'FORBIDDEN_RESOURCE',
        'Staff dispatch assignment applies only to organization-owned bookings',
      );
    }

    const orgAuth = await this.deps.organizationsFacade.isOrgManager(
      actor.userId,
      raw.organizationId,
    );
    if (orgAuth !== 'OK') {
      throw new ForbiddenError(
        'TENANT_SCOPE_VIOLATION',
        'Only active organization managers can assign staff to this booking',
      );
    }

    const targetTech = await this.deps.techniciansFacade.getApprovedTechnicianByCodeOrId(
      input.technicianId,
    );
    if (!targetTech || !targetTech.isAvailableForDispatch) {
      throw new ValidationError('Selected staff technician is not KYC-approved and active');
    }

    const memberOk = await this.deps.organizationsFacade.isActiveOrgMember(
      raw.organizationId,
      targetTech.userId,
    );
    if (!memberOk) {
      throw new ForbiddenError(
        'TENANT_SCOPE_VIOLATION',
        'Target technician is not an active member of this organization',
      );
    }

    await this.deps.repo.runInTx((tx) =>
      this.deps.repo.acceptOrAssignBookingTx(tx, {
        bookingId,
        targetTechnicianId: targetTech.technicianId,
        actorUserId: actor.userId,
        actorRole: 'PROVIDER_MANAGER',
        requestId: correlationId,
      }),
    );

    const dto = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.loadBookingDto(tx, bookingId, { isCustomerOrAdmin: false }),
    );
    if (!dto) throw new NotFoundError('Booking not found');
    return dto;
  }

  async createRescheduleRequest(
    actor: ActorContext,
    bookingId: string,
    input: CreateRescheduleRequestInput,
    correlationId: string,
  ): Promise<BookingDto> {
    const access = await this.resolveViewerRights(actor, bookingId);
    if (!access.isCustomer && !access.isAssignedTech && !access.isOrgManager) {
      throw new ForbiddenError('FORBIDDEN_RESOURCE', 'Only booking participants can reschedule');
    }
    if (!['PENDING_ACCEPTANCE', 'CONFIRMED'].includes(access.raw.status)) {
      throw new ConflictError(
        'INVALID_STATE_TRANSITION',
        `Bookings in ${access.raw.status} status cannot be rescheduled`,
      );
    }

    const { startAt, endAt } = this.computeIstBounds(
      input.proposedDateIst,
      input.proposedStartLocal,
      input.proposedEndLocal,
    );

    const roleLabel = access.isCustomer
      ? 'CUSTOMER'
      : access.isOrgManager
        ? 'PROVIDER_MANAGER'
        : 'TECHNICIAN';

    await this.deps.repo.runInTx((tx) =>
      this.deps.repo.createRescheduleRequestTx(tx, {
        bookingId,
        requestedByUserId: actor.userId,
        requestedByRole: roleLabel,
        proposedDateIst: input.proposedDateIst,
        proposedStartLocal: input.proposedStartLocal,
        proposedEndLocal: input.proposedEndLocal,
        proposedStartAt: startAt,
        proposedEndAt: endAt,
        reason: input.reason,
        requestId: correlationId,
      }),
    );

    return this.getBookingById(actor, bookingId);
  }

  async respondRescheduleRequest(
    actor: ActorContext,
    rescheduleId: string,
    input: RespondRescheduleInput,
    correlationId: string,
  ): Promise<BookingDto> {
    // Allow opposing party (customer if tech requested; tech/org manager if customer requested)
    const bookingId = await this.deps.repo.runInTx(async (tx) => {
      const [r] = await tx
        .select()
        .from((await import('../../shared/db/schema/index.js')).bookingRescheduleRequests)
        .where(
          (await import('drizzle-orm')).eq(
            (await import('../../shared/db/schema/index.js')).bookingRescheduleRequests.id,
            rescheduleId,
          ),
        )
        .limit(1);
      if (!r) throw new NotFoundError('Reschedule request not found');

      const raw = await this.deps.repo.findBookingRaw(tx, r.bookingId);
      if (!raw) throw new NotFoundError('Booking not found');

      if (r.requestedByUserId === actor.userId) {
        throw new ForbiddenError(
          'FORBIDDEN_RESOURCE',
          'Reschedule counterparty must approve or decline your proposal',
        );
      }

      const tech = await this.deps.techniciansFacade.getTechnicianSummaryByUserId(actor.userId);
      const isParticipant =
        raw.customerId === actor.userId ||
        (tech && raw.assignedTechnicianId === tech.technicianId) ||
        (raw.organizationId
          ? (await this.deps.organizationsFacade.isOrgManager(actor.userId, raw.organizationId)) ===
            'OK'
          : false);
      if (!isParticipant) {
        throw new ForbiddenError('FORBIDDEN_RESOURCE', 'You cannot respond to this reschedule');
      }

      const roleLabel =
        raw.customerId === actor.userId
          ? 'CUSTOMER'
          : tech && raw.assignedTechnicianId === tech.technicianId
            ? 'TECHNICIAN'
            : 'PROVIDER_MANAGER';

      return this.deps.repo.respondRescheduleTx(tx, {
        rescheduleId,
        actorUserId: actor.userId,
        actorRole: roleLabel,
        decision: input.decision,
        requestId: correlationId,
      });
    });

    return this.getBookingById(actor, bookingId);
  }

  async cancelBooking(
    actor: ActorContext,
    bookingId: string,
    input: CancelBookingInput,
    correlationId: string,
  ): Promise<BookingDto> {
    const access = await this.resolveViewerRights(actor, bookingId);
    if (!access.isAdmin && !access.isCustomer && !access.isAssignedTech && !access.isOrgManager) {
      throw new ForbiddenError('FORBIDDEN_RESOURCE', 'You are not authorized to cancel booking');
    }

    const actorRole = access.isAdmin
      ? 'ADMIN'
      : access.isCustomer
        ? 'CUSTOMER'
        : access.isOrgManager
          ? 'PROVIDER_MANAGER'
          : 'TECHNICIAN';

    await this.deps.repo.runInTx((tx) =>
      this.deps.repo.cancelBookingTx(tx, {
        bookingId,
        actorUserId: actor.userId,
        actorRole,
        reasonCode: input.reasonCode,
        notes: input.notes,
        requestId: correlationId,
      }),
    );

    return this.getBookingById(actor, bookingId);
  }

  async startJob(
    actor: ActorContext,
    bookingId: string,
    input: StartBookingJobInput,
    correlationId: string,
  ): Promise<BookingDto> {
    const access = await this.resolveViewerRights(actor, bookingId);
    if (!access.isAssignedTech) {
      throw new ForbiddenError(
        'FORBIDDEN_RESOURCE',
        'Only the exclusively assigned technician can start job execution',
      );
    }

    await this.deps.repo.runInTx((tx) =>
      this.deps.repo.startJobTx(tx, {
        bookingId,
        actorUserId: actor.userId,
        otp: input.otp,
        requestId: correlationId,
      }),
    );

    return this.getBookingById(actor, bookingId);
  }

  async uploadEvidence(
    actor: ActorContext,
    bookingId: string,
    stage: BookingEvidenceStage,
    caption: string | undefined,
    file: Express.Multer.File | undefined,
  ): Promise<ServiceEvidenceDto> {
    const access = await this.resolveViewerRights(actor, bookingId);
    if (!access.isAssignedTech && !access.isCustomer) {
      throw new ForbiddenError(
        'FORBIDDEN_RESOURCE',
        'Only assigned technician or customer can upload booking evidence',
      );
    }
    if (!['CONFIRMED', 'IN_PROGRESS', 'COMPLETION_PENDING'].includes(access.raw.status)) {
      throw new ConflictError(
        'INVALID_STATE_TRANSITION',
        `Cannot upload evidence when booking is ${access.raw.status}`,
      );
    }
    if (!file) {
      throw new ValidationError('Evidence image file is required in multipart field "file"');
    }

    const stored = await this.deps.fileStorageService.storeValidatedUpload({
      buffer: file.buffer,
      originalFilename: file.originalname,
      claimedMimeType: file.mimetype,
      allowedKinds: ['PNG', 'JPEG', 'WEBP'],
      accessScope: 'SERVICE_EVIDENCE',
      uploadedByUserId: actor.userId,
      ownerUserId: access.raw.customerId,
      organizationId: access.raw.organizationId,
      stripMetadata: true,
    });

    const evId = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.insertServiceEvidenceTx(tx, {
        bookingId,
        fileId: stored.id,
        uploadedByUserId: actor.userId,
        stage,
        caption,
      }),
    );

    return {
      id: evId,
      fileId: stored.id,
      evidenceStage: stage,
      caption: caption ?? null,
      originalFilename: stored.originalFilename,
      mimeType: stored.mimeType,
      byteSize: stored.byteSize,
      downloadPath: stored.downloadPath,
      createdAt: stored.createdAt.toISOString(),
    };
  }

  async submitCompletion(
    actor: ActorContext,
    bookingId: string,
    input: SubmitCompletionInput,
    correlationId: string,
  ): Promise<BookingDto> {
    const access = await this.resolveViewerRights(actor, bookingId);
    if (!access.isAssignedTech) {
      throw new ForbiddenError(
        'FORBIDDEN_RESOURCE',
        'Only the exclusively assigned technician can submit job completion',
      );
    }

    await this.deps.repo.runInTx((tx) =>
      this.deps.repo.submitCompletionTx(tx, {
        bookingId,
        actorUserId: actor.userId,
        summary: input.summary,
        requestId: correlationId,
      }),
    );

    return this.getBookingById(actor, bookingId);
  }

  async confirmCompletion(
    actor: ActorContext,
    bookingId: string,
    correlationId: string,
  ): Promise<BookingDto> {
    const access = await this.resolveViewerRights(actor, bookingId);
    if (!access.isCustomer && !access.isAdmin) {
      throw new ForbiddenError(
        'FORBIDDEN_RESOURCE',
        'Only the booking customer can confirm job completion',
      );
    }

    await this.deps.repo.runInTx((tx) =>
      this.deps.repo.confirmCompletionTx(tx, {
        bookingId,
        customerId: access.raw.customerId,
        requestId: correlationId,
      }),
    );

    return this.getBookingById(actor, bookingId);
  }

  async reportNoShow(
    actor: ActorContext,
    bookingId: string,
    input: ReportNoShowInput,
    correlationId: string,
  ): Promise<BookingDto> {
    const access = await this.resolveViewerRights(actor, bookingId);
    if (!access.isCustomer && !access.isAssignedTech && !access.isAdmin) {
      throw new ForbiddenError('FORBIDDEN_RESOURCE', 'Unauthorized to report no-show');
    }

    const actorRole = access.isAdmin ? 'ADMIN' : access.isCustomer ? 'CUSTOMER' : 'TECHNICIAN';
    await this.deps.repo.runInTx((tx) =>
      this.deps.repo.reportNoShowTx(tx, {
        bookingId,
        reportedByUserId: actor.userId,
        actorRole,
        noShowParty: input.noShowParty,
        reasonCode: input.reasonCode,
        notes: input.notes,
        requestId: correlationId,
      }),
    );

    return this.getBookingById(actor, bookingId);
  }

  async failService(
    actor: ActorContext,
    bookingId: string,
    input: FailServiceInput,
    correlationId: string,
  ): Promise<BookingDto> {
    const access = await this.resolveViewerRights(actor, bookingId);
    if (!access.isAssignedTech) {
      throw new ForbiddenError(
        'FORBIDDEN_RESOURCE',
        'Only the assigned technician can mark a job FAILED_SERVICE',
      );
    }

    await this.deps.repo.runInTx((tx) =>
      this.deps.repo.failServiceTx(tx, {
        bookingId,
        actorUserId: actor.userId,
        reasonCode: input.reasonCode,
        notes: input.notes,
        requestId: correlationId,
      }),
    );

    return this.getBookingById(actor, bookingId);
  }

  async getWarranty(actor: ActorContext, bookingId: string): Promise<BookingWarrantySnapshotDto> {
    const access = await this.resolveViewerRights(actor, bookingId);
    if (!access.isCustomer && !access.isAssignedTech && !access.isOrgManager && !access.isAdmin) {
      throw new ForbiddenError('FORBIDDEN_RESOURCE', 'Unauthorized to inspect booking warranty');
    }
    const w = await this.deps.repo.getWarrantyByBookingId(bookingId);
    if (!w) throw new NotFoundError('Warranty snapshot has not been issued for this booking');
    return w;
  }
}
