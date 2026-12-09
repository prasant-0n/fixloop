import type {
  AddDisputeMessageInput,
  AddSupportMessageInput,
  CreateDisputeInput,
  CreateReportInput,
  CreateReviewInput,
  CreateSupportTicketInput,
  CreateUserBlockInput,
  DecideReportInput,
  DisputeDto,
  DisputeEvidenceDto,
  ModerateReviewInput,
  RespondReviewInput,
  ReviewDto,
  SupportTicketDto,
  TechnicianReviewsSummaryDto,
  TransitionDisputeInput,
  UpdateReviewInput,
  UpdateSupportTicketInput,
  UserBlockDto,
  UserReportDto,
} from '@fixloop/contracts';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '@fixloop/shared-kernel';
import type { ActorContext } from '../../shared/auth/auth.middleware.js';
import type { FileStorageService } from '../../shared/storage/file-storage.service.js';
import type { BookingsFacade } from '../bookings/bookings.facade.js';
import type { IamFacade } from '../iam/iam.facade.js';
import type { OrganizationsFacade } from '../organizations/organizations.facade.js';
import type { TechniciansFacade } from '../technicians/technicians.facade.js';
import { TrustRepository } from './trust.repository.js';
import {
  assertDisputeBookingEligible,
  assertDisputeTransitionAllowed,
  assertReviewEligible,
  assertSupportTicketTransitionAllowed,
} from './trust.state.js';

export interface TrustServiceDeps {
  repo: TrustRepository;
  bookingsFacade: BookingsFacade;
  techniciansFacade: TechniciansFacade;
  organizationsFacade: OrganizationsFacade;
  iamFacade: IamFacade;
  fileStorageService: FileStorageService;
}

export class TrustService {
  constructor(private readonly deps: TrustServiceDeps) {}

  private hasStaffAccess(actor: ActorContext): boolean {
    return actor.permissions.includes('dispute:resolve');
  }

  private primaryRoleLabel(actor: ActorContext): string {
    return actor.roles[0] ?? 'USER';
  }

  private async resolveBookingParticipantRights(actor: ActorContext, bookingId: string) {
    const booking = await this.deps.bookingsFacade.getBookingSummary(bookingId);
    if (!booking) throw new NotFoundError('Booking not found');

    const isStaff = this.hasStaffAccess(actor);
    const isCustomer = booking.customerId === actor.userId;

    const tech = actor.roles.includes('TECHNICIAN')
      ? await this.deps.techniciansFacade.getTechnicianSummaryByUserId(actor.userId)
      : null;
    const isAssignedTech = Boolean(tech && booking.assignedTechnicianId === tech.technicianId);

    let isOrgManager = false;
    if (booking.organizationId && actor.roles.includes('PROVIDER_MANAGER')) {
      const check = await this.deps.organizationsFacade.isOrgManager(
        actor.userId,
        booking.organizationId,
      );
      isOrgManager = check === 'OK';
    }

    return { booking, isStaff, isCustomer, isAssignedTech, isOrgManager };
  }

  // ── Reviews ──

  async createReview(
    actor: ActorContext,
    bookingId: string,
    input: CreateReviewInput,
    correlationId: string,
  ): Promise<ReviewDto> {
    const access = await this.resolveBookingParticipantRights(actor, bookingId);
    if (!access.isCustomer) {
      throw new ForbiddenError(
        'FORBIDDEN_RESOURCE',
        'Only the booking customer can submit a post-completion review',
      );
    }

    assertReviewEligible(access.booking.status);

    const reviewId = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.createReviewTx(tx, {
        bookingId,
        customerId: actor.userId,
        technicianId: access.booking.assignedTechnicianId,
        organizationId: access.booking.organizationId,
        rating: input.rating,
        title: input.title,
        comment: input.comment,
        requestId: correlationId,
      }),
    );

