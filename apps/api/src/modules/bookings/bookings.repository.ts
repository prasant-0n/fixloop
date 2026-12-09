import crypto from 'node:crypto';
import { Decimal } from 'decimal.js';
import { and, asc, desc, eq, inArray, or, sql } from 'drizzle-orm';
import type {
  BookingDto,
  BookingEventDto,
  BookingEvidenceStage,
  BookingMode,
  BookingRescheduleRequestDto,
  BookingStatus,
  BookingWarrantySnapshotDto,
  ChangeOrderDto,
  ChangeOrderItemDto,
  ChangeOrderStatus,
  ServiceEvidenceDto,
} from '@fixloop/contracts';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
  assertTransition,
} from '@fixloop/shared-kernel';
import type { Database } from '../../shared/db/client.js';
import {
  auditLogs,
  bookingAssignments,
  bookingCancellationRecords,
  bookingEvents,
  bookingRescheduleRequests,
  bookingWarrantySnapshots,
  bookings,
  changeOrderItems,
  changeOrders,
  fileObjects,
  noShowRecords,
  organizations,
  outboxEvents,
  quotations,
  repairRequests,
  serviceEvidence,
  services,
  technicianProfiles,
  userProfiles,
} from '../../shared/db/schema/index.js';
import {
  BOOKING_TRANSITIONS,
  generateBookingCode,
  generateCheckinOtp,
  hashCheckinOtp,
  isWithinLateCancelCutoff,
  mapBookingPgError,
} from './bookings.state.js';

export type BookingsDbTx = Parameters<Parameters<Database['transaction']>[0]>[0];

export class BookingsRepository {
  constructor(private readonly db: Database) {}

  async runInTx<T>(fn: (tx: BookingsDbTx) => Promise<T>): Promise<T> {
    try {
      return await this.db.transaction(fn);
    } catch (err) {
      const mapped = mapBookingPgError(err);
      if (mapped) throw mapped;
      throw err;
    }
  }

  async findBookingRaw(executor: Database | BookingsDbTx, bookingId: string) {
    const [row] = await executor.select().from(bookings).where(eq(bookings.id, bookingId)).limit(1);
    return row ?? null;
  }

  async findBookingByQuotationId(executor: Database | BookingsDbTx, quotationId: string) {
    const [row] = await executor
      .select({ id: bookings.id })
      .from(bookings)
      .where(eq(bookings.quotationId, quotationId))
      .limit(1);
    return row ?? null;
  }

  async findAcceptedQuoteCreationContext(tx: BookingsDbTx, quotationId: string) {
    const [row] = await tx
      .select({
        quotation: quotations,
        request: repairRequests,
      })
      .from(quotations)
      .innerJoin(repairRequests, eq(quotations.repairRequestId, repairRequests.id))
      .where(eq(quotations.id, quotationId))
      .limit(1);
    return row ?? null;
  }

  async loadBookingDto(
    executor: Database | BookingsDbTx,
    bookingId: string,
    viewer?: { isCustomerOrAdmin: boolean },
  ): Promise<BookingDto | null> {
    const rows = await executor
      .select({
        booking: bookings,
        customerName: userProfiles.fullName,
        quotationCode: quotations.code,
        serviceCode: services.code,
        serviceName: services.name,
        orgName: organizations.legalName,
        techCode: technicianProfiles.code,
        techUserId: technicianProfiles.userId,
      })
      .from(bookings)
      .leftJoin(userProfiles, eq(bookings.customerId, userProfiles.userId))
      .leftJoin(quotations, eq(bookings.quotationId, quotations.id))
      .innerJoin(services, eq(bookings.serviceId, services.id))
      .leftJoin(organizations, eq(bookings.organizationId, organizations.id))
      .leftJoin(technicianProfiles, eq(bookings.assignedTechnicianId, technicianProfiles.id))
      .where(eq(bookings.id, bookingId))
      .limit(1);

    if (rows.length === 0) return null;
    const dtos = await this.hydrateBookingDtos(executor, rows, viewer?.isCustomerOrAdmin ?? true);
    return dtos[0] ?? null;
  }

  async listBookingsForActor(params: {
    userId: string;
    technicianId: string | null;
    organizationIds: string[];
    isAdmin: boolean;
  }): Promise<BookingDto[]> {
    const filters = [eq(bookings.customerId, params.userId)];
    if (params.technicianId) {
      filters.push(eq(bookings.assignedTechnicianId, params.technicianId));
    }
    if (params.organizationIds.length > 0) {
      filters.push(inArray(bookings.organizationId, params.organizationIds));
    }

    const baseQuery = this.db
      .select({
        booking: bookings,
        customerName: userProfiles.fullName,
        quotationCode: quotations.code,
        serviceCode: services.code,
        serviceName: services.name,
        orgName: organizations.legalName,
        techCode: technicianProfiles.code,
        techUserId: technicianProfiles.userId,
      })
      .from(bookings)
      .leftJoin(userProfiles, eq(bookings.customerId, userProfiles.userId))
      .leftJoin(quotations, eq(bookings.quotationId, quotations.id))
      .innerJoin(services, eq(bookings.serviceId, services.id))
      .leftJoin(organizations, eq(bookings.organizationId, organizations.id))
      .leftJoin(technicianProfiles, eq(bookings.assignedTechnicianId, technicianProfiles.id));

    const rows = params.isAdmin
      ? await baseQuery.orderBy(desc(bookings.createdAt))
      : await baseQuery.where(or(...filters)).orderBy(desc(bookings.createdAt));

    return this.hydrateBookingDtos(this.db, rows, params.isAdmin);
  }

