import crypto from 'node:crypto';
import { Decimal } from 'decimal.js';
import { and, asc, desc, eq, inArray, lte, ne, sql } from 'drizzle-orm';
import type {
  ChangeOrderDto,
  ChangeOrderItemDto,
  ChangeOrderStatus,
  QuotationDto,
  QuotationLineItemDto,
  QuotationStatus,
} from '@fixloop/contracts';
import { ConflictError, NotFoundError } from '@fixloop/shared-kernel';
import type { Database } from '../../shared/db/client.js';
import {
  auditLogs,
  changeOrderItems,
  changeOrders,
  matchingCandidates,
  organizations,
  outboxEvents,
  quotationItems,
  quotations,
  repairRequests,
  technicianProfiles,
  userProfiles,
} from '../../shared/db/schema/index.js';
import type {
  ComputedChangeOrderLineItem,
  ComputedQuotationLineItem,
} from './quotations.pricing.js';

export type QuotationsDbTx = Parameters<Parameters<Database['transaction']>[0]>[0];

export function generateQuotationCode(): string {
  return `QUO-${crypto.randomInt(1000, 9999)}`;
}

export function generateChangeOrderCode(): string {
  return `CO-${crypto.randomInt(1000, 9999)}`;
}

export class QuotationsRepository {
  constructor(private readonly db: Database) {}

  async runInTx<T>(fn: (tx: QuotationsDbTx) => Promise<T>): Promise<T> {
    try {
      return await this.db.transaction(fn);
    } catch (err) {
      const rec = err as { code?: unknown; cause?: { code?: unknown } };
      const pgCode = typeof rec?.code === 'string' ? rec.code : rec?.cause?.code;
      if (pgCode === '23P01') {
        throw new ConflictError(
          'BOOKING_SLOT_CONFLICT',
          'Technician already has a confirmed booking overlapping this IST slot',
        );
      }
      throw err;
    }
  }

  async findTechnicianCandidateForRequest(repairRequestId: string, technicianId: string) {
    const [row] = await this.db
      .select({
        candidateId: matchingCandidates.id,
        candidateStatus: matchingCandidates.status,
        expiresAt: matchingCandidates.expiresAt,
        organizationId: matchingCandidates.organizationId,
        requestStatus: repairRequests.status,
        customerId: repairRequests.customerId,
      })
      .from(matchingCandidates)
      .innerJoin(repairRequests, eq(matchingCandidates.repairRequestId, repairRequests.id))
      .where(
        and(
          eq(matchingCandidates.repairRequestId, repairRequestId),
          eq(matchingCandidates.technicianId, technicianId),
        ),
      )
      .limit(1);

    return row ?? null;
  }

  async findRawQuotationWithRequest(executor: Database | QuotationsDbTx, quotationId: string) {
    const [row] = await executor
      .select({
        quotation: quotations,
        customerId: repairRequests.customerId,
        requestStatus: repairRequests.status,
        requestCode: repairRequests.code,
      })
      .from(quotations)
      .innerJoin(repairRequests, eq(quotations.repairRequestId, repairRequests.id))
      .where(eq(quotations.id, quotationId))
      .limit(1);

    return row ?? null;
  }

  async findRawChangeOrderWithRequest(executor: Database | QuotationsDbTx, changeOrderId: string) {
    const [row] = await executor
      .select({
        changeOrder: changeOrders,
        customerId: repairRequests.customerId,
        quotationCode: quotations.code,
      })
      .from(changeOrders)
      .innerJoin(quotations, eq(changeOrders.quotationId, quotations.id))
      .innerJoin(repairRequests, eq(changeOrders.repairRequestId, repairRequests.id))
      .where(eq(changeOrders.id, changeOrderId))
      .limit(1);

    return row ?? null;
  }

