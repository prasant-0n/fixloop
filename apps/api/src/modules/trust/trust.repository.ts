import crypto from 'node:crypto';
import { and, desc, eq, inArray, or } from 'drizzle-orm';
import type {
  DisputeCategory,
  DisputeDto,
  DisputeEventDto,
  DisputeEvidenceDto,
  DisputeResolutionOutcome,
  DisputeStatus,
  ModerateReviewInput,
  ReviewDto,
  ReviewModerationStatus,
  SupportCategory,
  SupportPriority,
  SupportTicketDto,
  SupportTicketMessageDto,
  SupportTicketStatus,
  UserBlockDto,
  UserReportDto,
  VisibilityScope,
} from '@fixloop/contracts';
import { ConflictError, NotFoundError } from '@fixloop/shared-kernel';
import type { Database } from '../../shared/db/client.js';
import {
  auditLogs,
  bookings,
  disputeEvents,
  disputeEvidence,
  disputes,
  fileObjects,
  outboxEvents,
  reviews,
  supportTicketMessages,
  supportTickets,
  technicianProfiles,
  userBlocks,
  userProfiles,
  userReports,
  users,
} from '../../shared/db/schema/index.js';
import { computeSupportSlaDeadlines } from './trust.state.js';

export type TrustDbTx = Parameters<Parameters<Database['transaction']>[0]>[0];

function shortCode(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

function isPgUniqueViolation(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code?: string }).code === '23505'
  );
}

export class TrustRepository {
  constructor(private readonly db: Database) {}

  async runInTx<T>(fn: (tx: TrustDbTx) => Promise<T>): Promise<T> {
    return this.db.transaction(fn);
  }

  private async getUserNamesMap(
    tx: TrustDbTx,
    userIds: ReadonlyArray<string>,
  ): Promise<Map<string, string>> {
    const clean = Array.from(new Set(userIds.filter(Boolean)));
    if (clean.length === 0) return new Map();

    const rows = await tx
      .select({
        id: users.id,
        email: users.email,
        fullName: userProfiles.fullName,
      })
      .from(users)
      .leftJoin(userProfiles, eq(users.id, userProfiles.userId))
      .where(inArray(users.id, clean));

    const map = new Map<string, string>();
    for (const r of rows) {
      map.set(r.id, r.fullName ?? r.email ?? 'FixLoop User');
    }
    return map;
  }

  private async enqueueOutboxTx(
    tx: TrustDbTx,
    params: {
      eventName: string;
      aggregateType: string;
      aggregateId: string;
      actorId: string;
      requestId: string;
      payload: Record<string, unknown>;
    },
  ): Promise<void> {
    await tx.insert(outboxEvents).values({
      eventId: crypto.randomUUID(),
      eventName: params.eventName,
      aggregateType: params.aggregateType,
      aggregateId: params.aggregateId,
      actorId: params.actorId,
      correlationId: params.requestId,
      payload: params.payload,
      status: 'PENDING',
    });
  }

  private async writeAuditTx(
    tx: TrustDbTx,
    params: {
      actorUserId: string;
      actorRole: string;
      action: string;
      entityType: string;
      entityId: string;
      requestId: string;
      reason: string | null;
      oldValue: unknown;
      newValue: unknown;
    },
  ): Promise<void> {
    await tx.insert(auditLogs).values({
      actorUserId: params.actorUserId,
      actorRole: params.actorRole,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId,
      requestId: params.requestId,
      reason: params.reason,
      oldValue: params.oldValue,
      newValue: params.newValue,
    });
  }

  // ── Reviews ──

  async findReviewRowByBookingId(tx: TrustDbTx, bookingId: string) {
    const [row] = await tx.select().from(reviews).where(eq(reviews.bookingId, bookingId)).limit(1);
    return row ?? null;
  }

  async findReviewRowById(tx: TrustDbTx, reviewId: string) {
    const [row] = await tx.select().from(reviews).where(eq(reviews.id, reviewId)).limit(1);
    return row ?? null;
  }

  async createReviewTx(
    tx: TrustDbTx,
    params: {
      bookingId: string;
      customerId: string;
      technicianId: string | null;
      organizationId: string | null;
      rating: number;
      title?: string;
      comment: string;
      requestId: string;
    },
  ): Promise<string> {
    const existing = await this.findReviewRowByBookingId(tx, params.bookingId);
    if (existing) {
      throw new ConflictError(
        'DUPLICATE_REVIEW',
        'A review has already been submitted for this booking',
      );
    }

    const now = new Date();
    const editableUntil = new Date(now.getTime() + 7 * 86_400_000);

    try {
      const [inserted] = await tx
        .insert(reviews)
        .values({
          bookingId: params.bookingId,
          customerId: params.customerId,
          technicianId: params.technicianId,
          organizationId: params.organizationId,
          rating: params.rating,
          title: params.title ?? null,
          comment: params.comment,
          moderationStatus: 'PUBLISHED',
          editableUntil,
          createdAt: now,
          updatedAt: now,
        })
        .returning({ id: reviews.id });

      if (!inserted) {
        throw new Error('Failed to create review');
      }

      await this.enqueueOutboxTx(tx, {
        eventName: 'ReviewSubmitted',
        aggregateType: 'Review',
        aggregateId: inserted.id,
        actorId: params.customerId,
        requestId: params.requestId,
        payload: {
          reviewId: inserted.id,
          bookingId: params.bookingId,
          technicianId: params.technicianId,
          rating: params.rating,
        },
      });

      return inserted.id;
    } catch (err) {
      if (isPgUniqueViolation(err)) {
        throw new ConflictError(
          'DUPLICATE_REVIEW',
          'A review has already been submitted for this booking',
        );
      }
      throw err;
    }
  }