  private async hydrateBookingDtos(
    executor: Database | BookingsDbTx,
    rows: Array<{
      booking: typeof bookings.$inferSelect;
      customerName: string | null;
      quotationCode: string | null;
      serviceCode: string;
      serviceName: string;
      orgName: string | null;
      techCode: string | null;
      techUserId: string | null;
    }>,
    forceShowCustomerOtp: boolean,
  ): Promise<BookingDto[]> {
    if (rows.length === 0) return [];
    const bookingIds = rows.map((r) => r.booking.id);
    const techUserIds = Array.from(
      new Set(rows.map((r) => r.techUserId).filter((id): id is string => Boolean(id))),
    );

    const [eventRows, reschedRows, evRows, coRows, warrantyRows, techNames] = await Promise.all([
      executor
        .select()
        .from(bookingEvents)
        .where(inArray(bookingEvents.bookingId, bookingIds))
        .orderBy(asc(bookingEvents.createdAt)),
      executor
        .select()
        .from(bookingRescheduleRequests)
        .where(inArray(bookingRescheduleRequests.bookingId, bookingIds))
        .orderBy(desc(bookingRescheduleRequests.createdAt)),
      executor
        .select({
          ev: serviceEvidence,
          originalFilename: fileObjects.originalFilename,
          mimeType: fileObjects.mimeType,
          byteSize: fileObjects.byteSize,
        })
        .from(serviceEvidence)
        .innerJoin(fileObjects, eq(serviceEvidence.fileId, fileObjects.id))
        .where(inArray(serviceEvidence.bookingId, bookingIds))
        .orderBy(asc(serviceEvidence.createdAt)),
      executor
        .select({
          co: changeOrders,
          quotationCode: quotations.code,
        })
        .from(changeOrders)
        .innerJoin(quotations, eq(changeOrders.quotationId, quotations.id))
        .where(inArray(changeOrders.bookingId, bookingIds))
        .orderBy(desc(changeOrders.createdAt)),
      executor
        .select()
        .from(bookingWarrantySnapshots)
        .where(inArray(bookingWarrantySnapshots.bookingId, bookingIds)),
      techUserIds.length > 0
        ? executor
            .select({ userId: userProfiles.userId, fullName: userProfiles.fullName })
            .from(userProfiles)
            .where(inArray(userProfiles.userId, techUserIds))
        : Promise.resolve([]),
    ]);

    const coIds = coRows.map((c) => c.co.id);
    const coItemRows =
      coIds.length > 0
        ? await executor
            .select()
            .from(changeOrderItems)
            .where(inArray(changeOrderItems.changeOrderId, coIds))
            .orderBy(asc(changeOrderItems.sortOrder))
        : [];

    const coItemMap = new Map<string, ChangeOrderItemDto[]>();
    for (const item of coItemRows) {
      if (!coItemMap.has(item.changeOrderId)) coItemMap.set(item.changeOrderId, []);
      coItemMap.get(item.changeOrderId)!.push({
        id: item.id,
        itemType: item.itemType as ChangeOrderItemDto['itemType'],
        description: item.description,
        quantity: item.quantity,
        unitPriceInr: item.unitPriceInr,
        lineTotalInr: item.lineTotalInr,
        sortOrder: item.sortOrder,
      });
    }

    const techNameMap = new Map(techNames.map((t) => [t.userId, t.fullName]));

    const eventMap = new Map<string, BookingEventDto[]>();
    for (const ev of eventRows) {
      if (!eventMap.has(ev.bookingId)) eventMap.set(ev.bookingId, []);
      eventMap.get(ev.bookingId)!.push({
        id: ev.id,
        eventType: ev.eventType,
        fromStatus: ev.fromStatus,
        toStatus: ev.toStatus,
        actorRole: ev.actorRole,
        reasonCode: ev.reasonCode,
        notes: ev.notes,
        createdAt: ev.createdAt.toISOString(),
      });
    }

    const reschedMap = new Map<string, BookingRescheduleRequestDto[]>();
    for (const r of reschedRows) {
      if (!reschedMap.has(r.bookingId)) reschedMap.set(r.bookingId, []);
      reschedMap.get(r.bookingId)!.push({
        id: r.id,
        requestedByUserId: r.requestedByUserId,
        requestedByRole: r.requestedByRole,
        status: r.status as BookingRescheduleRequestDto['status'],
        proposedDateIst: r.proposedDateIst,
        proposedStartLocal: r.proposedStartLocal,
        proposedEndLocal: r.proposedEndLocal,
        reason: r.reason,
        expiresAt: r.expiresAt.toISOString(),
        respondedAt: r.respondedAt ? r.respondedAt.toISOString() : null,
        createdAt: r.createdAt.toISOString(),
      });
    }

    const evMap = new Map<string, ServiceEvidenceDto[]>();
    for (const row of evRows) {
      if (!evMap.has(row.ev.bookingId)) evMap.set(row.ev.bookingId, []);
      evMap.get(row.ev.bookingId)!.push({
        id: row.ev.id,
        fileId: row.ev.fileId,
        evidenceStage: row.ev.evidenceStage as BookingEvidenceStage,
        caption: row.ev.caption,
        originalFilename: row.originalFilename,
        mimeType: row.mimeType,
        byteSize: row.byteSize,
        downloadPath: `/api/v1/files/${row.ev.fileId}`,
        createdAt: row.ev.createdAt.toISOString(),
      });
    }

    const coMap = new Map<string, ChangeOrderDto[]>();
    for (const row of coRows) {
      const bId = row.co.bookingId!;
      if (!coMap.has(bId)) coMap.set(bId, []);
      coMap.get(bId)!.push({
        id: row.co.id,
        code: row.co.code,
        quotationId: row.co.quotationId,
        quotationCode: row.quotationCode,
        bookingId: row.co.bookingId,
        repairRequestId: row.co.repairRequestId,
        proposedByUserId: row.co.proposedByUserId,
        status: row.co.status as ChangeOrderStatus,
        reasonCode: row.co.reasonCode,
        title: row.co.title,
        justification: row.co.justification,
        currency: 'INR',
        additionalSubtotalInr: row.co.additionalSubtotalInr,
        additionalTaxInr: row.co.additionalTaxInr,
        additionalTotalInr: row.co.additionalTotalInr,
        items: coItemMap.get(row.co.id) ?? [],
        expiresAt: row.co.expiresAt.toISOString(),
        decisionNote: row.co.decisionNote,
        respondedAt: row.co.respondedAt ? row.co.respondedAt.toISOString() : null,
        createdAt: row.co.createdAt.toISOString(),
      });
    }

    const warrantyMap = new Map<string, BookingWarrantySnapshotDto>();
    for (const w of warrantyRows) {
      warrantyMap.set(w.bookingId, {
        id: w.id,
        bookingId: w.bookingId,
        warrantyDays: w.warrantyDays,
        warrantyTerms: w.warrantyTerms,
        coveredScope: w.coveredScope,
        excludedScope: w.excludedScope,
        startsAt: w.startsAt.toISOString(),
        expiresAt: w.expiresAt.toISOString(),
      });
    }

    return rows.map((r) => {
      const b = r.booking;
      const isPending = b.status === 'PENDING_ACCEPTANCE';
      const streetLine =
        isPending && !forceShowCustomerOtp
          ? `${b.citySnapshot} · PIN ${b.pincodeSnapshot} (street masked until confirmed)`
          : b.streetLineSnapshot;

      return {
        id: b.id,
        code: b.code,
        bookingMode: b.bookingMode as BookingMode,
        status: b.status as BookingStatus,
        customerId: b.customerId,
        customerName: r.customerName,
        repairRequestId: b.repairRequestId,
        quotationId: b.quotationId,
        quotationCode: r.quotationCode,
        serviceId: b.serviceId,
        serviceCode: r.serviceCode,
        serviceName: r.serviceName,
        organizationId: b.organizationId,
        organizationName: r.orgName,
        assignedTechnicianId: b.assignedTechnicianId,
        assignedTechnicianCode: r.techCode,
        assignedTechnicianName: r.techUserId ? (techNameMap.get(r.techUserId) ?? null) : null,
        currency: 'INR',
        quotedTotalInr: b.quotedTotalInr,
        approvedExtraInr: b.approvedExtraInr,
        finalTotalInr: b.finalTotalInr,
        scheduledDateIst: b.scheduledDateIst,
        scheduledStartLocal: b.scheduledStartLocal,
        scheduledEndLocal: b.scheduledEndLocal,
        scheduledStartAt: b.scheduledStartAt.toISOString(),
        scheduledEndAt: b.scheduledEndAt.toISOString(),
        serviceTimezone: b.serviceTimezone,
        pincodeSnapshot: b.pincodeSnapshot,
        citySnapshot: b.citySnapshot,
        streetLineSnapshot: streetLine,
        checkinOtpLast4: forceShowCustomerOtp ? b.checkinOtpLast4 : null,
        acceptanceDeadlineAt: b.acceptanceDeadlineAt ? b.acceptanceDeadlineAt.toISOString() : null,
        completionSummary: b.completionSummary,
        completionSubmittedAt: b.completionSubmittedAt
          ? b.completionSubmittedAt.toISOString()
          : null,
        completedAt: b.completedAt ? b.completedAt.toISOString() : null,
        cancelledAt: b.cancelledAt ? b.cancelledAt.toISOString() : null,
        events: eventMap.get(b.id) ?? [],
        rescheduleRequests: reschedMap.get(b.id) ?? [],
        evidence: evMap.get(b.id) ?? [],
        changeOrders: coMap.get(b.id) ?? [],
        warranty: warrantyMap.get(b.id) ?? null,
        createdAt: b.createdAt.toISOString(),
        updatedAt: b.updatedAt.toISOString(),
      };
    });
  }