  private async hydrateQuotationDtos(
    executor: Database | QuotationsDbTx,
    rows: Array<{
      quotation: typeof quotations.$inferSelect;
      requestCode: string;
      technicianCode: string | null;
      technicianName: string | null;
      organizationName: string | null;
    }>,
  ): Promise<QuotationDto[]> {
    if (rows.length === 0) return [];
    const qIds = rows.map((r) => r.quotation.id);

    const itemRows = await executor
      .select()
      .from(quotationItems)
      .where(inArray(quotationItems.quotationId, qIds))
      .orderBy(asc(quotationItems.sortOrder));

    const itemMap = new Map<string, QuotationLineItemDto[]>();
    for (const item of itemRows) {
      if (!itemMap.has(item.quotationId)) itemMap.set(item.quotationId, []);
      itemMap.get(item.quotationId)!.push({
        id: item.id,
        itemType: item.itemType as QuotationLineItemDto['itemType'],
        description: item.description,
        quantity: item.quantity,
        unitPriceInr: item.unitPriceInr,
        lineTotalInr: item.lineTotalInr,
        sortOrder: item.sortOrder,
      });
    }

    return rows.map(
      ({ quotation: q, requestCode, technicianCode, technicianName, organizationName }) => ({
        id: q.id,
        code: q.code,
        repairRequestId: q.repairRequestId,
        requestCode,
        technicianId: q.technicianId,
        technicianCode,
        technicianName,
        organizationId: q.organizationId,
        organizationName,
        createdByUserId: q.createdByUserId,
        parentQuotationId: q.parentQuotationId,
        version: q.version,
        status: q.status as QuotationStatus,
        currency: 'INR',
        visitFeeInr: q.visitFeeInr,
        labourSubtotalInr: q.labourSubtotalInr,
        partsSubtotalInr: q.partsSubtotalInr,
        discountInr: q.discountInr,
        taxInr: q.taxInr,
        totalInr: q.totalInr,
        warrantyDays: q.warrantyDays,
        warrantyTerms: q.warrantyTerms,
        scopeNotes: q.scopeNotes,
        revisionNote: q.revisionNote,
        decisionReason: q.decisionReason,
        proposedStartAt: q.proposedStartAt ? q.proposedStartAt.toISOString() : null,
        proposedEndAt: q.proposedEndAt ? q.proposedEndAt.toISOString() : null,
        validUntil: q.validUntil.toISOString(),
        acceptedSnapshot: (q.acceptedSnapshot as Record<string, unknown> | null) ?? null,
        items: itemMap.get(q.id) ?? [],
        submittedAt: q.submittedAt ? q.submittedAt.toISOString() : null,
        acceptedAt: q.acceptedAt ? q.acceptedAt.toISOString() : null,
        rejectedAt: q.rejectedAt ? q.rejectedAt.toISOString() : null,
        createdAt: q.createdAt.toISOString(),
        updatedAt: q.updatedAt.toISOString(),
      }),
    );
  }

  async loadQuotationDto(
    executor: Database | QuotationsDbTx,
    quotationId: string,
  ): Promise<QuotationDto | null> {
    const rows = await executor
      .select({
        quotation: quotations,
        requestCode: repairRequests.code,
        technicianCode: technicianProfiles.code,
        technicianName: userProfiles.fullName,
        organizationName: organizations.legalName,
      })
      .from(quotations)
      .innerJoin(repairRequests, eq(quotations.repairRequestId, repairRequests.id))
      .leftJoin(technicianProfiles, eq(quotations.technicianId, technicianProfiles.id))
      .leftJoin(userProfiles, eq(technicianProfiles.userId, userProfiles.userId))
      .leftJoin(organizations, eq(quotations.organizationId, organizations.id))
      .where(eq(quotations.id, quotationId))
      .limit(1);

    const dtos = await this.hydrateQuotationDtos(executor, rows);
    return dtos[0] ?? null;
  }

  async listQuotationsForRequest(
    repairRequestId: string,
    technicianFilterId?: string,
  ): Promise<QuotationDto[]> {
    const conditions = [eq(quotations.repairRequestId, repairRequestId)];
    if (technicianFilterId) {
      conditions.push(eq(quotations.technicianId, technicianFilterId));
    }

    const rows = await this.db
      .select({
        quotation: quotations,
        requestCode: repairRequests.code,
        technicianCode: technicianProfiles.code,
        technicianName: userProfiles.fullName,
        organizationName: organizations.legalName,
      })
      .from(quotations)
      .innerJoin(repairRequests, eq(quotations.repairRequestId, repairRequests.id))
      .leftJoin(technicianProfiles, eq(quotations.technicianId, technicianProfiles.id))
      .leftJoin(userProfiles, eq(technicianProfiles.userId, userProfiles.userId))
      .leftJoin(organizations, eq(quotations.organizationId, organizations.id))
      .where(and(...conditions))
      .orderBy(desc(quotations.createdAt), desc(quotations.version));

    return this.hydrateQuotationDtos(this.db, rows);
  }

  async listQuotationsForTechnician(technicianId: string): Promise<QuotationDto[]> {
    const rows = await this.db
      .select({
        quotation: quotations,
        requestCode: repairRequests.code,
        technicianCode: technicianProfiles.code,
        technicianName: userProfiles.fullName,
        organizationName: organizations.legalName,
      })
      .from(quotations)
      .innerJoin(repairRequests, eq(quotations.repairRequestId, repairRequests.id))
      .leftJoin(technicianProfiles, eq(quotations.technicianId, technicianProfiles.id))
      .leftJoin(userProfiles, eq(technicianProfiles.userId, userProfiles.userId))
      .leftJoin(organizations, eq(quotations.organizationId, organizations.id))
      .where(eq(quotations.technicianId, technicianId))
      .orderBy(desc(quotations.createdAt));

    return this.hydrateQuotationDtos(this.db, rows);
  }