    const dto = await this.deps.repo.runInTx((tx) => this.deps.repo.loadReviewDto(tx, reviewId));
    if (!dto) throw new NotFoundError('Review not found');
    return dto;
  }

  async getBookingReview(actor: ActorContext, bookingId: string): Promise<ReviewDto> {
    const access = await this.resolveBookingParticipantRights(actor, bookingId);
    if (!access.isCustomer && !access.isAssignedTech && !access.isOrgManager && !access.isStaff) {
      throw new ForbiddenError('FORBIDDEN_RESOURCE', 'You cannot access this booking review');
    }

    const dto = await this.deps.repo.runInTx(async (tx) => {
      const row = await this.deps.repo.findReviewRowByBookingId(tx, bookingId);
      if (!row) return null;
      return this.deps.repo.loadReviewDto(tx, row.id);
    });
    if (!dto) throw new NotFoundError('No review has been submitted for this booking');
    return dto;
  }

  async updateReview(
    actor: ActorContext,
    reviewId: string,
    input: UpdateReviewInput,
  ): Promise<ReviewDto> {
    const row = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.findReviewRowById(tx, reviewId),
    );
    if (!row) throw new NotFoundError('Review not found');
    if (row.customerId !== actor.userId) {
      throw new ForbiddenError('FORBIDDEN_RESOURCE', 'Only the author can edit this review');
    }
    if (new Date() > row.editableUntil) {
      throw new ConflictError('EDIT_WINDOW_EXPIRED', 'The 7-day review edit window has closed');
    }
    if (input.rating === undefined && input.title === undefined && input.comment === undefined) {
      throw new ValidationError('At least one field (rating, title, or comment) must be provided');
    }

    await this.deps.repo.runInTx((tx) =>
      this.deps.repo.updateReviewTx(tx, {
        reviewId,
        rating: input.rating,
        title: input.title,
        comment: input.comment,
      }),
    );

    const dto = await this.deps.repo.runInTx((tx) => this.deps.repo.loadReviewDto(tx, reviewId));
    if (!dto) throw new NotFoundError('Review not found');
    return dto;
  }

  async respondToReview(
    actor: ActorContext,
    reviewId: string,
    input: RespondReviewInput,
  ): Promise<ReviewDto> {
    const row = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.findReviewRowById(tx, reviewId),
    );
    if (!row) throw new NotFoundError('Review not found');

    const access = await this.resolveBookingParticipantRights(actor, row.bookingId);
    if (!access.isAssignedTech && !access.isOrgManager) {
      throw new ForbiddenError(
        'FORBIDDEN_RESOURCE',
        'Only the assigned technician or owning provider manager can reply to this review',
      );
    }

    await this.deps.repo.runInTx((tx) =>
      this.deps.repo.addReviewResponseTx(tx, {
        reviewId,
        responderUserId: actor.userId,
        response: input.response,
      }),
    );

    const dto = await this.deps.repo.runInTx((tx) => this.deps.repo.loadReviewDto(tx, reviewId));
    if (!dto) throw new NotFoundError('Review not found');
    return dto;
  }

  async moderateReview(
    actor: ActorContext,
    reviewId: string,
    input: ModerateReviewInput,
    correlationId: string,
  ): Promise<ReviewDto> {
    if (!this.hasStaffAccess(actor)) {
      throw new ForbiddenError('FORBIDDEN_PERMISSION', 'Moderation permission required');
    }

    await this.deps.repo.runInTx((tx) =>
      this.deps.repo.moderateReviewTx(tx, {
        reviewId,
        moderatorUserId: actor.userId,
        moderatorRole: this.primaryRoleLabel(actor),
        input,
        requestId: correlationId,
      }),
    );

    const dto = await this.deps.repo.runInTx((tx) => this.deps.repo.loadReviewDto(tx, reviewId));
    if (!dto) throw new NotFoundError('Review not found');
    return dto;
  }

  async getPublicTechnicianReviews(
    technicianIdOrCode: string,
  ): Promise<TechnicianReviewsSummaryDto> {
    return this.deps.repo.runInTx((tx) =>
      this.deps.repo.listPublicReviewsForTechnician(tx, technicianIdOrCode),
    );
  }

  // ── Disputes ──

  async openDispute(
    actor: ActorContext,
    bookingId: string,
    input: CreateDisputeInput,
    correlationId: string,
  ): Promise<DisputeDto> {
    const access = await this.resolveBookingParticipantRights(actor, bookingId);
    if (!access.isCustomer && !access.isAssignedTech && !access.isOrgManager && !access.isStaff) {
      throw new ForbiddenError(
        'FORBIDDEN_RESOURCE',
        'Only booking participants can open a dispute on this booking',
      );
    }

    assertDisputeBookingEligible(access.booking.status);

    const disputeId = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.createDisputeTx(tx, {
        bookingId,
        openedByUserId: actor.userId,
        openedByRole: this.primaryRoleLabel(actor),
        category: input.category,
        title: input.title,
        description: input.description,
        requestId: correlationId,
      }),
    );

    const dto = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.loadDisputeDto(tx, disputeId, {
        includeInternalNotes: this.hasStaffAccess(actor),
      }),
    );
    if (!dto) throw new NotFoundError('Dispute not found');
    return dto;
  }

  async listDisputes(actor: ActorContext, bookingId?: string): Promise<DisputeDto[]> {
    const isStaff = this.hasStaffAccess(actor);
    const tech =
      !isStaff && actor.roles.includes('TECHNICIAN')
        ? await this.deps.techniciansFacade.getTechnicianSummaryByUserId(actor.userId)
        : null;
    const managedOrgIds =
      !isStaff && actor.roles.includes('PROVIDER_MANAGER')
        ? await this.deps.organizationsFacade.listManagedOrganizationIds(actor.userId)
        : [];

    return this.deps.repo.runInTx((tx) =>
      this.deps.repo.listDisputesForActor(tx, {
        isStaff,
        userId: actor.userId,
        technicianId: tech?.technicianId ?? null,
        managedOrgIds,
        bookingId,
      }),
    );
  }

  async getDisputeById(actor: ActorContext, disputeId: string): Promise<DisputeDto> {
    const row = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.findDisputeRowById(tx, disputeId),
    );
    if (!row) throw new NotFoundError('Dispute not found');

    const access = await this.resolveBookingParticipantRights(actor, row.bookingId);
    if (
      !access.isStaff &&
      row.openedByUserId !== actor.userId &&
      !access.isCustomer &&
      !access.isAssignedTech &&
      !access.isOrgManager
    ) {
      throw new ForbiddenError('FORBIDDEN_RESOURCE', 'You are not authorized to view this dispute');
    }

    const dto = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.loadDisputeDto(tx, disputeId, {
        includeInternalNotes: access.isStaff,
      }),
    );
    if (!dto) throw new NotFoundError('Dispute not found');
    return dto;
  }

  async addDisputeEvidence(
    actor: ActorContext,
    disputeId: string,
    params: {
      evidenceType?: string;
      caption?: string;
      file?: Express.Multer.File;
    },
  ): Promise<DisputeEvidenceDto> {
    const row = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.findDisputeRowById(tx, disputeId),
    );
    if (!row) throw new NotFoundError('Dispute not found');

    const access = await this.resolveBookingParticipantRights(actor, row.bookingId);
    if (
      !access.isStaff &&
      row.openedByUserId !== actor.userId &&
      !access.isCustomer &&
      !access.isAssignedTech &&
      !access.isOrgManager
    ) {
      throw new ForbiddenError(
        'FORBIDDEN_RESOURCE',
        'Only dispute participants or staff can upload dispute evidence',
      );
    }

    const caption = params.caption?.trim() || 'Supporting dispute evidence';
    let fileId: string | null = null;
    let evidenceType: 'PHOTO' | 'DOCUMENT' | 'STATEMENT' = 'STATEMENT';

    if (params.file) {
      const isPdf = params.file.mimetype === 'application/pdf';
      evidenceType = params.evidenceType === 'DOCUMENT' || isPdf ? 'DOCUMENT' : 'PHOTO';

      const stored = await this.deps.fileStorageService.storeValidatedUpload({
        buffer: params.file.buffer,
        originalFilename: params.file.originalname,
        claimedMimeType: params.file.mimetype,
        allowedKinds: ['PNG', 'JPEG', 'WEBP', 'PDF'],
        accessScope: 'DISPUTE_EVIDENCE',
        uploadedByUserId: actor.userId,
        ownerUserId: access.booking.customerId,
        organizationId: access.booking.organizationId,
        stripMetadata: !isPdf,
      });
      fileId = stored.id;
    } else if (!params.caption || params.caption.trim().length < 5) {
      throw new ValidationError(
        'Either a valid evidence file or a caption statement of at least 5 characters is required',
      );
    }

    const evId = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.addDisputeEvidenceTx(tx, {
        disputeId,
        uploadedByUserId: actor.userId,
        actorRole: this.primaryRoleLabel(actor),
        fileId,
        evidenceType,
        caption,
      }),
    );

    const dto = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.loadDisputeDto(tx, disputeId, {
        includeInternalNotes: access.isStaff,
      }),
    );
    const created = dto?.evidence.find((e) => e.id === evId);
    if (!created) throw new NotFoundError('Dispute evidence not found');
    return created;
  }

  async addDisputeMessage(
    actor: ActorContext,
    disputeId: string,
    input: AddDisputeMessageInput,
  ): Promise<DisputeDto> {
    const row = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.findDisputeRowById(tx, disputeId),
    );
    if (!row) throw new NotFoundError('Dispute not found');

    const access = await this.resolveBookingParticipantRights(actor, row.bookingId);
    if (
      !access.isStaff &&
      row.openedByUserId !== actor.userId &&
      !access.isCustomer &&
      !access.isAssignedTech &&
      !access.isOrgManager
    ) {
      throw new ForbiddenError('FORBIDDEN_RESOURCE', 'You cannot comment on this dispute');
    }

    if (input.visibility === 'INTERNAL_NOTE' && !access.isStaff) {
      throw new ForbiddenError(
        'FORBIDDEN_PERMISSION',
        'Only support, moderation, or admin staff may add internal notes',
      );
    }

    await this.deps.repo.runInTx((tx) =>
      this.deps.repo.addDisputeMessageTx(tx, {
        disputeId,
        actorUserId: actor.userId,
        actorRole: this.primaryRoleLabel(actor),
        visibility: input.visibility,
        message: input.message,
      }),
    );

    const dto = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.loadDisputeDto(tx, disputeId, {
        includeInternalNotes: access.isStaff,
      }),
    );
    if (!dto) throw new NotFoundError('Dispute not found');
    return dto;
  }

  async transitionDispute(
    actor: ActorContext,
    disputeId: string,
    input: TransitionDisputeInput,
    correlationId: string,
  ): Promise<DisputeDto> {
    if (!this.hasStaffAccess(actor)) {
      throw new ForbiddenError('FORBIDDEN_PERMISSION', 'dispute:resolve permission required');
    }

    const current = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.findDisputeRowById(tx, disputeId),
    );
    if (!current) throw new NotFoundError('Dispute not found');

    assertDisputeTransitionAllowed(
      current.status as TransitionDisputeInput['status'],
      input.status,
    );

    await this.deps.repo.runInTx((tx) =>
      this.deps.repo.transitionDisputeTx(tx, {
        disputeId,
        actorUserId: actor.userId,
        actorRole: this.primaryRoleLabel(actor),
        toStatus: input.status,
        reason: input.reason,
        resolutionOutcome: input.resolutionOutcome,
        assignStaffId: input.assignStaffId,
        requestId: correlationId,
      }),
    );

    const dto = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.loadDisputeDto(tx, disputeId, { includeInternalNotes: true }),
    );
    if (!dto) throw new NotFoundError('Dispute not found');
    return dto;
  }

  // ── Support Tickets ──

  async createSupportTicket(
    actor: ActorContext,
    input: CreateSupportTicketInput,
    correlationId: string,
  ): Promise<SupportTicketDto> {
    if (input.linkedBookingId) {
      const access = await this.resolveBookingParticipantRights(actor, input.linkedBookingId);
      if (!access.isStaff && !access.isCustomer && !access.isAssignedTech && !access.isOrgManager) {
        throw new ForbiddenError('FORBIDDEN_RESOURCE', 'Cannot link a booking you do not access');
      }
    }

    const ticketId = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.createSupportTicketTx(tx, {
        requesterUserId: actor.userId,
        requesterRole: this.primaryRoleLabel(actor),
        category: input.category,
        priority: input.priority,
        subject: input.subject,
        description: input.description,
        linkedBookingId: input.linkedBookingId,
        linkedRepairRequestId: input.linkedRepairRequestId,
        linkedDisputeId: input.linkedDisputeId,
        requestId: correlationId,
      }),
    );

    const dto = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.loadSupportTicketDto(tx, ticketId, {
        includeInternalNotes: this.hasStaffAccess(actor),
      }),
    );
    if (!dto) throw new NotFoundError('Support ticket not found');
    return dto;
  }

  async listSupportTickets(actor: ActorContext, staffQueue = false): Promise<SupportTicketDto[]> {
    const isStaff = this.hasStaffAccess(actor);
    if (staffQueue && !isStaff) {
      throw new ForbiddenError('FORBIDDEN_PERMISSION', 'Staff support queue permission required');
    }

    return this.deps.repo.runInTx((tx) =>
      this.deps.repo.listSupportTicketsForActor(tx, {
        isStaff: staffQueue ? true : isStaff,
        userId: actor.userId,
      }),
    );
  }

  async getSupportTicketById(actor: ActorContext, ticketId: string): Promise<SupportTicketDto> {
    const row = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.findSupportTicketRowById(tx, ticketId),
    );
    if (!row) throw new NotFoundError('Support ticket not found');

    const isStaff = this.hasStaffAccess(actor);
    if (!isStaff && row.requesterUserId !== actor.userId) {
      throw new ForbiddenError(
        'FORBIDDEN_RESOURCE',
        'You are not authorized to view this support ticket',
      );
    }

    const dto = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.loadSupportTicketDto(tx, ticketId, {
        includeInternalNotes: isStaff,
      }),
    );
    if (!dto) throw new NotFoundError('Support ticket not found');
    return dto;
  }

  async addSupportMessage(
    actor: ActorContext,
    ticketId: string,
    input: AddSupportMessageInput,
    correlationId: string,
  ): Promise<SupportTicketDto> {
    const row = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.findSupportTicketRowById(tx, ticketId),
    );
    if (!row) throw new NotFoundError('Support ticket not found');

    const isStaff = this.hasStaffAccess(actor);
    if (!isStaff && row.requesterUserId !== actor.userId) {
      throw new ForbiddenError(
        'FORBIDDEN_RESOURCE',
        'You are not authorized to reply to this support ticket',
      );
    }

    if (input.visibility === 'INTERNAL_NOTE' && !isStaff) {
      throw new ForbiddenError(
        'FORBIDDEN_PERMISSION',
        'Only support or admin staff can add internal staff notes',
      );
    }

    await this.deps.repo.runInTx((tx) =>
      this.deps.repo.addSupportMessageTx(tx, {
        ticketId,
        authorUserId: actor.userId,
        authorRole: this.primaryRoleLabel(actor),
        isStaffReply: isStaff && row.requesterUserId !== actor.userId,
        visibility: input.visibility,
        body: input.body,
        requestId: correlationId,
      }),
    );

    const dto = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.loadSupportTicketDto(tx, ticketId, { includeInternalNotes: isStaff }),
    );
    if (!dto) throw new NotFoundError('Support ticket not found');
    return dto;
  }

  async updateSupportTicket(
    actor: ActorContext,
    ticketId: string,
    input: UpdateSupportTicketInput,
    correlationId: string,
  ): Promise<SupportTicketDto> {
    if (!this.hasStaffAccess(actor)) {
      throw new ForbiddenError('FORBIDDEN_PERMISSION', 'Staff support permission required');
    }

    const current = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.findSupportTicketRowById(tx, ticketId),
    );
    if (!current) throw new NotFoundError('Support ticket not found');

    if (input.status) {
      assertSupportTicketTransitionAllowed(
        current.status as NonNullable<UpdateSupportTicketInput['status']>,
        input.status,
      );
    }

    await this.deps.repo.runInTx((tx) =>
      this.deps.repo.updateSupportTicketTx(tx, {
        ticketId,
        actorUserId: actor.userId,
        actorRole: this.primaryRoleLabel(actor),
        status: input.status,
        priority: input.priority,
        assignAgentId: input.assignAgentId,
        reason: input.reason,
        requestId: correlationId,
      }),
    );

    const dto = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.loadSupportTicketDto(tx, ticketId, { includeInternalNotes: true }),
    );
    if (!dto) throw new NotFoundError('Support ticket not found');
    return dto;
  }

  // ── Reports & Blocks ──

  async reportReview(
    actor: ActorContext,
    reviewId: string,
    input: CreateReportInput,
  ): Promise<UserReportDto> {
    const row = await this.deps.repo.runInTx((tx) =>
      this.deps.repo.findReviewRowById(tx, reviewId),
    );
    if (!row) throw new NotFoundError('Review not found');

    return this.deps.repo.runInTx((tx) =>
      this.deps.repo.createReportTx(tx, {
        reporterUserId: actor.userId,
        targetType: 'REVIEW',
        targetUserId: row.customerId,
        targetReviewId: reviewId,
        reasonCode: input.reasonCode,
        details: input.details,
      }),
    );
  }

  async reportUser(
    actor: ActorContext,
    targetUserId: string,
    input: CreateReportInput,
  ): Promise<UserReportDto> {
    if (targetUserId === actor.userId) {
      throw new ValidationError('You cannot report your own user account');
    }
    const target = await this.deps.iamFacade.getUserSummary(targetUserId);
    if (!target) throw new NotFoundError('Target user not found');

    return this.deps.repo.runInTx((tx) =>
      this.deps.repo.createReportTx(tx, {
        reporterUserId: actor.userId,
        targetType: 'USER',
        targetUserId,
        reasonCode: input.reasonCode,
        details: input.details,
      }),
    );
  }

  async listReports(actor: ActorContext): Promise<UserReportDto[]> {
    if (!this.hasStaffAccess(actor)) {
      throw new ForbiddenError('FORBIDDEN_PERMISSION', 'Staff report queue permission required');
    }
    return this.deps.repo.runInTx((tx) => this.deps.repo.listReports(tx));
  }

  async decideReport(
    actor: ActorContext,
    reportId: string,
    input: DecideReportInput,
    correlationId: string,
  ): Promise<UserReportDto> {
    if (!this.hasStaffAccess(actor)) {
      throw new ForbiddenError('FORBIDDEN_PERMISSION', 'Staff report review permission required');
    }

    return this.deps.repo.runInTx((tx) =>
      this.deps.repo.decideReportTx(tx, {
        reportId,
        reviewerUserId: actor.userId,
        reviewerRole: this.primaryRoleLabel(actor),
        status: input.status,
        resolutionNote: input.resolutionNote,
        hideTargetReview: input.hideTargetReview,
        requestId: correlationId,
      }),
    );
  }

  async blockUser(
    actor: ActorContext,
    targetUserId: string,
    input: CreateUserBlockInput,
  ): Promise<UserBlockDto> {
    if (targetUserId === actor.userId) {
      throw new ValidationError('You cannot block yourself');
    }
    const target = await this.deps.iamFacade.getUserSummary(targetUserId);
    if (!target) throw new NotFoundError('Target user not found');

    return this.deps.repo.runInTx((tx) =>
      this.deps.repo.upsertBlockTx(tx, {
        blockerUserId: actor.userId,
        blockedUserId: targetUserId,
        reason: input.reason,
      }),
    );
  }

  async unblockUser(actor: ActorContext, targetUserId: string): Promise<void> {
    await this.deps.repo.runInTx((tx) =>
      this.deps.repo.removeBlockTx(tx, {
        blockerUserId: actor.userId,
        blockedUserId: targetUserId,
      }),
    );
  }

  async listMyBlocks(actor: ActorContext): Promise<UserBlockDto[]> {
    return this.deps.repo.runInTx((tx) => this.deps.repo.listActiveBlocksForUser(tx, actor.userId));
  }
}