  async createBookingFromQuoteTx(
    tx: BookingsDbTx,
    params: {
      customerId: string;
      repairRequestId: string;
      quotationId: string;
      serviceId: string;
      addressId: string | null;
      organizationId: string | null;
      technicianId: string | null;
      quotedTotalInr: string;
      scheduledDateIst: string;
      scheduledStartLocal: string;
      scheduledEndLocal: string;
      scheduledStartAt: Date;
      scheduledEndAt: Date;
      pincodeSnapshot: string;
      citySnapshot: string;
      streetLineSnapshot: string;
      requestId: string;
      simulateFailureAfterInsert?: boolean;
    },
  ): Promise<string> {
    const existing = await this.findBookingByQuotationId(tx, params.quotationId);
    if (existing) return existing.id;

    // ADR-017: Independent tech -> directly CONFIRMED; Provider Org -> PENDING_ACCEPTANCE
    const isIndependentDirect = Boolean(!params.organizationId && params.technicianId);
    const initialStatus: BookingStatus = isIndependentDirect ? 'CONFIRMED' : 'PENDING_ACCEPTANCE';
    const otp = isIndependentDirect ? generateCheckinOtp() : null;
    const now = new Date();
    const acceptanceDeadlineAt = isIndependentDirect
      ? null
      : new Date(now.getTime() + 2 * 60 * 60_000);

    const [created] = await tx
      .insert(bookings)
      .values({
        code: generateBookingCode(),
        bookingMode: 'QUOTE_LED',
        customerId: params.customerId,
        repairRequestId: params.repairRequestId,
        quotationId: params.quotationId,
        serviceId: params.serviceId,
        addressId: params.addressId,
        organizationId: params.organizationId,
        assignedTechnicianId: isIndependentDirect ? params.technicianId : null,
        status: initialStatus,
        currency: 'INR',
        quotedTotalInr: params.quotedTotalInr,
        approvedExtraInr: '0.00',
        finalTotalInr: params.quotedTotalInr,
        scheduledDateIst: params.scheduledDateIst,
        scheduledStartLocal: params.scheduledStartLocal,
        scheduledEndLocal: params.scheduledEndLocal,
        scheduledStartAt: params.scheduledStartAt,
        scheduledEndAt: params.scheduledEndAt,
        serviceTimezone: 'Asia/Kolkata',
        pincodeSnapshot: params.pincodeSnapshot,
        citySnapshot: params.citySnapshot,
        streetLineSnapshot: params.streetLineSnapshot,
        checkinOtpHash: otp?.hash ?? null,
        checkinOtpLast4: otp?.plain ?? null,
        acceptanceDeadlineAt,
      })
      .returning({ id: bookings.id });

    if (!created) throw new Error('Failed to create booking');

    if (isIndependentDirect && params.technicianId) {
      await tx.insert(bookingAssignments).values({
        bookingId: created.id,
        technicianId: params.technicianId,
        organizationId: params.organizationId,
        assignedByUserId: params.customerId,
        status: 'ACTIVE',
      });
    }

    await tx
      .update(changeOrders)
      .set({ bookingId: created.id })
      .where(eq(changeOrders.quotationId, params.quotationId));

    await tx.insert(bookingEvents).values({
      bookingId: created.id,
      actorUserId: params.customerId,
      actorRole: 'CUSTOMER',
      eventType: isIndependentDirect ? 'BOOKING_CONFIRMED' : 'BOOKING_CREATED',
      fromStatus: null,
      toStatus: initialStatus,
      notes: isIndependentDirect
        ? 'Quote accepted; slot locked atomically for independent technician'
        : 'Quote accepted; awaiting provider organization staff assignment',
    });

    await tx.insert(outboxEvents).values({
      eventId: crypto.randomUUID(),
      eventName: isIndependentDirect ? 'BookingConfirmed' : 'BookingCreated',
      eventVersion: 1,
      aggregateType: 'Booking',
      aggregateId: created.id,
      actorId: params.customerId,
      correlationId: crypto.randomUUID(),
      payload: {
        bookingId: created.id,
        quotationId: params.quotationId,
        status: initialStatus,
        technicianId: isIndependentDirect ? params.technicianId : null,
      },
      status: 'PENDING',
    });

    if (params.simulateFailureAfterInsert) {
      throw new Error('Injected rollback test failure after booking insert');
    }

    return created.id;
  }