  async createQuotationTx(
    tx: QuotationsDbTx,
    params: {
      code: string;
      repairRequestId: string;
      technicianId: string;
      organizationId: string | null;
      createdByUserId: string;
      parentQuotationId: string | null;
      version: number;
      status: 'DRAFT' | 'SUBMITTED';
      visitFeeInr: string;
      labourSubtotalInr: string;
      partsSubtotalInr: string;
      discountInr: string;
      taxInr: string;
      totalInr: string;
      warrantyDays: number;
      warrantyTerms: string;
      scopeNotes: string;
      proposedStartAt: Date | null;
      proposedEndAt: Date | null;
      validUntil: Date;
      items: ComputedQuotationLineItem[];
      requestId: string;
    },
  ): Promise<string> {
    const now = new Date();

    if (params.status === 'SUBMITTED') {
      await tx
        .update(quotations)
        .set({ status: 'SUPERSEDED', updatedAt: now })
        .where(
          and(
            eq(quotations.repairRequestId, params.repairRequestId),
            eq(quotations.technicianId, params.technicianId),
            eq(quotations.status, 'SUBMITTED'),
          ),
        );
    }

    const [created] = await tx
      .insert(quotations)
      .values({
        code: params.code,
        repairRequestId: params.repairRequestId,
        technicianId: params.technicianId,
        organizationId: params.organizationId,
        createdByUserId: params.createdByUserId,
        parentQuotationId: params.parentQuotationId,
        version: params.version,
        status: params.status,
        currency: 'INR',
        visitFeeInr: params.visitFeeInr,
        labourSubtotalInr: params.labourSubtotalInr,
        partsSubtotalInr: params.partsSubtotalInr,
        discountInr: params.discountInr,
        taxInr: params.taxInr,
        totalInr: params.totalInr,
        warrantyDays: params.warrantyDays,
        warrantyTerms: params.warrantyTerms,
        scopeNotes: params.scopeNotes,
        proposedStartAt: params.proposedStartAt,
        proposedEndAt: params.proposedEndAt,
        validUntil: params.validUntil,
        submittedAt: params.status === 'SUBMITTED' ? now : null,
      })
      .returning({ id: quotations.id });

    if (!created) throw new Error('Failed to insert quotation');

    await tx.insert(quotationItems).values(
      params.items.map((item) => ({
        quotationId: created.id,
        itemType: item.itemType,
        description: item.description,
        quantity: item.quantity,
        unitPriceInr: item.unitPriceInr,
        lineTotalInr: item.lineTotalInr,
        sortOrder: item.sortOrder,
      })),
    );

    if (params.status === 'SUBMITTED') {
      await this.markRequestAndCandidateQuotedTx(tx, {
        repairRequestId: params.repairRequestId,
        technicianId: params.technicianId,
        quotationId: created.id,
        actorUserId: params.createdByUserId,
        totalInr: params.totalInr,
        version: params.version,
        requestId: params.requestId,
        now,
      });
    }

    return created.id;
  }

  private async markRequestAndCandidateQuotedTx(
    tx: QuotationsDbTx,
    params: {
      repairRequestId: string;
      technicianId: string | null;
      quotationId: string;
      actorUserId: string;
      totalInr: string;
      version: number;
      requestId: string;
      now: Date;
    },
  ): Promise<void> {
    if (params.technicianId) {
      await tx
        .update(matchingCandidates)
        .set({ status: 'QUOTED', respondedAt: params.now })
        .where(
          and(
            eq(matchingCandidates.repairRequestId, params.repairRequestId),
            eq(matchingCandidates.technicianId, params.technicianId),
            inArray(matchingCandidates.status, ['OFFERED', 'QUOTED']),
          ),
        );
    }

    await tx
      .update(repairRequests)
      .set({ status: 'QUOTED', updatedAt: params.now })
      .where(
        and(
          eq(repairRequests.id, params.repairRequestId),
          eq(repairRequests.status, 'OPEN_FOR_QUOTES'),
        ),
      );

    await tx.insert(auditLogs).values({
      actorUserId: params.actorUserId,
      actorRole: 'TECHNICIAN',
      action: 'QUOTATION_SUBMITTED',
      entityType: 'Quotation',
      entityId: params.quotationId,
      requestId: params.requestId,
      newValue: {
        repairRequestId: params.repairRequestId,
        totalInr: params.totalInr,
        version: params.version,
      },
    });

    await tx.insert(outboxEvents).values({
      eventId: crypto.randomUUID(),
      eventName: 'QuotationSubmitted',
      eventVersion: 1,
      aggregateType: 'Quotation',
      aggregateId: params.quotationId,
      actorId: params.actorUserId,
      correlationId: crypto.randomUUID(),
      payload: {
        quotationId: params.quotationId,
        repairRequestId: params.repairRequestId,
        totalInr: params.totalInr,
        version: params.version,
      },
      status: 'PENDING',
    });
  }