  async updateReviewTx(
    tx: TrustDbTx,
    params: {
      reviewId: string;
      rating?: number;
      title?: string | null;
      comment?: string;
    },
  ): Promise<void> {
    const patch: Partial<typeof reviews.$inferInsert> = { updatedAt: new Date() };
    if (params.rating !== undefined) patch.rating = params.rating;
    if (params.title !== undefined) patch.title = params.title;
    if (params.comment !== undefined) patch.comment = params.comment;

    await tx.update(reviews).set(patch).where(eq(reviews.id, params.reviewId));
  }

  async addReviewResponseTx(
    tx: TrustDbTx,
    params: {
      reviewId: string;
      responderUserId: string;
      response: string;
    },
  ): Promise<void> {
    const now = new Date();
    await tx
      .update(reviews)
      .set({
        technicianResponse: params.response,
        technicianRespondedByUserId: params.responderUserId,
        technicianRespondedAt: now,
        updatedAt: now,
      })
      .where(eq(reviews.id, params.reviewId));
  }

  async moderateReviewTx(
    tx: TrustDbTx,
    params: {
      reviewId: string;
      moderatorUserId: string;
      moderatorRole: string;
      input: ModerateReviewInput;
      requestId: string;
    },
  ): Promise<void> {
    const current = await this.findReviewRowById(tx, params.reviewId);
    if (!current) throw new NotFoundError('Review not found');

    const now = new Date();
    await tx
      .update(reviews)
      .set({
        moderationStatus: params.input.moderationStatus,
        moderationReason: params.input.reason,
        moderatedByUserId: params.moderatorUserId,
        moderatedAt: now,
        updatedAt: now,
      })
      .where(eq(reviews.id, params.reviewId));

    await this.writeAuditTx(tx, {
      actorUserId: params.moderatorUserId,
      actorRole: params.moderatorRole,
      action: 'REVIEW_MODERATED',
      entityType: 'Review',
      entityId: params.reviewId,
      requestId: params.requestId,
      reason: params.input.reason,
      oldValue: { moderationStatus: current.moderationStatus },
      newValue: { moderationStatus: params.input.moderationStatus },
    });

    await this.enqueueOutboxTx(tx, {
      eventName: 'ReviewModerated',
      aggregateType: 'Review',
      aggregateId: params.reviewId,
      actorId: params.moderatorUserId,
      requestId: params.requestId,
      payload: {
        reviewId: params.reviewId,
        customerId: current.customerId,
        moderationStatus: params.input.moderationStatus,
      },
    });
  }