  async createFixedPriceBookingTx(
    tx: BookingsDbTx,
    params: {
      customerId: string;
      serviceId: string;
      addressId: string;
      organizationId: string | null;
      technicianId: string | null;
      quotedTotalInr: string;
      scheduledDateIst: string;
      scheduledStartLocal: string;
      scheduledEndLocal: string;
      scheduledStartAt: Date;
      scheduledEndAt: Date;
      pincodeSnapshot: string;
      citySnapshot: string;
      streetLineSnapshot: string;
      requestId: string;
    },
  ): Promise<string> {
    const now = new Date();
    const [created] = await tx
      .insert(bookings)
      .values({
        code: generateBookingCode(),
        bookingMode: 'FIXED_PRICE',
        customerId: params.customerId,
        serviceId: params.serviceId,
        addressId: params.addressId,
        organizationId: params.organizationId,
        assignedTechnicianId: params.technicianId,
        status: 'PENDING_ACCEPTANCE',
        currency: 'INR',
        quotedTotalInr: params.quotedTotalInr,
        approvedExtraInr: '0.00',
        finalTotalInr: params.quotedTotalInr,
        scheduledDateIst: params.scheduledDateIst,
        scheduledStartLocal: params.scheduledStartLocal,
        scheduledEndLocal: params.scheduledEndLocal,
        scheduledStartAt: params.scheduledStartAt,
        scheduledEndAt: params.scheduledEndAt,
        serviceTimezone: 'Asia/Kolkata',
        pincodeSnapshot: params.pincodeSnapshot,
        citySnapshot: params.citySnapshot,
        streetLineSnapshot: params.streetLineSnapshot,
        acceptanceDeadlineAt: new Date(now.getTime() + 2 * 60 * 60_000),
      })
      .returning({ id: bookings.id });

    if (!created) throw new Error('Failed to create fixed-price booking');

    await tx.insert(bookingEvents).values({
      bookingId: created.id,
      actorUserId: params.customerId,
      actorRole: 'CUSTOMER',
      eventType: 'BOOKING_CREATED',
      fromStatus: null,
      toStatus: 'PENDING_ACCEPTANCE',
      notes: 'Fixed-price booking created awaiting specialist acceptance',
    });

    await tx.insert(outboxEvents).values({
      eventId: crypto.randomUUID(),
      eventName: 'BookingCreated',
      eventVersion: 1,
      aggregateType: 'Booking',
      aggregateId: created.id,
      actorId: params.customerId,
      correlationId: crypto.randomUUID(),
      payload: {
        bookingId: created.id,
        mode: 'FIXED_PRICE',
        serviceId: params.serviceId,
      },
      status: 'PENDING',
    });

    await tx.insert(auditLogs).values({
      actorUserId: params.customerId,
      actorRole: 'CUSTOMER',
      action: 'BOOKING_CREATED',
      entityType: 'Booking',
      entityId: created.id,
      requestId: params.requestId,
      newValue: { quotedTotalInr: params.quotedTotalInr, bookingMode: 'FIXED_PRICE' },
    });

    return created.id;
  }