  async updateDraftQuotationTx(
    tx: QuotationsDbTx,
    params: {
      quotationId: string;
      visitFeeInr: string;
      labourSubtotalInr: string;
      partsSubtotalInr: string;
      discountInr: string;
      taxInr: string;
      totalInr: string;
      warrantyDays?: number;
      warrantyTerms?: string;
      scopeNotes?: string;
      validUntil?: Date;
      items?: ComputedQuotationLineItem[];
    },
  ): Promise<void> {
    const [updated] = await tx
      .update(quotations)
      .set({
        visitFeeInr: params.visitFeeInr,
        labourSubtotalInr: params.labourSubtotalInr,
        partsSubtotalInr: params.partsSubtotalInr,
        discountInr: params.discountInr,
        taxInr: params.taxInr,
        totalInr: params.totalInr,
        ...(params.warrantyDays !== undefined ? { warrantyDays: params.warrantyDays } : {}),
        ...(params.warrantyTerms !== undefined ? { warrantyTerms: params.warrantyTerms } : {}),
        ...(params.scopeNotes !== undefined ? { scopeNotes: params.scopeNotes } : {}),
        ...(params.validUntil !== undefined ? { validUntil: params.validUntil } : {}),
        updatedAt: new Date(),
      })
      .where(and(eq(quotations.id, params.quotationId), eq(quotations.status, 'DRAFT')))
      .returning({ id: quotations.id });

    if (!updated) {
      throw new ConflictError('QUOTATION_IMMUTABLE', 'Only DRAFT quotations can be modified');
    }

    if (params.items) {
      await tx.delete(quotationItems).where(eq(quotationItems.quotationId, params.quotationId));
      await tx.insert(quotationItems).values(
        params.items.map((item) => ({
          quotationId: params.quotationId,
          itemType: item.itemType,
          description: item.description,
          quantity: item.quantity,
          unitPriceInr: item.unitPriceInr,
          lineTotalInr: item.lineTotalInr,
          sortOrder: item.sortOrder,
        })),
      );
    }
  }

  async submitDraftQuotationTx(
    tx: QuotationsDbTx,
    params: { quotationId: string; actorUserId: string; requestId: string },
  ): Promise<'OK' | 'EXPIRED' | 'CONFLICT'> {
    const now = new Date();
    const [locked] = await tx
      .select()
      .from(quotations)
      .where(eq(quotations.id, params.quotationId))
      .for('update');

    if (!locked) throw new NotFoundError('Quotation not found');
    if (locked.status !== 'DRAFT') return 'CONFLICT';
    if (locked.validUntil <= now) {
      await tx
        .update(quotations)
        .set({ status: 'EXPIRED', updatedAt: now })
        .where(eq(quotations.id, locked.id));
      return 'EXPIRED';
    }

    if (locked.technicianId) {
      await tx
        .update(quotations)
        .set({ status: 'SUPERSEDED', updatedAt: now })
        .where(
          and(
            eq(quotations.repairRequestId, locked.repairRequestId),
            eq(quotations.technicianId, locked.technicianId),
            eq(quotations.status, 'SUBMITTED'),
          ),
        );
    }

    await tx
      .update(quotations)
      .set({ status: 'SUBMITTED', submittedAt: now, updatedAt: now })
      .where(eq(quotations.id, locked.id));

    await this.markRequestAndCandidateQuotedTx(tx, {
      repairRequestId: locked.repairRequestId,
      technicianId: locked.technicianId,
      quotationId: locked.id,
      actorUserId: params.actorUserId,
      totalInr: locked.totalInr,
      version: locked.version,
      requestId: params.requestId,
      now,
    });

    return 'OK';
  }

  async markQuotationExpired(quotationId: string): Promise<void> {
    await this.db
      .update(quotations)
      .set({ status: 'EXPIRED', updatedAt: new Date() })
      .where(
        and(eq(quotations.id, quotationId), inArray(quotations.status, ['DRAFT', 'SUBMITTED'])),
      );
  }