  async loadReviewDto(tx: TrustDbTx, reviewId: string): Promise<ReviewDto | null> {
    const [row] = await tx.select().from(reviews).where(eq(reviews.id, reviewId)).limit(1);
    if (!row) return null;

    const [bkg] = await tx
      .select({ code: bookings.code })
      .from(bookings)
      .where(eq(bookings.id, row.bookingId))
      .limit(1);

    const names = await this.getUserNamesMap(tx, [row.customerId]);
    return {
      id: row.id,
      bookingId: row.bookingId,
      bookingCode: bkg?.code ?? null,
      customerId: row.customerId,
      customerDisplayName: names.get(row.customerId) ?? 'FixLoop Customer',
      technicianId: row.technicianId,
      organizationId: row.organizationId,
      rating: row.rating,
      title: row.title,
      comment: row.comment,
      technicianResponse: row.technicianResponse,
      technicianRespondedAt: row.technicianRespondedAt
        ? row.technicianRespondedAt.toISOString()
        : null,
      moderationStatus: row.moderationStatus as ReviewModerationStatus,
      moderationReason: row.moderationReason,
      editableUntil: row.editableUntil.toISOString(),
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  async listPublicReviewsForTechnician(
    tx: TrustDbTx,
    codeOrId: string,
  ): Promise<{
    technicianCode: string;
    averageRating: number | null;
    reviewCount: number;
    reviews: ReviewDto[];
  }> {
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(codeOrId);

    const [tech] = await tx
      .select({
        id: technicianProfiles.id,
        code: technicianProfiles.code,
        kycStatus: technicianProfiles.kycStatus,
      })
      .from(technicianProfiles)
      .where(
        isUuid
          ? eq(technicianProfiles.id, codeOrId)
          : eq(technicianProfiles.code, codeOrId.toUpperCase()),
      )
      .limit(1);

    if (!tech || tech.kycStatus !== 'APPROVED') {
      throw new NotFoundError('Approved technician profile not found');
    }

    const rows = await tx
      .select()
      .from(reviews)
      .where(and(eq(reviews.technicianId, tech.id), eq(reviews.moderationStatus, 'PUBLISHED')))
      .orderBy(desc(reviews.createdAt));

    if (rows.length === 0) {
      return {
        technicianCode: tech.code,
        averageRating: null,
        reviewCount: 0,
        reviews: [],
      };
    }

    const customerIds = rows.map((r) => r.customerId);
    const names = await this.getUserNamesMap(tx, customerIds);

    const bookingRows = await tx
      .select({ id: bookings.id, code: bookings.code })
      .from(bookings)
      .where(
        inArray(
          bookings.id,
          rows.map((r) => r.bookingId),
        ),
      );
    const bkgCodes = new Map(bookingRows.map((b) => [b.id, b.code]));

    let ratingSum = 0;
    const dtos: ReviewDto[] = rows.map((row) => {
      ratingSum += row.rating;
      return {
        id: row.id,
        bookingId: row.bookingId,
        bookingCode: bkgCodes.get(row.bookingId) ?? null,
        customerId: row.customerId,
        customerDisplayName: names.get(row.customerId) ?? 'Verified Customer',
        technicianId: row.technicianId,
        organizationId: row.organizationId,
        rating: row.rating,
        title: row.title,
        comment: row.comment,
        technicianResponse: row.technicianResponse,
        technicianRespondedAt: row.technicianRespondedAt
          ? row.technicianRespondedAt.toISOString()
          : null,
        moderationStatus: row.moderationStatus as ReviewModerationStatus,
        moderationReason: row.moderationReason,
        editableUntil: row.editableUntil.toISOString(),
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
      };
    });

    return {
      technicianCode: tech.code,
      averageRating: Number((ratingSum / rows.length).toFixed(2)),
      reviewCount: rows.length,
      reviews: dtos,
    };
  }

  // ── Disputes ──

  async findDisputeRowById(tx: TrustDbTx, disputeId: string) {
    const [row] = await tx.select().from(disputes).where(eq(disputes.id, disputeId)).limit(1);
    return row ?? null;
  }

  async createDisputeTx(
    tx: TrustDbTx,
    params: {
      bookingId: string;
      openedByUserId: string;
      openedByRole: string;
      category: DisputeCategory;
      title: string;
      description: string;
      requestId: string;
    },
  ): Promise<string> {
    const now = new Date();
    const [inserted] = await tx
      .insert(disputes)
      .values({
        code: shortCode('DSP'),
        bookingId: params.bookingId,
        openedByUserId: params.openedByUserId,
        category: params.category,
        status: 'OPENED',
        title: params.title,
        description: params.description,
        createdAt: now,
        updatedAt: now,
      })
      .returning({ id: disputes.id, code: disputes.code });

    if (!inserted) throw new Error('Failed to create dispute');

    await tx.insert(disputeEvents).values({
      disputeId: inserted.id,
      actorUserId: params.openedByUserId,
      actorRole: params.openedByRole,
      visibility: 'PUBLIC',
      eventType: 'CREATED',
      fromStatus: null,
      toStatus: 'OPENED',
      message: `Dispute opened under ${params.category}: ${params.title}`,
      createdAt: now,
    });

    await this.enqueueOutboxTx(tx, {
      eventName: 'DisputeOpened',
      aggregateType: 'Dispute',
      aggregateId: inserted.id,
      actorId: params.openedByUserId,
      requestId: params.requestId,
      payload: {
        disputeId: inserted.id,
        disputeCode: inserted.code,
        bookingId: params.bookingId,
        category: params.category,
      },
    });

    return inserted.id;
  }

  async addDisputeEvidenceTx(
    tx: TrustDbTx,
    params: {
      disputeId: string;
      uploadedByUserId: string;
      actorRole: string;
      fileId: string | null;
      evidenceType: 'PHOTO' | 'DOCUMENT' | 'STATEMENT';
      caption: string;
    },
  ): Promise<string> {
    const now = new Date();
    const [inserted] = await tx
      .insert(disputeEvidence)
      .values({
        disputeId: params.disputeId,
        uploadedByUserId: params.uploadedByUserId,
        fileId: params.fileId,
        evidenceType: params.evidenceType,
        caption: params.caption,
        createdAt: now,
      })
      .returning({ id: disputeEvidence.id });

    if (!inserted) throw new Error('Failed to persist dispute evidence');

    await tx.insert(disputeEvents).values({
      disputeId: params.disputeId,
      actorUserId: params.uploadedByUserId,
      actorRole: params.actorRole,
      visibility: 'PUBLIC',
      eventType: 'EVIDENCE_ADDED',
      fromStatus: null,
      toStatus: null,
      message: `${params.evidenceType} evidence submitted: ${params.caption}`,
      createdAt: now,
    });

    await tx.update(disputes).set({ updatedAt: now }).where(eq(disputes.id, params.disputeId));

    return inserted.id;
  }

  async addDisputeMessageTx(
    tx: TrustDbTx,
    params: {
      disputeId: string;
      actorUserId: string;
      actorRole: string;
      visibility: VisibilityScope;
      message: string;
    },
  ): Promise<void> {
    const now = new Date();
    await tx.insert(disputeEvents).values({
      disputeId: params.disputeId,
      actorUserId: params.actorUserId,
      actorRole: params.actorRole,
      visibility: params.visibility,
      eventType: params.visibility === 'INTERNAL_NOTE' ? 'INTERNAL_NOTE' : 'COMMENT',
      fromStatus: null,
      toStatus: null,
      message: params.message,
      createdAt: now,
    });

    await tx.update(disputes).set({ updatedAt: now }).where(eq(disputes.id, params.disputeId));
  }

  async transitionDisputeTx(
    tx: TrustDbTx,
    params: {
      disputeId: string;
      actorUserId: string;
      actorRole: string;
      toStatus: DisputeStatus;
      reason: string;
      resolutionOutcome?: DisputeResolutionOutcome;
      assignStaffId?: string;
      requestId: string;
    },
  ): Promise<void> {
    const current = await this.findDisputeRowById(tx, params.disputeId);
    if (!current) throw new NotFoundError('Dispute not found');

    const now = new Date();
    const isTerminalResolution =
      params.toStatus === 'RESOLVED' ||
      params.toStatus === 'REJECTED' ||
      params.toStatus === 'CLOSED';

    const updateValues: Partial<typeof disputes.$inferInsert> = {
      status: params.toStatus,
      updatedAt: now,
    };

    if (params.assignStaffId !== undefined) {
      updateValues.assignedStaffId = params.assignStaffId;
    } else if (!current.assignedStaffId) {
      updateValues.assignedStaffId = params.actorUserId;
    }

    if (params.toStatus === 'ESCALATED') {
      updateValues.escalatedAt = now;
    }

    if (isTerminalResolution) {
      updateValues.resolutionOutcome =
        params.resolutionOutcome ?? current.resolutionOutcome ?? null;
      updateValues.resolutionReason = params.reason;
      updateValues.resolvedByUserId = params.actorUserId;
      updateValues.resolvedAt = current.resolvedAt ?? now;
    }

    await tx.update(disputes).set(updateValues).where(eq(disputes.id, params.disputeId));

    const eventType =
      params.toStatus === 'ESCALATED'
        ? 'ESCALATED'
        : params.toStatus === 'AWAITING_INFORMATION'
          ? 'INFO_REQUESTED'
          : isTerminalResolution
            ? 'RESOLVED'
            : 'STATUS_CHANGED';

    await tx.insert(disputeEvents).values({
      disputeId: params.disputeId,
      actorUserId: params.actorUserId,
      actorRole: params.actorRole,
      visibility: 'PUBLIC',
      eventType,
      fromStatus: current.status,
      toStatus: params.toStatus,
      message: params.reason,
      createdAt: now,
    });

    await this.writeAuditTx(tx, {
      actorUserId: params.actorUserId,
      actorRole: params.actorRole,
      action: 'DISPUTE_TRANSITIONED',
      entityType: 'Dispute',
      entityId: params.disputeId,
      requestId: params.requestId,
      reason: params.reason,
      oldValue: {
        status: current.status,
        assignedStaffId: current.assignedStaffId,
        resolutionOutcome: current.resolutionOutcome,
      },
      newValue: {
        status: params.toStatus,
        assignedStaffId: updateValues.assignedStaffId,
        resolutionOutcome: updateValues.resolutionOutcome,
      },
    });

    if (isTerminalResolution) {
      await this.enqueueOutboxTx(tx, {
        eventName: 'DisputeResolved',
        aggregateType: 'Dispute',
        aggregateId: params.disputeId,
        actorId: params.actorUserId,
        requestId: params.requestId,
        payload: {
          disputeId: params.disputeId,
          disputeCode: current.code,
          bookingId: current.bookingId,
          status: params.toStatus,
          resolutionOutcome: updateValues.resolutionOutcome ?? null,
        },
      });
    }
  }

  async loadDisputeDto(
    tx: TrustDbTx,
    disputeId: string,
    opts: { includeInternalNotes: boolean },
  ): Promise<DisputeDto | null> {
    const [row] = await tx.select().from(disputes).where(eq(disputes.id, disputeId)).limit(1);
    if (!row) return null;

    const [bkg] = await tx
      .select({ code: bookings.code, status: bookings.status })
      .from(bookings)
      .where(eq(bookings.id, row.bookingId))
      .limit(1);

    const evRows = await tx
      .select({
        ev: disputeEvidence,
        file: fileObjects,
      })
      .from(disputeEvidence)
      .leftJoin(fileObjects, eq(disputeEvidence.fileId, fileObjects.id))
      .where(eq(disputeEvidence.disputeId, disputeId))
      .orderBy(disputeEvidence.createdAt);

    const timelineWhere = opts.includeInternalNotes
      ? eq(disputeEvents.disputeId, disputeId)
      : and(eq(disputeEvents.disputeId, disputeId), eq(disputeEvents.visibility, 'PUBLIC'));

    const timelineRows = await tx
      .select()
      .from(disputeEvents)
      .where(timelineWhere)
      .orderBy(disputeEvents.createdAt);

    const userIds = [
      row.openedByUserId,
      ...(row.assignedStaffId ? [row.assignedStaffId] : []),
      ...evRows.map((e) => e.ev.uploadedByUserId),
      ...timelineRows.map((t) => t.actorUserId).filter((x): x is string => Boolean(x)),
    ];
    const names = await this.getUserNamesMap(tx, userIds);

    const evidenceDtos: DisputeEvidenceDto[] = evRows.map((e) => ({
      id: e.ev.id,
      disputeId: e.ev.disputeId,
      uploadedByUserId: e.ev.uploadedByUserId,
      uploadedByName: names.get(e.ev.uploadedByUserId) ?? 'Participant',
      fileId: e.ev.fileId,
      downloadPath: e.ev.fileId ? `/api/v1/files/${e.ev.fileId}` : null,
      originalFilename: e.file?.originalFilename ?? null,
      evidenceType: e.ev.evidenceType as 'PHOTO' | 'DOCUMENT' | 'STATEMENT',
      caption: e.ev.caption,
      createdAt: e.ev.createdAt.toISOString(),
    }));

    const timelineDtos: DisputeEventDto[] = timelineRows.map((t) => ({
      id: t.id,
      disputeId: t.disputeId,
      actorUserId: t.actorUserId,
      actorName: t.actorUserId ? (names.get(t.actorUserId) ?? 'FixLoop Staff') : 'System',
      actorRole: t.actorRole,
      visibility: t.visibility as VisibilityScope,
      eventType: t.eventType,
      fromStatus: (t.fromStatus as DisputeStatus | null) ?? null,
      toStatus: (t.toStatus as DisputeStatus | null) ?? null,
      message: t.message,
      createdAt: t.createdAt.toISOString(),
    }));

    return {
      id: row.id,
      code: row.code,
      bookingId: row.bookingId,
      bookingCode: bkg?.code ?? 'BOOKING',
      bookingStatus: bkg?.status ?? 'UNKNOWN',
      openedByUserId: row.openedByUserId,
      openedByName: names.get(row.openedByUserId) ?? 'FixLoop User',
      category: row.category as DisputeCategory,
      status: row.status as DisputeStatus,
      title: row.title,
      description: row.description,
      assignedStaffId: row.assignedStaffId,
      assignedStaffName: row.assignedStaffId ? (names.get(row.assignedStaffId) ?? null) : null,
      resolutionOutcome: (row.resolutionOutcome as DisputeResolutionOutcome | null) ?? null,
      resolutionReason: row.resolutionReason,
      resolvedAt: row.resolvedAt ? row.resolvedAt.toISOString() : null,
      escalatedAt: row.escalatedAt ? row.escalatedAt.toISOString() : null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      evidence: evidenceDtos,
      timeline: timelineDtos,
    };
  }

  async listDisputesForActor(
    tx: TrustDbTx,
    params: {
      isStaff: boolean;
      userId: string;
      technicianId: string | null;
      managedOrgIds: ReadonlyArray<string>;
      bookingId?: string;
    },
  ): Promise<DisputeDto[]> {
    let targetIds: string[];

    if (params.isStaff) {
      const rows = await tx
        .select({ id: disputes.id })
        .from(disputes)
        .where(params.bookingId ? eq(disputes.bookingId, params.bookingId) : undefined)
        .orderBy(desc(disputes.updatedAt));
      targetIds = rows.map((r) => r.id);
    } else {
      const bookingConditions = [eq(bookings.customerId, params.userId)];
      if (params.technicianId) {
        bookingConditions.push(eq(bookings.assignedTechnicianId, params.technicianId));
      }
      if (params.managedOrgIds.length > 0) {
        bookingConditions.push(inArray(bookings.organizationId, [...params.managedOrgIds]));
      }

      const bkgRows = await tx
        .select({ id: bookings.id })
        .from(bookings)
        .where(or(...bookingConditions));
      const allowedBookingIds = bkgRows.map((b) => b.id);

      const whereCond =
        allowedBookingIds.length > 0
          ? or(
              eq(disputes.openedByUserId, params.userId),
              inArray(disputes.bookingId, allowedBookingIds),
            )
          : eq(disputes.openedByUserId, params.userId);

      const rows = await tx
        .select({ id: disputes.id, bookingId: disputes.bookingId })
        .from(disputes)
        .where(
          params.bookingId ? and(whereCond, eq(disputes.bookingId, params.bookingId)) : whereCond,
        )
        .orderBy(desc(disputes.updatedAt));
      targetIds = rows.map((r) => r.id);
    }

    const result: DisputeDto[] = [];
    for (const id of targetIds) {
      const dto = await this.loadDisputeDto(tx, id, {
        includeInternalNotes: params.isStaff,
      });
      if (dto) result.push(dto);
    }
    return result;
  }

  // ── Support Tickets ──

  async findSupportTicketRowById(tx: TrustDbTx, ticketId: string) {
    const [row] = await tx
      .select()
      .from(supportTickets)
      .where(eq(supportTickets.id, ticketId))
      .limit(1);
    return row ?? null;
  }

  async createSupportTicketTx(
    tx: TrustDbTx,
    params: {
      requesterUserId: string;
      requesterRole: string;
      category: SupportCategory;
      priority: SupportPriority;
      subject: string;
      description: string;
      linkedBookingId?: string;
      linkedRepairRequestId?: string;
      linkedDisputeId?: string;
      requestId: string;
    },
  ): Promise<string> {
    const now = new Date();
    const sla = computeSupportSlaDeadlines(params.priority, now);

    const [inserted] = await tx
      .insert(supportTickets)
      .values({
        code: shortCode('SUP'),
        requesterUserId: params.requesterUserId,
        category: params.category,
        priority: params.priority,
        status: 'OPEN',
        subject: params.subject,
        linkedBookingId: params.linkedBookingId ?? null,
        linkedRepairRequestId: params.linkedRepairRequestId ?? null,
        linkedDisputeId: params.linkedDisputeId ?? null,
        firstResponseDueAt: sla.firstResponseDueAt,
        resolutionDueAt: sla.resolutionDueAt,
        createdAt: now,
        updatedAt: now,
      })
      .returning({ id: supportTickets.id, code: supportTickets.code });

    if (!inserted) throw new Error('Failed to create support ticket');

    await tx.insert(supportTicketMessages).values({
      ticketId: inserted.id,
      authorUserId: params.requesterUserId,
      authorRole: params.requesterRole,
      visibility: 'PUBLIC',
      body: params.description,
      createdAt: now,
    });

    await this.enqueueOutboxTx(tx, {
      eventName: 'SupportTicketUpdated',
      aggregateType: 'SupportTicket',
      aggregateId: inserted.id,
      actorId: params.requesterUserId,
      requestId: params.requestId,
      payload: {
        ticketId: inserted.id,
        ticketCode: inserted.code,
        requesterUserId: params.requesterUserId,
        status: 'OPEN',
      },
    });

    return inserted.id;
  }

  async addSupportMessageTx(
    tx: TrustDbTx,
    params: {
      ticketId: string;
      authorUserId: string;
      authorRole: string;
      isStaffReply: boolean;
      visibility: VisibilityScope;
      body: string;
      requestId: string;
    },
  ): Promise<void> {
    const current = await this.findSupportTicketRowById(tx, params.ticketId);
    if (!current) throw new NotFoundError('Support ticket not found');

    const now = new Date();
    await tx.insert(supportTicketMessages).values({
      ticketId: params.ticketId,
      authorUserId: params.authorUserId,
      authorRole: params.authorRole,
      visibility: params.visibility,
      body: params.body,
      createdAt: now,
    });

    const patch: Partial<typeof supportTickets.$inferInsert> = {
      updatedAt: now,
    };

    if (params.isStaffReply && params.visibility === 'PUBLIC') {
      if (!current.firstRespondedAt) {
        patch.firstRespondedAt = now;
      }
      if (current.status === 'OPEN') {
        patch.status = 'IN_PROGRESS';
      }
    } else if (!params.isStaffReply && current.status === 'AWAITING_CUSTOMER') {
      patch.status = 'IN_PROGRESS';
    }

    await tx.update(supportTickets).set(patch).where(eq(supportTickets.id, params.ticketId));

    if (params.visibility === 'PUBLIC') {
      await this.enqueueOutboxTx(tx, {
        eventName: 'SupportTicketUpdated',
        aggregateType: 'SupportTicket',
        aggregateId: params.ticketId,
        actorId: params.authorUserId,
        requestId: params.requestId,
        payload: {
          ticketId: params.ticketId,
          ticketCode: current.code,
          requesterUserId: current.requesterUserId,
          status: patch.status ?? current.status,
        },
      });
    }
  }

  async updateSupportTicketTx(
    tx: TrustDbTx,
    params: {
      ticketId: string;
      actorUserId: string;
      actorRole: string;
      status?: SupportTicketStatus;
      priority?: SupportPriority;
      assignAgentId?: string | null;
      reason: string;
      requestId: string;
    },
  ): Promise<void> {
    const current = await this.findSupportTicketRowById(tx, params.ticketId);
    if (!current) throw new NotFoundError('Support ticket not found');

    const now = new Date();
    const patch: Partial<typeof supportTickets.$inferInsert> = {
      updatedAt: now,
    };

    if (params.status !== undefined) {
      patch.status = params.status;
      if ((params.status === 'RESOLVED' || params.status === 'CLOSED') && !current.resolvedAt) {
        patch.resolvedAt = now;
      }
    }
    if (params.priority !== undefined) {
      patch.priority = params.priority;
    }
    if (params.assignAgentId !== undefined) {
      patch.assignedAgentId = params.assignAgentId;
    }

    await tx.update(supportTickets).set(patch).where(eq(supportTickets.id, params.ticketId));

    await this.writeAuditTx(tx, {
      actorUserId: params.actorUserId,
      actorRole: params.actorRole,
      action: 'SUPPORT_TICKET_UPDATED',
      entityType: 'SupportTicket',
      entityId: params.ticketId,
      requestId: params.requestId,
      reason: params.reason,
      oldValue: {
        status: current.status,
        priority: current.priority,
        assignedAgentId: current.assignedAgentId,
      },
      newValue: {
        status: patch.status ?? current.status,
        priority: patch.priority ?? current.priority,
        assignedAgentId:
          params.assignAgentId !== undefined ? params.assignAgentId : current.assignedAgentId,
      },
    });

    await this.enqueueOutboxTx(tx, {
      eventName: 'SupportTicketUpdated',
      aggregateType: 'SupportTicket',
      aggregateId: params.ticketId,
      actorId: params.actorUserId,
      requestId: params.requestId,
      payload: {
        ticketId: params.ticketId,
        ticketCode: current.code,
        requesterUserId: current.requesterUserId,
        status: patch.status ?? current.status,
      },
    });
  }

  async loadSupportTicketDto(
    tx: TrustDbTx,
    ticketId: string,
    opts: { includeInternalNotes: boolean },
  ): Promise<SupportTicketDto | null> {
    const [row] = await tx
      .select()
      .from(supportTickets)
      .where(eq(supportTickets.id, ticketId))
      .limit(1);
    if (!row) return null;

    let linkedBookingCode: string | null = null;
    if (row.linkedBookingId) {
      const [bkg] = await tx
        .select({ code: bookings.code })
        .from(bookings)
        .where(eq(bookings.id, row.linkedBookingId))
        .limit(1);
      linkedBookingCode = bkg?.code ?? null;
    }

    const msgWhere = opts.includeInternalNotes
      ? eq(supportTicketMessages.ticketId, ticketId)
      : and(
          eq(supportTicketMessages.ticketId, ticketId),
          eq(supportTicketMessages.visibility, 'PUBLIC'),
        );

    const msgRows = await tx
      .select()
      .from(supportTicketMessages)
      .where(msgWhere)
      .orderBy(supportTicketMessages.createdAt);

    const userIds = [
      row.requesterUserId,
      ...(row.assignedAgentId ? [row.assignedAgentId] : []),
      ...msgRows.map((m) => m.authorUserId),
    ];
    const names = await this.getUserNamesMap(tx, userIds);

    const messages: SupportTicketMessageDto[] = msgRows.map((m) => ({
      id: m.id,
      ticketId: m.ticketId,
      authorUserId: m.authorUserId,
      authorName: names.get(m.authorUserId) ?? 'FixLoop User',
      authorRole: m.authorRole,
      visibility: m.visibility as VisibilityScope,
      body: m.body,
      createdAt: m.createdAt.toISOString(),
    }));

    const now = Date.now();
    const firstResponseBreached = !row.firstRespondedAt && row.firstResponseDueAt.getTime() < now;
    const resolutionBreached =
      !row.resolvedAt &&
      row.status !== 'RESOLVED' &&
      row.status !== 'CLOSED' &&
      row.resolutionDueAt.getTime() < now;

    return {
      id: row.id,
      code: row.code,
      requesterUserId: row.requesterUserId,
      requesterName: names.get(row.requesterUserId) ?? 'FixLoop User',
      assignedAgentId: row.assignedAgentId,
      assignedAgentName: row.assignedAgentId ? (names.get(row.assignedAgentId) ?? null) : null,
      category: row.category as SupportCategory,
      priority: row.priority as SupportPriority,
      status: row.status as SupportTicketStatus,
      subject: row.subject,
      linkedBookingId: row.linkedBookingId,
      linkedBookingCode,
      linkedRepairRequestId: row.linkedRepairRequestId,
      linkedDisputeId: row.linkedDisputeId,
      firstResponseDueAt: row.firstResponseDueAt.toISOString(),
      firstRespondedAt: row.firstRespondedAt ? row.firstRespondedAt.toISOString() : null,
      resolutionDueAt: row.resolutionDueAt.toISOString(),
      resolvedAt: row.resolvedAt ? row.resolvedAt.toISOString() : null,
      slaBreached: firstResponseBreached || resolutionBreached,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      messages,
    };
  }

  async listSupportTicketsForActor(
    tx: TrustDbTx,
    params: { isStaff: boolean; userId: string },
  ): Promise<SupportTicketDto[]> {
    const rows = await tx
      .select({ id: supportTickets.id })
      .from(supportTickets)
      .where(params.isStaff ? undefined : eq(supportTickets.requesterUserId, params.userId))
      .orderBy(desc(supportTickets.updatedAt));

    const result: SupportTicketDto[] = [];
    for (const row of rows) {
      const dto = await this.loadSupportTicketDto(tx, row.id, {
        includeInternalNotes: params.isStaff,
      });
      if (dto) result.push(dto);
    }
    return result;
  }

  // ── Reports & Blocks ──

  async createReportTx(
    tx: TrustDbTx,
    params: {
      reporterUserId: string;
      targetType: 'USER' | 'REVIEW' | 'MESSAGE';
      targetUserId?: string;
      targetReviewId?: string;
      targetMessageId?: string;
      reasonCode: string;
      details: string;
    },
  ): Promise<UserReportDto> {
    const now = new Date();
    const [inserted] = await tx
      .insert(userReports)
      .values({
        reporterUserId: params.reporterUserId,
        targetType: params.targetType,
        targetUserId: params.targetUserId ?? null,
        targetReviewId: params.targetReviewId ?? null,
        targetMessageId: params.targetMessageId ?? null,
        reasonCode: params.reasonCode,
        details: params.details,
        status: 'OPEN',
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    if (!inserted) throw new Error('Failed to insert report');

    if (params.targetReviewId) {
      await tx
        .update(reviews)
        .set({ moderationStatus: 'FLAGGED', updatedAt: now })
        .where(
          and(eq(reviews.id, params.targetReviewId), eq(reviews.moderationStatus, 'PUBLISHED')),
        );
    }

    const names = await this.getUserNamesMap(tx, [params.reporterUserId]);
    return {
      id: inserted.id,
      reporterUserId: inserted.reporterUserId,
      reporterName: names.get(inserted.reporterUserId) ?? 'FixLoop User',
      targetType: inserted.targetType as 'USER' | 'REVIEW' | 'MESSAGE',
      targetUserId: inserted.targetUserId,
      targetReviewId: inserted.targetReviewId,
      targetMessageId: inserted.targetMessageId,
      reasonCode: inserted.reasonCode,
      details: inserted.details,
      status: inserted.status as 'OPEN' | 'UNDER_REVIEW' | 'ACTION_TAKEN' | 'DISMISSED',
      resolutionNote: inserted.resolutionNote,
      reviewedAt: inserted.reviewedAt ? inserted.reviewedAt.toISOString() : null,
      createdAt: inserted.createdAt.toISOString(),
    };
  }

  async listReports(tx: TrustDbTx): Promise<UserReportDto[]> {
    const rows = await tx.select().from(userReports).orderBy(desc(userReports.createdAt));
    const names = await this.getUserNamesMap(
      tx,
      rows.map((r) => r.reporterUserId),
    );
    return rows.map((r) => ({
      id: r.id,
      reporterUserId: r.reporterUserId,
      reporterName: names.get(r.reporterUserId) ?? 'FixLoop User',
      targetType: r.targetType as 'USER' | 'REVIEW' | 'MESSAGE',
      targetUserId: r.targetUserId,
      targetReviewId: r.targetReviewId,
      targetMessageId: r.targetMessageId,
      reasonCode: r.reasonCode,
      details: r.details,
      status: r.status as 'OPEN' | 'UNDER_REVIEW' | 'ACTION_TAKEN' | 'DISMISSED',
      resolutionNote: r.resolutionNote,
      reviewedAt: r.reviewedAt ? r.reviewedAt.toISOString() : null,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  async decideReportTx(
    tx: TrustDbTx,
    params: {
      reportId: string;
      reviewerUserId: string;
      reviewerRole: string;
      status: 'UNDER_REVIEW' | 'ACTION_TAKEN' | 'DISMISSED';
      resolutionNote: string;
      hideTargetReview?: boolean;
      requestId: string;
    },
  ): Promise<UserReportDto> {
    const [current] = await tx
      .select()
      .from(userReports)
      .where(eq(userReports.id, params.reportId))
      .limit(1);
    if (!current) throw new NotFoundError('Report not found');

    const now = new Date();
    const [updated] = await tx
      .update(userReports)
      .set({
        status: params.status,
        resolutionNote: params.resolutionNote,
        reviewedByUserId: params.reviewerUserId,
        reviewedAt: now,
        updatedAt: now,
      })
      .where(eq(userReports.id, params.reportId))
      .returning();

    if (!updated) throw new NotFoundError('Report not found');

    if (params.hideTargetReview && current.targetReviewId) {
      await tx
        .update(reviews)
        .set({
          moderationStatus: 'HIDDEN',
          moderationReason: params.resolutionNote,
          moderatedByUserId: params.reviewerUserId,
          moderatedAt: now,
          updatedAt: now,
        })
        .where(eq(reviews.id, current.targetReviewId));
    }

    await this.writeAuditTx(tx, {
      actorUserId: params.reviewerUserId,
      actorRole: params.reviewerRole,
      action: 'USER_REPORT_DECIDED',
      entityType: 'UserReport',
      entityId: params.reportId,
      requestId: params.requestId,
      reason: params.resolutionNote,
      oldValue: { status: current.status },
      newValue: { status: params.status, hideTargetReview: Boolean(params.hideTargetReview) },
    });

    const names = await this.getUserNamesMap(tx, [updated.reporterUserId]);
    return {
      id: updated.id,
      reporterUserId: updated.reporterUserId,
      reporterName: names.get(updated.reporterUserId) ?? 'FixLoop User',
      targetType: updated.targetType as 'USER' | 'REVIEW' | 'MESSAGE',
      targetUserId: updated.targetUserId,
      targetReviewId: updated.targetReviewId,
      targetMessageId: updated.targetMessageId,
      reasonCode: updated.reasonCode,
      details: updated.details,
      status: updated.status as 'OPEN' | 'UNDER_REVIEW' | 'ACTION_TAKEN' | 'DISMISSED',
      resolutionNote: updated.resolutionNote,
      reviewedAt: updated.reviewedAt ? updated.reviewedAt.toISOString() : null,
      createdAt: updated.createdAt.toISOString(),
    };
  }

  async upsertBlockTx(
    tx: TrustDbTx,
    params: {
      blockerUserId: string;
      blockedUserId: string;
      reason?: string;
    },
  ): Promise<UserBlockDto> {
    const now = new Date();
    const [existing] = await tx
      .select()
      .from(userBlocks)
      .where(
        and(
          eq(userBlocks.blockerUserId, params.blockerUserId),
          eq(userBlocks.blockedUserId, params.blockedUserId),
        ),
      )
      .limit(1);

    let rowId: string;
    if (existing) {
      await tx
        .update(userBlocks)
        .set({
          isActive: true,
          reason: params.reason ?? existing.reason,
          updatedAt: now,
        })
        .where(eq(userBlocks.id, existing.id));
      rowId = existing.id;
    } else {
      const [inserted] = await tx
        .insert(userBlocks)
        .values({
          blockerUserId: params.blockerUserId,
          blockedUserId: params.blockedUserId,
          reason: params.reason ?? null,
          isActive: true,
          createdAt: now,
          updatedAt: now,
        })
        .returning({ id: userBlocks.id });
      if (!inserted) throw new Error('Failed to create user block');
      rowId = inserted.id;
    }

    const [row] = await tx.select().from(userBlocks).where(eq(userBlocks.id, rowId)).limit(1);
    if (!row) throw new Error('Failed to reload block');
    const names = await this.getUserNamesMap(tx, [params.blockedUserId]);
    return {
      id: row.id,
      blockerUserId: row.blockerUserId,
      blockedUserId: row.blockedUserId,
      blockedUserName: names.get(row.blockedUserId) ?? 'FixLoop User',
      reason: row.reason,
      isActive: row.isActive,
      createdAt: row.createdAt.toISOString(),
    };
  }

  async removeBlockTx(
    tx: TrustDbTx,
    params: { blockerUserId: string; blockedUserId: string },
  ): Promise<boolean> {
    const [updated] = await tx
      .update(userBlocks)
      .set({ isActive: false, updatedAt: new Date() })
      .where(
        and(
          eq(userBlocks.blockerUserId, params.blockerUserId),
          eq(userBlocks.blockedUserId, params.blockedUserId),
          eq(userBlocks.isActive, true),
        ),
      )
      .returning({ id: userBlocks.id });
    return Boolean(updated);
  }

  async listActiveBlocksForUser(tx: TrustDbTx, userId: string): Promise<UserBlockDto[]> {
    const rows = await tx
      .select()
      .from(userBlocks)
      .where(and(eq(userBlocks.blockerUserId, userId), eq(userBlocks.isActive, true)))
      .orderBy(desc(userBlocks.updatedAt));

    const names = await this.getUserNamesMap(
      tx,
      rows.map((r) => r.blockedUserId),
    );
    return rows.map((r) => ({
      id: r.id,
      blockerUserId: r.blockerUserId,
      blockedUserId: r.blockedUserId,
      blockedUserName: names.get(r.blockedUserId) ?? 'FixLoop User',
      reason: r.reason,
      isActive: r.isActive,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  async listBlockedCounterpartyUserIds(tx: TrustDbTx, userId: string): Promise<Set<string>> {
    const rows = await tx
      .select({
        blockerUserId: userBlocks.blockerUserId,
        blockedUserId: userBlocks.blockedUserId,
      })
      .from(userBlocks)
      .where(
        and(
          eq(userBlocks.isActive, true),
          or(eq(userBlocks.blockerUserId, userId), eq(userBlocks.blockedUserId, userId)),
        ),
      );

    const set = new Set<string>();
    for (const r of rows) {
      if (r.blockerUserId === userId) set.add(r.blockedUserId);
      if (r.blockedUserId === userId) set.add(r.blockerUserId);
    }
    return set;
  }
}