  async acceptOrAssignBookingTx(
    tx: BookingsDbTx,
    params: {
      bookingId: string;
      targetTechnicianId: string;
      actorUserId: string;
      actorRole: string;
      requestId: string;
      simulateFailureBeforeCommit?: boolean;
    },
  ): Promise<void> {
    // Lock booking row exclusively
    const locked = await tx.execute(
      sql`SELECT id, status, organization_id, assigned_technician_id, acceptance_deadline_at FROM bookings WHERE id = ${params.bookingId} FOR UPDATE`,
    );
    const row = locked.rows[0] as
      | {
          id: string;
          status: string;
          organization_id: string | null;
          assigned_technician_id: string | null;
          acceptance_deadline_at: Date | null;
        }
      | undefined;

    if (!row) throw new NotFoundError('Booking not found');
    assertTransition('Booking', BOOKING_TRANSITIONS, row.status as BookingStatus, 'CONFIRMED');

    if (row.assigned_technician_id && row.assigned_technician_id !== params.targetTechnicianId) {
      throw new ConflictError(
        'INVALID_STATE_TRANSITION',
        'Booking is pre-assigned to a different technician',
      );
    }

    if (row.acceptance_deadline_at && new Date(row.acceptance_deadline_at) <= new Date()) {
      throw new ConflictError('INVALID_STATE_TRANSITION', 'Booking acceptance TTL has elapsed');
    }

    // Lock technician profile cleanly before slot assignment
    await tx.execute(
      sql`SELECT id FROM technician_profiles WHERE id = ${params.targetTechnicianId} FOR UPDATE`,
    );

    const otp = generateCheckinOtp();
    const now = new Date();

    // Active partial unique index guarantees at most 1 ACTIVE exclusive assignment (#4, #7)
    await tx.insert(bookingAssignments).values({
      bookingId: params.bookingId,
      technicianId: params.targetTechnicianId,
      organizationId: row.organization_id,
      assignedByUserId: params.actorUserId,
      status: 'ACTIVE',
    });

    // PostgreSQL btree_gist EXCLUDE constraint guarantees zero temporal slot overlaps (#8)
    await tx
      .update(bookings)
      .set({
        assignedTechnicianId: params.targetTechnicianId,
        status: 'CONFIRMED',
        checkinOtpHash: otp.hash,
        checkinOtpLast4: otp.plain,
        updatedAt: now,
      })
      .where(eq(bookings.id, params.bookingId));

    await tx.insert(bookingEvents).values({
      bookingId: params.bookingId,
      actorUserId: params.actorUserId,
      actorRole: params.actorRole,
      eventType: 'BOOKING_CONFIRMED',
      fromStatus: row.status,
      toStatus: 'CONFIRMED',
      notes: 'Technician assigned and slot locked atomically via btree_gist',
    });

    await tx.insert(auditLogs).values({
      actorUserId: params.actorUserId,
      actorRole: params.actorRole,
      action: 'BOOKING_CONFIRMED',
      entityType: 'Booking',
      entityId: params.bookingId,
      requestId: params.requestId,
      newValue: { assignedTechnicianId: params.targetTechnicianId },
    });

    await tx.insert(outboxEvents).values({
      eventId: crypto.randomUUID(),
      eventName: 'BookingConfirmed',
      eventVersion: 1,
      aggregateType: 'Booking',
      aggregateId: params.bookingId,
      actorId: params.actorUserId,
      correlationId: crypto.randomUUID(),
      payload: {
        bookingId: params.bookingId,
        technicianId: params.targetTechnicianId,
      },
      status: 'PENDING',
    });

    if (params.simulateFailureBeforeCommit) {
      throw new Error('Injected transactional rollback check');
    }
  }

  async createRescheduleRequestTx(
    tx: BookingsDbTx,
    params: {
      bookingId: string;
      requestedByUserId: string;
      requestedByRole: string;
      proposedDateIst: string;
      proposedStartLocal: string;
      proposedEndLocal: string;
      proposedStartAt: Date;
      proposedEndAt: Date;
      reason: string;
      requestId: string;
    },
  ): Promise<void> {
    const now = new Date();
    const [resched] = await tx
      .insert(bookingRescheduleRequests)
      .values({
        bookingId: params.bookingId,
        requestedByUserId: params.requestedByUserId,
        requestedByRole: params.requestedByRole,
        status: 'PENDING',
        proposedDateIst: params.proposedDateIst,
        proposedStartLocal: params.proposedStartLocal,
        proposedEndLocal: params.proposedEndLocal,
        proposedStartAt: params.proposedStartAt,
        proposedEndAt: params.proposedEndAt,
        reason: params.reason,
        expiresAt: new Date(now.getTime() + 12 * 60 * 60_000),
      })
      .returning({ id: bookingRescheduleRequests.id });

    await tx.insert(bookingEvents).values({
      bookingId: params.bookingId,
      actorUserId: params.requestedByUserId,
      actorRole: params.requestedByRole,
      eventType: 'BOOKING_RESCHEDULE_REQUESTED',
      notes: `${params.proposedDateIst} ${params.proposedStartLocal}-${params.proposedEndLocal}: ${params.reason}`,
      metadata: { rescheduleId: resched?.id },
    });

    await tx.insert(outboxEvents).values({
      eventId: crypto.randomUUID(),
      eventName: 'BookingRescheduleRequested',
      eventVersion: 1,
      aggregateType: 'Booking',
      aggregateId: params.bookingId,
      actorId: params.requestedByUserId,
      correlationId: crypto.randomUUID(),
      payload: {
        bookingId: params.bookingId,
        rescheduleId: resched?.id,
        proposedDateIst: params.proposedDateIst,
      },
      status: 'PENDING',
    });

    await tx.insert(auditLogs).values({
      actorUserId: params.requestedByUserId,
      actorRole: params.requestedByRole,
      action: 'BOOKING_RESCHEDULE_REQUESTED',
      entityType: 'Booking',
      entityId: params.bookingId,
      requestId: params.requestId,
    });
  }