  async acceptQuotationTx(
    tx: QuotationsDbTx,
    params: {
      quotationId: string;
      repairRequestId: string;
      customerId: string;
      requestId: string;
      onAcceptedCreateBookingTx?: (
        tx: QuotationsDbTx,
        ctx: {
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
        },
      ) => Promise<string>;
    },
  ): Promise<'OK' | 'EXPIRED' | 'NOT_FOUND' | 'INVALID_STATE'> {
    const now = new Date();

    // Canonical Lock Order (#1 repair_request -> #2 quotation)
    const reqLockResult = await tx.execute(
      sql`SELECT id, status, customer_id, service_id, address_id, preferred_date_ist, preferred_start_local, preferred_end_local, preferred_start_at, preferred_end_at, pincode_snapshot, city_snapshot, street_line_snapshot FROM repair_requests WHERE id = ${params.repairRequestId} FOR UPDATE`,
    );
    const reqRow = reqLockResult.rows[0] as
      | {
          id: string;
          status: string;
          customer_id: string;
          service_id: string;
          address_id: string | null;
          preferred_date_ist: string;
          preferred_start_local: string;
          preferred_end_local: string;
          preferred_start_at: Date;
          preferred_end_at: Date;
          pincode_snapshot: string;
          city_snapshot: string;
          street_line_snapshot: string;
        }
      | undefined;

    if (!reqRow) return 'NOT_FOUND';
    if (reqRow.customer_id !== params.customerId) {
      throw new ConflictError('FORBIDDEN_RESOURCE', 'You do not own this repair request');
    }
    if (!['OPEN_FOR_QUOTES', 'QUOTED'].includes(reqRow.status)) {
      return 'INVALID_STATE';
    }

    const qLockResult = await tx.execute(
      sql`SELECT id, status, valid_until, code, version, visit_fee_inr, labour_subtotal_inr, parts_subtotal_inr, discount_inr, tax_inr, total_inr, warranty_days, warranty_terms, scope_notes, technician_id, organization_id, proposed_start_at, proposed_end_at FROM quotations WHERE id = ${params.quotationId} FOR UPDATE`,
    );
    const qRow = qLockResult.rows[0] as
      | {
          id: string;
          status: string;
          valid_until: Date;
          code: string;
          version: number;
          visit_fee_inr: string;
          labour_subtotal_inr: string;
          parts_subtotal_inr: string;
          discount_inr: string;
          tax_inr: string;
          total_inr: string;
          warranty_days: number;
          warranty_terms: string;
          scope_notes: string;
          technician_id: string | null;
          organization_id: string | null;
          proposed_start_at: Date | null;
          proposed_end_at: Date | null;
        }
      | undefined;

    if (!qRow) return 'NOT_FOUND';
    if (qRow.status !== 'SUBMITTED') return 'INVALID_STATE';
    if (new Date(qRow.valid_until) <= now) return 'EXPIRED';

    const items = await tx
      .select()
      .from(quotationItems)
      .where(eq(quotationItems.quotationId, params.quotationId))
      .orderBy(asc(quotationItems.sortOrder));

    const acceptedSnapshot: Record<string, unknown> = {
      quotationId: qRow.id,
      code: qRow.code,
      version: qRow.version,
      currency: 'INR',
      visitFeeInr: qRow.visit_fee_inr,
      labourSubtotalInr: qRow.labour_subtotal_inr,
      partsSubtotalInr: qRow.parts_subtotal_inr,
      discountInr: qRow.discount_inr,
      taxInr: qRow.tax_inr,
      totalInr: qRow.total_inr,
      warrantyDays: qRow.warranty_days,
      warrantyTerms: qRow.warranty_terms,
      scopeNotes: qRow.scope_notes,
      acceptedAt: now.toISOString(),
      items: items.map((item) => ({
        id: item.id,
        itemType: item.itemType,
        description: item.description,
        quantity: item.quantity,
        unitPriceInr: item.unitPriceInr,
        lineTotalInr: item.lineTotalInr,
      })),
    };

    await tx
      .update(quotations)
      .set({
        status: 'ACCEPTED',
        acceptedAt: now,
        acceptedSnapshot,
        updatedAt: now,
      })
      .where(eq(quotations.id, params.quotationId));

    // Auto-reject competing open quotations on this repair request
    await tx
      .update(quotations)
      .set({
        status: 'REJECTED',
        decisionReason: 'Competing quotation accepted by customer',
        rejectedAt: now,
        updatedAt: now,
      })
      .where(
        and(
          eq(quotations.repairRequestId, params.repairRequestId),
          ne(quotations.id, params.quotationId),
          inArray(quotations.status, ['DRAFT', 'SUBMITTED']),
        ),
      );

    await tx
      .update(repairRequests)
      .set({ status: 'BOOKED', updatedAt: now })
      .where(eq(repairRequests.id, params.repairRequestId));

    await tx.insert(auditLogs).values({
      actorUserId: params.customerId,
      actorRole: 'CUSTOMER',
      action: 'QUOTATION_ACCEPTED',
      entityType: 'Quotation',
      entityId: params.quotationId,
      requestId: params.requestId,
      newValue: acceptedSnapshot,
    });

    await tx.insert(outboxEvents).values({
      eventId: crypto.randomUUID(),
      eventName: 'QuotationAccepted',
      eventVersion: 1,
      aggregateType: 'Quotation',
      aggregateId: params.quotationId,
      actorId: params.customerId,
      correlationId: crypto.randomUUID(),
      payload: {
        quotationId: params.quotationId,
        repairRequestId: params.repairRequestId,
        technicianId: qRow.technician_id,
        organizationId: qRow.organization_id,
        totalInr: qRow.total_inr,
      },
      status: 'PENDING',
    });

    if (params.onAcceptedCreateBookingTx) {
      await params.onAcceptedCreateBookingTx(tx, {
        customerId: params.customerId,
        repairRequestId: params.repairRequestId,
        quotationId: params.quotationId,
        serviceId: reqRow.service_id,
        addressId: reqRow.address_id,
        organizationId: qRow.organization_id,
        technicianId: qRow.technician_id,
        quotedTotalInr: qRow.total_inr,
        scheduledDateIst: reqRow.preferred_date_ist,
        scheduledStartLocal: reqRow.preferred_start_local,
        scheduledEndLocal: reqRow.preferred_end_local,
        scheduledStartAt: qRow.proposed_start_at
          ? new Date(qRow.proposed_start_at)
          : new Date(reqRow.preferred_start_at),
        scheduledEndAt: qRow.proposed_end_at
          ? new Date(qRow.proposed_end_at)
          : new Date(reqRow.preferred_end_at),
        pincodeSnapshot: reqRow.pincode_snapshot,
        citySnapshot: reqRow.city_snapshot,
        streetLineSnapshot: reqRow.street_line_snapshot,
        requestId: params.requestId,
      });
    }

    return 'OK';
  }

  async rejectQuotationTx(
    tx: QuotationsDbTx,
    params: { quotationId: string; customerId: string; reason?: string; requestId: string },
  ): Promise<boolean> {
    const now = new Date();
    const [updated] = await tx
      .update(quotations)
      .set({
        status: 'REJECTED',
        decisionReason: params.reason ?? 'Declined by customer',
        rejectedAt: now,
        updatedAt: now,
      })
      .where(and(eq(quotations.id, params.quotationId), eq(quotations.status, 'SUBMITTED')))
      .returning({ id: quotations.id });

    if (!updated) return false;

    await tx.insert(auditLogs).values({
      actorUserId: params.customerId,
      actorRole: 'CUSTOMER',
      action: 'QUOTATION_REJECTED',
      entityType: 'Quotation',
      entityId: params.quotationId,
      requestId: params.requestId,
      reason: params.reason ?? 'Declined by customer',
    });

    return true;
  }

  async requestRevisionTx(
    tx: QuotationsDbTx,
    params: {
      quotationId: string;
      repairRequestId: string;
      customerId: string;
      note: string;
      requestId: string;
    },
  ): Promise<boolean> {
    const now = new Date();
    const [updated] = await tx
      .update(quotations)
      .set({
        status: 'SUPERSEDED',
        revisionNote: params.note,
        updatedAt: now,
      })
      .where(and(eq(quotations.id, params.quotationId), eq(quotations.status, 'SUBMITTED')))
      .returning({ id: quotations.id });

    if (!updated) return false;

    await tx.insert(auditLogs).values({
      actorUserId: params.customerId,
      actorRole: 'CUSTOMER',
      action: 'QUOTATION_REVISION_REQUESTED',
      entityType: 'Quotation',
      entityId: params.quotationId,
      requestId: params.requestId,
      reason: params.note,
    });

    await tx.insert(outboxEvents).values({
      eventId: crypto.randomUUID(),
      eventName: 'QuotationRevisionRequested',
      eventVersion: 1,
      aggregateType: 'Quotation',
      aggregateId: params.quotationId,
      actorId: params.customerId,
      correlationId: crypto.randomUUID(),
      payload: {
        quotationId: params.quotationId,
        repairRequestId: params.repairRequestId,
        note: params.note,
      },
      status: 'PENDING',
    });

    return true;
  }