  async respondRescheduleTx(
    tx: BookingsDbTx,
    params: {
      rescheduleId: string;
      actorUserId: string;
      actorRole: string;
      decision: 'APPROVED' | 'REJECTED';
      requestId: string;
    },
  ): Promise<string> {
    const [reqRow] = await tx
      .select()
      .from(bookingRescheduleRequests)
      .where(eq(bookingRescheduleRequests.id, params.rescheduleId))
      .for('update');

    if (!reqRow) throw new NotFoundError('Reschedule request not found');
    if (reqRow.status !== 'PENDING') {
      throw new ConflictError(
        'INVALID_STATE_TRANSITION',
        'Reschedule request is no longer PENDING',
      );
    }

    const now = new Date();
    const [bookingRow] = await tx
      .select()
      .from(bookings)
      .where(eq(bookings.id, reqRow.bookingId))
      .for('update');
    if (!bookingRow) throw new NotFoundError('Booking not found');

    if (params.decision === 'APPROVED') {
      if (!['PENDING_ACCEPTANCE', 'CONFIRMED'].includes(bookingRow.status)) {
        throw new ConflictError(
          'INVALID_STATE_TRANSITION',
          `Booking in ${bookingRow.status} cannot be rescheduled`,
        );
      }

      // btree_gist EXCLUDE constraint atomically checks new scheduled window
      await tx
        .update(bookings)
        .set({
          scheduledDateIst: reqRow.proposedDateIst,
          scheduledStartLocal: reqRow.proposedStartLocal,
          scheduledEndLocal: reqRow.proposedEndLocal,
          scheduledStartAt: reqRow.proposedStartAt,
          scheduledEndAt: reqRow.proposedEndAt,
          updatedAt: now,
        })
        .where(eq(bookings.id, bookingRow.id));
    }

    await tx
      .update(bookingRescheduleRequests)
      .set({
        status: params.decision,
        respondedByUserId: params.actorUserId,
        respondedAt: now,
      })
      .where(eq(bookingRescheduleRequests.id, reqRow.id));

    await tx.insert(bookingEvents).values({
      bookingId: bookingRow.id,
      actorUserId: params.actorUserId,
      actorRole: params.actorRole,
      eventType:
        params.decision === 'APPROVED' ? 'BOOKING_RESCHEDULED' : 'BOOKING_RESCHEDULE_REJECTED',
      fromStatus: bookingRow.status,
      toStatus: bookingRow.status,
      notes: `Reschedule ${params.decision} for ${reqRow.proposedDateIst} ${reqRow.proposedStartLocal}-${reqRow.proposedEndLocal}`,
    });

    if (params.decision === 'APPROVED') {
      await tx.insert(outboxEvents).values({
        eventId: crypto.randomUUID(),
        eventName: 'BookingRescheduled',
        eventVersion: 1,
        aggregateType: 'Booking',
        aggregateId: bookingRow.id,
        actorId: params.actorUserId,
        correlationId: crypto.randomUUID(),
        payload: {
          bookingId: bookingRow.id,
          proposedDateIst: reqRow.proposedDateIst,
        },
        status: 'PENDING',
      });
    }

    await tx.insert(auditLogs).values({
      actorUserId: params.actorUserId,
      actorRole: params.actorRole,
      action:
        params.decision === 'APPROVED'
          ? 'BOOKING_RESCHEDULE_APPROVED'
          : 'BOOKING_RESCHEDULE_REJECTED',
      entityType: 'Booking',
      entityId: bookingRow.id,
      requestId: params.requestId,
    });

    return bookingRow.id;
  }

  async cancelBookingTx(
    tx: BookingsDbTx,
    params: {
      bookingId: string;
      actorUserId: string;
      actorRole: string;
      reasonCode: string;
      notes: string;
      requestId: string;
    },
  ): Promise<void> {
    const [locked] = await tx
      .select()
      .from(bookings)
      .where(eq(bookings.id, params.bookingId))
      .for('update');
    if (!locked) throw new NotFoundError('Booking not found');

    assertTransition('Booking', BOOKING_TRANSITIONS, locked.status as BookingStatus, 'CANCELLED');

    const now = new Date();
    const isLate = isWithinLateCancelCutoff(locked.scheduledStartAt, now);

    await tx
      .update(bookings)
      .set({
        status: 'CANCELLED',
        cancelledAt: now,
        updatedAt: now,
      })
      .where(eq(bookings.id, params.bookingId));

    await tx
      .update(bookingAssignments)
      .set({ status: 'RELEASED', releasedAt: now })
      .where(
        and(
          eq(bookingAssignments.bookingId, params.bookingId),
          eq(bookingAssignments.status, 'ACTIVE'),
        ),
      );

    await tx.insert(bookingCancellationRecords).values({
      bookingId: params.bookingId,
      cancelledByUserId: params.actorUserId,
      cancelledByRole: params.actorRole,
      reasonCode: params.reasonCode,
      notes: params.notes,
      isLateCancellation: isLate,
      cancelledAt: now,
    });

    await tx.insert(bookingEvents).values({
      bookingId: params.bookingId,
      actorUserId: params.actorUserId,
      actorRole: params.actorRole,
      eventType: 'BOOKING_CANCELLED',
      fromStatus: locked.status,
      toStatus: 'CANCELLED',
      reasonCode: params.reasonCode,
      notes: params.notes,
    });

    await tx.insert(outboxEvents).values({
      eventId: crypto.randomUUID(),
      eventName: 'BookingCancelled',
      eventVersion: 1,
      aggregateType: 'Booking',
      aggregateId: params.bookingId,
      actorId: params.actorUserId,
      correlationId: crypto.randomUUID(),
      payload: {
        bookingId: params.bookingId,
        reasonCode: params.reasonCode,
        isLateCancellation: isLate,
      },
      status: 'PENDING',
    });

    await tx.insert(auditLogs).values({
      actorUserId: params.actorUserId,
      actorRole: params.actorRole,
      action: 'BOOKING_CANCELLED',
      entityType: 'Booking',
      entityId: params.bookingId,
      requestId: params.requestId,
      reason: params.notes,
    });
  }