  async createChangeOrderTx(
    tx: QuotationsDbTx,
    params: {
      code: string;
      quotationId: string;
      bookingId: string | null;
      repairRequestId: string;
      proposedByUserId: string;
      title: string;
      justification: string;
      additionalSubtotalInr: string;
      additionalTaxInr: string;
      additionalTotalInr: string;
      expiresAt: Date;
      items: ComputedChangeOrderLineItem[];
      requestId: string;
    },
  ): Promise<string> {
    const [created] = await tx
      .insert(changeOrders)
      .values({
        code: params.code,
        quotationId: params.quotationId,
        bookingId: params.bookingId,
        repairRequestId: params.repairRequestId,
        proposedByUserId: params.proposedByUserId,
        status: 'PROPOSED',
        reasonCode: 'SCOPE_CHANGE_ADDITIONAL_WORK',
        title: params.title,
        justification: params.justification,
        currency: 'INR',
        additionalSubtotalInr: params.additionalSubtotalInr,
        additionalTaxInr: params.additionalTaxInr,
        additionalTotalInr: params.additionalTotalInr,
        expiresAt: params.expiresAt,
      })
      .returning({ id: changeOrders.id });

    if (!created) throw new Error('Failed to create change order');

    await tx.insert(changeOrderItems).values(
      params.items.map((item) => ({
        changeOrderId: created.id,
        itemType: item.itemType,
        description: item.description,
        quantity: item.quantity,
        unitPriceInr: item.unitPriceInr,
        lineTotalInr: item.lineTotalInr,
        sortOrder: item.sortOrder,
      })),
    );

    await tx.insert(auditLogs).values({
      actorUserId: params.proposedByUserId,
      actorRole: 'TECHNICIAN',
      action: 'CHANGE_ORDER_PROPOSED',
      entityType: 'ChangeOrder',
      entityId: created.id,
      requestId: params.requestId,
      newValue: {
        quotationId: params.quotationId,
        additionalTotalInr: params.additionalTotalInr,
      },
    });

    await tx.insert(outboxEvents).values({
      eventId: crypto.randomUUID(),
      eventName: 'ChangeOrderProposed',
      eventVersion: 1,
      aggregateType: 'ChangeOrder',
      aggregateId: created.id,
      actorId: params.proposedByUserId,
      correlationId: crypto.randomUUID(),
      payload: {
        changeOrderId: created.id,
        quotationId: params.quotationId,
        repairRequestId: params.repairRequestId,
        additionalTotalInr: params.additionalTotalInr,
      },
      status: 'PENDING',
    });

    return created.id;
  }

  async markChangeOrderExpired(changeOrderId: string): Promise<void> {
    await this.db
      .update(changeOrders)
      .set({ status: 'EXPIRED', updatedAt: new Date() })
      .where(and(eq(changeOrders.id, changeOrderId), eq(changeOrders.status, 'PROPOSED')));
  }

  async respondChangeOrderTx(
    tx: QuotationsDbTx,
    params: {
      changeOrderId: string;
      customerId: string;
      decision: 'APPROVED' | 'REJECTED';
      note?: string;
      requestId: string;
    },
  ): Promise<boolean> {
    const now = new Date();
    const [updated] = await tx
      .update(changeOrders)
      .set({
        status: params.decision,
        decisionNote: params.note ?? null,
        respondedByUserId: params.customerId,
        respondedAt: now,
        updatedAt: now,
      })
      .where(and(eq(changeOrders.id, params.changeOrderId), eq(changeOrders.status, 'PROPOSED')))
      .returning({
        id: changeOrders.id,
        quotationId: changeOrders.quotationId,
        additionalTotalInr: changeOrders.additionalTotalInr,
      });

    if (!updated) return false;

    await tx.insert(auditLogs).values({
      actorUserId: params.customerId,
      actorRole: 'CUSTOMER',
      action: 'CHANGE_ORDER_RESPONDED',
      entityType: 'ChangeOrder',
      entityId: params.changeOrderId,
      requestId: params.requestId,
      newValue: {
        decision: params.decision,
        additionalTotalInr: updated.additionalTotalInr,
      },
    });

    await tx.insert(outboxEvents).values({
      eventId: crypto.randomUUID(),
      eventName: 'ChangeOrderResponded',
      eventVersion: 1,
      aggregateType: 'ChangeOrder',
      aggregateId: params.changeOrderId,
      actorId: params.customerId,
      correlationId: crypto.randomUUID(),
      payload: {
        changeOrderId: params.changeOrderId,
        quotationId: updated.quotationId,
        decision: params.decision,
        additionalTotalInr: updated.additionalTotalInr,
      },
      status: 'PENDING',
    });

    return true;
  }