  async startJobTx(
    tx: BookingsDbTx,
    params: {
      bookingId: string;
      actorUserId: string;
      otp: string;
      requestId: string;
    },
  ): Promise<void> {
    const [locked] = await tx
      .select()
      .from(bookings)
      .where(eq(bookings.id, params.bookingId))
      .for('update');
    if (!locked) throw new NotFoundError('Booking not found');

    assertTransition('Booking', BOOKING_TRANSITIONS, locked.status as BookingStatus, 'IN_PROGRESS');

    if (!locked.checkinOtpHash || hashCheckinOtp(params.otp) !== locked.checkinOtpHash) {
      throw new ForbiddenError('FORBIDDEN_RESOURCE', 'Invalid 4-digit customer check-in OTP');
    }

    const now = new Date();
    await tx
      .update(bookings)
      .set({ status: 'IN_PROGRESS', updatedAt: now })
      .where(eq(bookings.id, params.bookingId));

    await tx.insert(bookingEvents).values({
      bookingId: params.bookingId,
      actorUserId: params.actorUserId,
      actorRole: 'TECHNICIAN',
      eventType: 'JOB_STARTED',
      fromStatus: 'CONFIRMED',
      toStatus: 'IN_PROGRESS',
      notes: 'Customer check-in OTP verified',
    });

    await tx.insert(outboxEvents).values({
      eventId: crypto.randomUUID(),
      eventName: 'JobStarted',
      eventVersion: 1,
      aggregateType: 'Booking',
      aggregateId: params.bookingId,
      actorId: params.actorUserId,
      correlationId: crypto.randomUUID(),
      payload: { bookingId: params.bookingId },
      status: 'PENDING',
    });

    await tx.insert(auditLogs).values({
      actorUserId: params.actorUserId,
      actorRole: 'TECHNICIAN',
      action: 'JOB_STARTED',
      entityType: 'Booking',
      entityId: params.bookingId,
      requestId: params.requestId,
    });
  }

  async insertServiceEvidenceTx(
    tx: BookingsDbTx,
    params: {
      bookingId: string;
      fileId: string;
      uploadedByUserId: string;
      stage: BookingEvidenceStage;
      caption?: string;
    },
  ): Promise<string> {
    const [created] = await tx
      .insert(serviceEvidence)
      .values({
        bookingId: params.bookingId,
        fileId: params.fileId,
        uploadedByUserId: params.uploadedByUserId,
        evidenceStage: params.stage,
        caption: params.caption ?? null,
      })
      .returning({ id: serviceEvidence.id });
    if (!created) throw new Error('Failed to record service evidence');
    return created.id;
  }

  async submitCompletionTx(
    tx: BookingsDbTx,
    params: {
      bookingId: string;
      actorUserId: string;
      summary: string;
      requestId: string;
    },
  ): Promise<void> {
    const [locked] = await tx
      .select()
      .from(bookings)
      .where(eq(bookings.id, params.bookingId))
      .for('update');
    if (!locked) throw new NotFoundError('Booking not found');

    assertTransition(
      'Booking',
      BOOKING_TRANSITIONS,
      locked.status as BookingStatus,
      'COMPLETION_PENDING',
    );

    const [afterPhoto] = await tx
      .select({ id: serviceEvidence.id })
      .from(serviceEvidence)
      .where(
        and(
          eq(serviceEvidence.bookingId, params.bookingId),
          eq(serviceEvidence.evidenceStage, 'AFTER'),
        ),
      )
      .limit(1);

    if (!afterPhoto) {
      throw new ValidationError(
        'At least one AFTER service evidence photo must be uploaded before submitting completion',
      );
    }

    const now = new Date();
    await tx
      .update(bookings)
      .set({
        status: 'COMPLETION_PENDING',
        completionSummary: params.summary,
        completionSubmittedAt: now,
        updatedAt: now,
      })
      .where(eq(bookings.id, params.bookingId));

    await tx.insert(bookingEvents).values({
      bookingId: params.bookingId,
      actorUserId: params.actorUserId,
      actorRole: 'TECHNICIAN',
      eventType: 'JOB_COMPLETION_SUBMITTED',
      fromStatus: 'IN_PROGRESS',
      toStatus: 'COMPLETION_PENDING',
      notes: params.summary,
    });

    await tx.insert(outboxEvents).values({
      eventId: crypto.randomUUID(),
      eventName: 'JobCompletionSubmitted',
      eventVersion: 1,
      aggregateType: 'Booking',
      aggregateId: params.bookingId,
      actorId: params.actorUserId,
      correlationId: crypto.randomUUID(),
      payload: { bookingId: params.bookingId },
      status: 'PENDING',
    });

    await tx.insert(auditLogs).values({
      actorUserId: params.actorUserId,
      actorRole: 'TECHNICIAN',
      action: 'JOB_COMPLETION_SUBMITTED',
      entityType: 'Booking',
      entityId: params.bookingId,
      requestId: params.requestId,
    });
  }

  async confirmCompletionTx(
    tx: BookingsDbTx,
    params: {
      bookingId: string;
      customerId: string;
      requestId: string;
    },
  ): Promise<void> {
    const [locked] = await tx
      .select()
      .from(bookings)
      .where(eq(bookings.id, params.bookingId))
      .for('update');
    if (!locked) throw new NotFoundError('Booking not found');

    assertTransition('Booking', BOOKING_TRANSITIONS, locked.status as BookingStatus, 'COMPLETED');

    // Sum ONLY APPROVED Change Orders (#12)
    const approvedCos = await tx
      .select({ additionalTotalInr: changeOrders.additionalTotalInr })
      .from(changeOrders)
      .where(
        and(eq(changeOrders.bookingId, params.bookingId), eq(changeOrders.status, 'APPROVED')),
      );

    let approvedExtra = new Decimal(0);
    for (const co of approvedCos) {
      approvedExtra = approvedExtra.plus(new Decimal(co.additionalTotalInr));
    }
    const finalTotal = new Decimal(locked.quotedTotalInr).plus(approvedExtra);
    const now = new Date();

    await tx
      .update(bookings)
      .set({
        status: 'COMPLETED',
        approvedExtraInr: approvedExtra.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2),
        finalTotalInr: finalTotal.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2),
        completedAt: now,
        updatedAt: now,
      })
      .where(eq(bookings.id, params.bookingId));

    // Issue immutable warranty snapshot from linked quotation or catalog service default
    let warrantyDays = 30;
    let warrantyTerms = 'Standard workmanship warranty on serviced components';
    if (locked.quotationId) {
      const [q] = await tx
        .select({ warrantyDays: quotations.warrantyDays, warrantyTerms: quotations.warrantyTerms })
        .from(quotations)
        .where(eq(quotations.id, locked.quotationId))
        .limit(1);
      if (q) {
        warrantyDays = q.warrantyDays;
        warrantyTerms = q.warrantyTerms;
      }
    } else {
      const [srv] = await tx
        .select({ defaultWarrantyDays: services.defaultWarrantyDays })
        .from(services)
        .where(eq(services.id, locked.serviceId))
        .limit(1);
      if (srv) warrantyDays = srv.defaultWarrantyDays;
    }

    const expiresAt = new Date(now.getTime() + warrantyDays * 86_400_000);
    await tx.insert(bookingWarrantySnapshots).values({
      bookingId: params.bookingId,
      warrantyDays,
      warrantyTerms,
      coveredScope:
        'Labour and workmanship directly related to invoiced line items and approved change orders',
      excludedScope: 'Customer-supplied unverified parts or unrelated downstream faults',
      startsAt: now,
      expiresAt,
    });

    await tx.insert(bookingEvents).values({
      bookingId: params.bookingId,
      actorUserId: params.customerId,
      actorRole: 'CUSTOMER',
      eventType: 'JOB_COMPLETED',
      fromStatus: 'COMPLETION_PENDING',
      toStatus: 'COMPLETED',
      notes: `Completion confirmed; ${warrantyDays}-day warranty issued`,
    });

    await tx.insert(outboxEvents).values({
      eventId: crypto.randomUUID(),
      eventName: 'JobCompleted',
      eventVersion: 1,
      aggregateType: 'Booking',
      aggregateId: params.bookingId,
      actorId: params.customerId,
      correlationId: crypto.randomUUID(),
      payload: {
        bookingId: params.bookingId,
        finalTotalInr: finalTotal.toFixed(2),
        warrantyDays,
      },
      status: 'PENDING',
    });

    await tx.insert(auditLogs).values({
      actorUserId: params.customerId,
      actorRole: 'CUSTOMER',
      action: 'JOB_COMPLETED',
      entityType: 'Booking',
      entityId: params.bookingId,
      requestId: params.requestId,
    });
  }

  async reportNoShowTx(
    tx: BookingsDbTx,
    params: {
      bookingId: string;
      reportedByUserId: string;
      actorRole: string;
      noShowParty: 'TECHNICIAN' | 'CUSTOMER';
      reasonCode: string;
      notes: string;
      requestId: string;
    },
  ): Promise<void> {
    const [locked] = await tx
      .select()
      .from(bookings)
      .where(eq(bookings.id, params.bookingId))
      .for('update');
    if (!locked) throw new NotFoundError('Booking not found');

    assertTransition('Booking', BOOKING_TRANSITIONS, locked.status as BookingStatus, 'NO_SHOW');

    const now = new Date();
    await tx
      .update(bookings)
      .set({ status: 'NO_SHOW', updatedAt: now })
      .where(eq(bookings.id, params.bookingId));

    await tx
      .update(bookingAssignments)
      .set({ status: 'RELEASED', releasedAt: now })
      .where(
        and(
          eq(bookingAssignments.bookingId, params.bookingId),
          eq(bookingAssignments.status, 'ACTIVE'),
        ),
      );

    await tx.insert(noShowRecords).values({
      bookingId: params.bookingId,
      reportedByUserId: params.reportedByUserId,
      noShowParty: params.noShowParty,
      reasonCode: params.reasonCode,
      notes: params.notes,
      verifiedAt: now,
    });

    await tx.insert(bookingEvents).values({
      bookingId: params.bookingId,
      actorUserId: params.reportedByUserId,
      actorRole: params.actorRole,
      eventType: 'BOOKING_NO_SHOW',
      fromStatus: locked.status,
      toStatus: 'NO_SHOW',
      reasonCode: params.reasonCode,
      notes: params.notes,
    });

    await tx.insert(auditLogs).values({
      actorUserId: params.reportedByUserId,
      actorRole: params.actorRole,
      action: 'BOOKING_NO_SHOW',
      entityType: 'Booking',
      entityId: params.bookingId,
      requestId: params.requestId,
      reason: params.notes,
    });
  }

  async failServiceTx(
    tx: BookingsDbTx,
    params: {
      bookingId: string;
      actorUserId: string;
      reasonCode: string;
      notes: string;
      requestId: string;
    },
  ): Promise<void> {
    const [locked] = await tx
      .select()
      .from(bookings)
      .where(eq(bookings.id, params.bookingId))
      .for('update');
    if (!locked) throw new NotFoundError('Booking not found');

    assertTransition(
      'Booking',
      BOOKING_TRANSITIONS,
      locked.status as BookingStatus,
      'FAILED_SERVICE',
    );

    const now = new Date();
    await tx
      .update(bookings)
      .set({ status: 'FAILED_SERVICE', updatedAt: now })
      .where(eq(bookings.id, params.bookingId));

    await tx.insert(bookingEvents).values({
      bookingId: params.bookingId,
      actorUserId: params.actorUserId,
      actorRole: 'TECHNICIAN',
      eventType: 'BOOKING_FAILED_SERVICE',
      fromStatus: locked.status,
      toStatus: 'FAILED_SERVICE',
      reasonCode: params.reasonCode,
      notes: params.notes,
    });

    await tx.insert(auditLogs).values({
      actorUserId: params.actorUserId,
      actorRole: 'TECHNICIAN',
      action: 'BOOKING_FAILED_SERVICE',
      entityType: 'Booking',
      entityId: params.bookingId,
      requestId: params.requestId,
      reason: params.notes,
    });
  }

  async getWarrantyByBookingId(bookingId: string): Promise<BookingWarrantySnapshotDto | null> {
    const [w] = await this.db
      .select()
      .from(bookingWarrantySnapshots)
      .where(eq(bookingWarrantySnapshots.bookingId, bookingId))
      .limit(1);

    if (!w) return null;
    return {
      id: w.id,
      bookingId: w.bookingId,
      warrantyDays: w.warrantyDays,
      warrantyTerms: w.warrantyTerms,
      coveredScope: w.coveredScope,
      excludedScope: w.excludedScope,
      startsAt: w.startsAt.toISOString(),
      expiresAt: w.expiresAt.toISOString(),
    };
  }
}