  async loadChangeOrderDto(
    executor: Database | QuotationsDbTx,
    changeOrderId: string,
  ): Promise<ChangeOrderDto | null> {
    const [row] = await executor
      .select({
        changeOrder: changeOrders,
        quotationCode: quotations.code,
      })
      .from(changeOrders)
      .innerJoin(quotations, eq(changeOrders.quotationId, quotations.id))
      .where(eq(changeOrders.id, changeOrderId))
      .limit(1);

    if (!row) return null;
    const dtos = await this.hydrateChangeOrderDtos(executor, [row]);
    return dtos[0] ?? null;
  }

  async listChangeOrdersForQuotation(quotationId: string): Promise<{
    changeOrders: ChangeOrderDto[];
    approvedAdditionalTotalInr: string;
  }> {
    const rows = await this.db
      .select({
        changeOrder: changeOrders,
        quotationCode: quotations.code,
      })
      .from(changeOrders)
      .innerJoin(quotations, eq(changeOrders.quotationId, quotations.id))
      .where(eq(changeOrders.quotationId, quotationId))
      .orderBy(desc(changeOrders.createdAt));

    const dtos = await this.hydrateChangeOrderDtos(this.db, rows);
    let approvedSum = new Decimal(0);
    for (const co of dtos) {
      if (co.status === 'APPROVED') {
        approvedSum = approvedSum.plus(new Decimal(co.additionalTotalInr));
      }
    }

    return {
      changeOrders: dtos,
      approvedAdditionalTotalInr: approvedSum.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2),
    };
  }

  private async hydrateChangeOrderDtos(
    executor: Database | QuotationsDbTx,
    rows: Array<{
      changeOrder: typeof changeOrders.$inferSelect;
      quotationCode: string;
    }>,
  ): Promise<ChangeOrderDto[]> {
    if (rows.length === 0) return [];
    const coIds = rows.map((r) => r.changeOrder.id);

    const items = await executor
      .select()
      .from(changeOrderItems)
      .where(inArray(changeOrderItems.changeOrderId, coIds))
      .orderBy(asc(changeOrderItems.sortOrder));

    const itemMap = new Map<string, ChangeOrderItemDto[]>();
    for (const item of items) {
      if (!itemMap.has(item.changeOrderId)) itemMap.set(item.changeOrderId, []);
      itemMap.get(item.changeOrderId)!.push({
        id: item.id,
        itemType: item.itemType as ChangeOrderItemDto['itemType'],
        description: item.description,
        quantity: item.quantity,
        unitPriceInr: item.unitPriceInr,
        lineTotalInr: item.lineTotalInr,
        sortOrder: item.sortOrder,
      });
    }

    return rows.map(({ changeOrder: co, quotationCode }) => ({
      id: co.id,
      code: co.code,
      quotationId: co.quotationId,
      quotationCode,
      bookingId: co.bookingId,
      repairRequestId: co.repairRequestId,
      proposedByUserId: co.proposedByUserId,
      status: co.status as ChangeOrderStatus,
      reasonCode: co.reasonCode,
      title: co.title,
      justification: co.justification,
      currency: 'INR',
      additionalSubtotalInr: co.additionalSubtotalInr,
      additionalTaxInr: co.additionalTaxInr,
      additionalTotalInr: co.additionalTotalInr,
      items: itemMap.get(co.id) ?? [],
      expiresAt: co.expiresAt.toISOString(),
      decisionNote: co.decisionNote,
      respondedAt: co.respondedAt ? co.respondedAt.toISOString() : null,
      createdAt: co.createdAt.toISOString(),
    }));
  }

  async expireStaleQuotesAndChangeOrders(now: Date = new Date()): Promise<{
    expiredQuotations: number;
    expiredChangeOrders: number;
  }> {
    const expiredQ = await this.db
      .update(quotations)
      .set({ status: 'EXPIRED', updatedAt: now })
      .where(and(eq(quotations.status, 'SUBMITTED'), lte(quotations.validUntil, now)))
      .returning({ id: quotations.id });

    const expiredCo = await this.db
      .update(changeOrders)
      .set({ status: 'EXPIRED', updatedAt: now })
      .where(and(eq(changeOrders.status, 'PROPOSED'), lte(changeOrders.expiresAt, now)))
      .returning({ id: changeOrders.id });

    return {
      expiredQuotations: expiredQ.length,
      expiredChangeOrders: expiredCo.length,
    };
  }
}
