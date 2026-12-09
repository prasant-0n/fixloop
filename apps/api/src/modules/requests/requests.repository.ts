import crypto from 'node:crypto';
import { and, desc, eq, gt, inArray, isNull, ne, or, sql } from 'drizzle-orm';
import { ConflictError } from '@fixloop/shared-kernel';
import type {
  DeclineReasonCode,
  RepairRequestAttachmentDto,
  RepairRequestDto,
  RepairRequestStatus,
  RepairRequestUrgency,
  TechnicianOpportunityDto,
} from '@fixloop/contracts';
import type { Database } from '../../shared/db/client.js';
import {
  auditLogs,
  fileObjects,
  matchingCandidates,
  matchingRuns,
  organizations,
  outboxEvents,
  providerServiceAreas,
  providerServices,
  repairRequestAttachments,
  repairRequests,
  serviceCategories,
  services,
  technicianProfiles,
  technicianServiceAreas,
  technicianSkills,
  users,
} from '../../shared/db/schema/index.js';
import type { CandidateEvaluationInput, EvaluatedCandidate } from './matching.engine.js';

export type RequestsDbTx = Parameters<Parameters<Database['transaction']>[0]>[0];

export function generateRequestCode(): string {
  return `REQ-${crypto.randomInt(1000, 9999)}`;
}

export class RequestsRepository {
  constructor(private readonly db: Database) {}

  async runInTx<T>(fn: (tx: RequestsDbTx) => Promise<T>): Promise<T> {
    return this.db.transaction(fn);
  }

  async findRawRequestById(executor: Database | RequestsDbTx, requestId: string) {
    const [row] = await executor
      .select()
      .from(repairRequests)
      .where(eq(repairRequests.id, requestId))
      .limit(1);
    return row ?? null;
  }

  async loadRequestDto(
    executor: Database | RequestsDbTx,
    requestId: string,
  ): Promise<RepairRequestDto | null> {
    const [row] = await executor
      .select({
        request: repairRequests,
        serviceCode: services.code,
        serviceName: services.name,
        categorySlug: serviceCategories.slug,
        categoryName: serviceCategories.name,
      })
      .from(repairRequests)
      .innerJoin(services, eq(repairRequests.serviceId, services.id))
      .innerJoin(serviceCategories, eq(services.categoryId, serviceCategories.id))
      .where(eq(repairRequests.id, requestId))
      .limit(1);

    if (!row) return null;

    const [attachmentRows, offeredCountRows] = await Promise.all([
      executor
        .select({
          id: repairRequestAttachments.id,
          fileId: repairRequestAttachments.fileId,
          createdAt: repairRequestAttachments.createdAt,
          originalFilename: fileObjects.originalFilename,
          mimeType: fileObjects.mimeType,
          byteSize: fileObjects.byteSize,
        })
        .from(repairRequestAttachments)
        .innerJoin(fileObjects, eq(repairRequestAttachments.fileId, fileObjects.id))
        .where(eq(repairRequestAttachments.repairRequestId, requestId)),
      executor
        .select({ count: sql<number>`count(*)::int` })
        .from(matchingCandidates)
        .where(
          and(
            eq(matchingCandidates.repairRequestId, requestId),
            inArray(matchingCandidates.status, ['OFFERED', 'QUOTED']),
          ),
        ),
    ]);

    return {
      id: row.request.id,
      code: row.request.code,
      customerId: row.request.customerId,
      addressId: row.request.addressId,
      serviceId: row.request.serviceId,
      serviceCode: row.serviceCode,
      serviceName: row.serviceName,
      categorySlug: row.categorySlug,
      categoryName: row.categoryName,
      title: row.request.title,
      description: row.request.description,
      status: row.request.status as RepairRequestStatus,
      urgency: row.request.urgency as RepairRequestUrgency,
      preferredDateIst: row.request.preferredDateIst,
      preferredStartLocal: row.request.preferredStartLocal,
      preferredEndLocal: row.request.preferredEndLocal,
      preferredStartAt: row.request.preferredStartAt.toISOString(),
      preferredEndAt: row.request.preferredEndAt.toISOString(),
      serviceTimezone: row.request.serviceTimezone,
      pincodeSnapshot: row.request.pincodeSnapshot,
      citySnapshot: row.request.citySnapshot,
      streetLineSnapshot: row.request.streetLineSnapshot,
      cancelReason: row.request.cancelReason,
      version: row.request.version,
      candidatesOfferedCount: offeredCountRows[0]?.count ?? 0,
      attachments: attachmentRows.map((a): RepairRequestAttachmentDto => ({
        id: a.id,
        fileId: a.fileId,
        originalFilename: a.originalFilename,
        mimeType: a.mimeType,
        byteSize: a.byteSize,
        downloadPath: `/api/v1/files/${a.fileId}`,
        createdAt: a.createdAt.toISOString(),
      })),
      submittedAt: row.request.submittedAt ? row.request.submittedAt.toISOString() : null,
      cancelledAt: row.request.cancelledAt ? row.request.cancelledAt.toISOString() : null,
      createdAt: row.request.createdAt.toISOString(),
      updatedAt: row.request.updatedAt.toISOString(),
    };
  }

  async listCustomerRequests(customerId: string): Promise<RepairRequestDto[]> {
    const rows = await this.db
      .select({ id: repairRequests.id })
      .from(repairRequests)
      .where(eq(repairRequests.customerId, customerId))
      .orderBy(desc(repairRequests.createdAt));

    const results: RepairRequestDto[] = [];
    for (const r of rows) {
      const dto = await this.loadRequestDto(this.db, r.id);
      if (dto) results.push(dto);
    }
    return results;
  }

  async insertRepairRequestTx(
    tx: RequestsDbTx,
    params: {
      code: string;
      customerId: string;
      addressId: string;
      serviceId: string;
      title: string;
      description: string;
      urgency: RepairRequestUrgency;
      preferredDateIst: string;
      preferredStartLocal: string;
      preferredEndLocal: string;
      preferredStartAt: Date;
      preferredEndAt: Date;
      pincodeSnapshot: string;
      citySnapshot: string;
      streetLineSnapshot: string;
      requestId: string;
    },
  ): Promise<string> {
    const [created] = await tx
      .insert(repairRequests)
      .values({
        code: params.code,
        customerId: params.customerId,
        addressId: params.addressId,
        serviceId: params.serviceId,
        title: params.title,
        description: params.description,
        status: 'DRAFT',
        urgency: params.urgency,
        preferredDateIst: params.preferredDateIst,
        preferredStartLocal: params.preferredStartLocal,
        preferredEndLocal: params.preferredEndLocal,
        preferredStartAt: params.preferredStartAt,
        preferredEndAt: params.preferredEndAt,
        serviceTimezone: 'Asia/Kolkata',
        pincodeSnapshot: params.pincodeSnapshot,
        citySnapshot: params.citySnapshot,
        streetLineSnapshot: params.streetLineSnapshot,
        version: 1,
      })
      .returning();

    if (!created) throw new Error('Failed to create repair request');

    await tx.insert(auditLogs).values({
      actorUserId: params.customerId,
      actorRole: 'CUSTOMER',
      action: 'REPAIR_REQUEST_CREATED',
      entityType: 'RepairRequest',
      entityId: created.id,
      requestId: params.requestId,
      newValue: { code: created.code, status: created.status },
    });

    return created.id;
  }

  async updateDraftTx(
    tx: RequestsDbTx,
    params: {
      requestId: string;
      expectedVersion: number;
      title?: string;
      description?: string;
      urgency?: RepairRequestUrgency;
      preferredDateIst?: string;
      preferredStartLocal?: string;
      preferredEndLocal?: string;
      preferredStartAt?: Date;
      preferredEndAt?: Date;
    },
  ): Promise<boolean> {
    const [updated] = await tx
      .update(repairRequests)
      .set({
        ...(params.title !== undefined ? { title: params.title } : {}),
        ...(params.description !== undefined ? { description: params.description } : {}),
        ...(params.urgency !== undefined ? { urgency: params.urgency } : {}),
        ...(params.preferredDateIst !== undefined
          ? { preferredDateIst: params.preferredDateIst }
          : {}),
        ...(params.preferredStartLocal !== undefined
          ? { preferredStartLocal: params.preferredStartLocal }
          : {}),
        ...(params.preferredEndLocal !== undefined
          ? { preferredEndLocal: params.preferredEndLocal }
          : {}),
        ...(params.preferredStartAt !== undefined
          ? { preferredStartAt: params.preferredStartAt }
          : {}),
        ...(params.preferredEndAt !== undefined ? { preferredEndAt: params.preferredEndAt } : {}),
        version: params.expectedVersion + 1,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(repairRequests.id, params.requestId),
          eq(repairRequests.version, params.expectedVersion),
        ),
      )
      .returning({ id: repairRequests.id });

    return Boolean(updated);
  }

  async attachPhotoTx(tx: RequestsDbTx, repairRequestId: string, fileId: string) {
    const [inserted] = await tx
      .insert(repairRequestAttachments)
      .values({ repairRequestId, fileId })
      .returning();
    if (!inserted) throw new Error('Failed to link photo attachment');
    return inserted;
  }

  async countAttachments(repairRequestId: string): Promise<number> {
    const [row] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(repairRequestAttachments)
      .where(eq(repairRequestAttachments.repairRequestId, repairRequestId));
    return row?.count ?? 0;
  }

  async loadCandidateEvaluationPool(
    serviceId: string,
  ): Promise<Array<Omit<CandidateEvaluationInput, 'isScheduleAvailable'> & { userId: string }>> {
    const techRows = await this.db
      .select({
        technicianId: technicianProfiles.id,
        userId: technicianProfiles.userId,
        organizationId: technicianProfiles.primaryOrganizationId,
        accountStatus: users.accountStatus,
        kycStatus: technicianProfiles.kycStatus,
        isAvailableForDispatch: technicianProfiles.isAvailableForDispatch,
        primaryCity: technicianProfiles.primaryCity,
        orgKycStatus: organizations.kycStatus,
      })
      .from(technicianProfiles)
      .innerJoin(users, eq(technicianProfiles.userId, users.id))
      .leftJoin(organizations, eq(technicianProfiles.primaryOrganizationId, organizations.id));

    if (techRows.length === 0) return [];

    const techIds = techRows.map((t) => t.technicianId);
    const orgIds = Array.from(
      new Set(techRows.map((t) => t.organizationId).filter((id): id is string => Boolean(id))),
    );

    const [skillRows, techAreaRows, activeOfferRows, orgAreaRows, orgServiceRows] =
      await Promise.all([
        this.db
          .select({
            technicianId: technicianSkills.technicianId,
            skillKey: technicianSkills.skillKey,
          })
          .from(technicianSkills)
          .where(inArray(technicianSkills.technicianId, techIds)),
        this.db
          .select({
            technicianId: technicianServiceAreas.technicianId,
            pincode: technicianServiceAreas.pincode,
          })
          .from(technicianServiceAreas)
          .where(
            and(
              inArray(technicianServiceAreas.technicianId, techIds),
              eq(technicianServiceAreas.serviceAreaStatus, 'ACTIVE'),
            ),
          ),
        this.db
          .select({
            technicianId: matchingCandidates.technicianId,
            count: sql<number>`count(*)::int`,
          })
          .from(matchingCandidates)
          .where(
            and(
              inArray(matchingCandidates.technicianId, techIds),
              inArray(matchingCandidates.status, ['OFFERED', 'QUOTED']),
              or(
                ne(matchingCandidates.status, 'OFFERED'),
                isNull(matchingCandidates.expiresAt),
                gt(matchingCandidates.expiresAt, new Date()),
              ),
            ),
          )
          .groupBy(matchingCandidates.technicianId),
        orgIds.length > 0
          ? this.db
              .select({
                organizationId: providerServiceAreas.organizationId,
                pincode: providerServiceAreas.pincode,
              })
              .from(providerServiceAreas)
              .where(
                and(
                  inArray(providerServiceAreas.organizationId, orgIds),
                  eq(providerServiceAreas.isActive, true),
                ),
              )
          : Promise.resolve([]),
        orgIds.length > 0
          ? this.db
              .select({ organizationId: providerServices.organizationId })
              .from(providerServices)
              .where(
                and(
                  inArray(providerServices.organizationId, orgIds),
                  eq(providerServices.serviceId, serviceId),
                  eq(providerServices.isActive, true),
                ),
              )
          : Promise.resolve([]),
      ]);

    const skillsMap = new Map<string, string[]>();
    for (const s of skillRows) {
      if (!skillsMap.has(s.technicianId)) skillsMap.set(s.technicianId, []);
      skillsMap.get(s.technicianId)!.push(s.skillKey);
    }

    const techAreaMap = new Map<string, string[]>();
    for (const a of techAreaRows) {
      if (!techAreaMap.has(a.technicianId)) techAreaMap.set(a.technicianId, []);
      techAreaMap.get(a.technicianId)!.push(a.pincode);
    }

    const activeCountMap = new Map<string, number>();
    for (const c of activeOfferRows) activeCountMap.set(c.technicianId, c.count);

    const orgAreaMap = new Map<string, string[]>();
    for (const oa of orgAreaRows) {
      if (!orgAreaMap.has(oa.organizationId)) orgAreaMap.set(oa.organizationId, []);
      orgAreaMap.get(oa.organizationId)!.push(oa.pincode);
    }

    const orgOfferingSet = new Set(orgServiceRows.map((o) => o.organizationId));

    return techRows.map((t) => ({
      technicianId: t.technicianId,
      userId: t.userId,
      organizationId: t.organizationId,
      accountStatus: t.accountStatus,
      kycStatus: t.kycStatus,
      isAvailableForDispatch: t.isAvailableForDispatch,
      skillKeys: skillsMap.get(t.technicianId) ?? [],
      servicePincodes: techAreaMap.get(t.technicianId) ?? [],
      primaryCity: t.primaryCity,
      orgKycStatus: t.orgKycStatus ?? null,
      orgOffersRequestedService: t.organizationId ? orgOfferingSet.has(t.organizationId) : false,
      orgServicePincodes: t.organizationId ? (orgAreaMap.get(t.organizationId) ?? []) : [],
      activeOpenQuotesCount: activeCountMap.get(t.technicianId) ?? 0,
    }));
  }

  async commitSubmissionAndMatchingTx(
    tx: RequestsDbTx,
    params: {
      repairRequestId: string;
      customerId: string;
      urgency: RepairRequestUrgency;
      evaluated: EvaluatedCandidate[];
      correlationId: string;
    },
  ): Promise<void> {
    const now = new Date();
    const ttlHours = params.urgency === 'URGENT' ? 2 : 24;
    const expiresAt = new Date(now.getTime() + ttlHours * 60 * 60_000);

    const [lockedReq] = await tx
      .update(repairRequests)
      .set({
        status: 'OPEN_FOR_QUOTES',
        submittedAt: now,
        updatedAt: now,
      })
      .where(and(eq(repairRequests.id, params.repairRequestId), eq(repairRequests.status, 'DRAFT')))
      .returning({ id: repairRequests.id });

    if (!lockedReq) {
      throw new ConflictError(
        'INVALID_STATE_TRANSITION',
        'Repair request was already submitted or is not in DRAFT',
      );
    }

    const offeredCount = params.evaluated.filter((c) => c.status === 'OFFERED').length;

    const [run] = await tx
      .insert(matchingRuns)
      .values({
        repairRequestId: params.repairRequestId,
        waveNumber: 1,
        totalEvaluated: params.evaluated.length,
        totalOffered: offeredCount,
      })
      .returning();

    if (!run) throw new Error('Failed to insert matching run');

    if (params.evaluated.length > 0) {
      await tx
        .insert(matchingCandidates)
        .values(
          params.evaluated.map((c) => ({
            matchingRunId: run.id,
            repairRequestId: params.repairRequestId,
            technicianId: c.technicianId,
            organizationId: c.organizationId,
            status: c.status,
            matchTier: c.matchTier,
            rankPosition: c.rankPosition,
            excludedReason: c.excludedReason,
            offeredAt: now,
            expiresAt: c.status === 'OFFERED' ? expiresAt : null,
          })),
        )
        .onConflictDoNothing({
          target: [matchingCandidates.repairRequestId, matchingCandidates.technicianId],
        });
    }

    await tx.insert(auditLogs).values({
      actorUserId: params.customerId,
      actorRole: 'CUSTOMER',
      action: 'REPAIR_REQUEST_SUBMITTED',
      entityType: 'RepairRequest',
      entityId: params.repairRequestId,
      requestId: params.correlationId,
      newValue: { totalEvaluated: params.evaluated.length, totalOffered: offeredCount },
    });

    await tx.insert(outboxEvents).values({
      eventId: crypto.randomUUID(),
      eventName: 'RepairRequestSubmitted',
      eventVersion: 1,
      aggregateType: 'RepairRequest',
      aggregateId: params.repairRequestId,
      actorId: params.customerId,
      correlationId: crypto.randomUUID(),
      payload: {
        repairRequestId: params.repairRequestId,
        offeredTechnicianIds: params.evaluated
          .filter((c) => c.status === 'OFFERED')
          .map((c) => c.technicianId),
      },
      status: 'PENDING',
    });
  }

  async cancelRequestTx(
    tx: RequestsDbTx,
    params: {
      repairRequestId: string;
      customerId: string;
      cancelReason: string;
      requestId: string;
    },
  ): Promise<void> {
    const now = new Date();
    const [cancelledReq] = await tx
      .update(repairRequests)
      .set({
        status: 'CANCELLED',
        cancelReason: params.cancelReason,
        cancelledAt: now,
        updatedAt: now,
      })
      .where(
        and(
          eq(repairRequests.id, params.repairRequestId),
          inArray(repairRequests.status, ['DRAFT', 'OPEN_FOR_QUOTES', 'QUOTED']),
        ),
      )
      .returning({ id: repairRequests.id });

    if (!cancelledReq) {
      throw new ConflictError(
        'INVALID_STATE_TRANSITION',
        'Repair request cannot be cancelled in its current state',
      );
    }

    await tx
      .update(matchingCandidates)
      .set({ status: 'EXPIRED', respondedAt: now })
      .where(
        and(
          eq(matchingCandidates.repairRequestId, params.repairRequestId),
          eq(matchingCandidates.status, 'OFFERED'),
        ),
      );

    await tx.insert(auditLogs).values({
      actorUserId: params.customerId,
      actorRole: 'CUSTOMER',
      action: 'REPAIR_REQUEST_CANCELLED',
      entityType: 'RepairRequest',
      entityId: params.repairRequestId,
      requestId: params.requestId,
      reason: params.cancelReason,
    });
  }

  async listMaskedOpportunitiesForTechnician(
    technicianId: string,
  ): Promise<TechnicianOpportunityDto[]> {
    // STRICT PII MASKING: NEVER select streetLineSnapshot, addressId, or customer email/phone
    const rows = await this.db
      .select({
        candidateId: matchingCandidates.id,
        repairRequestId: matchingCandidates.repairRequestId,
        candidateStatus: matchingCandidates.status,
        matchTier: matchingCandidates.matchTier,
        rankPosition: matchingCandidates.rankPosition,
        offeredAt: matchingCandidates.offeredAt,
        expiresAt: matchingCandidates.expiresAt,
        requestCode: repairRequests.code,
        title: repairRequests.title,
        description: repairRequests.description,
        urgency: repairRequests.urgency,
        pincode: repairRequests.pincodeSnapshot,
        city: repairRequests.citySnapshot,
        preferredDateIst: repairRequests.preferredDateIst,
        preferredStartLocal: repairRequests.preferredStartLocal,
        preferredEndLocal: repairRequests.preferredEndLocal,
        serviceTimezone: repairRequests.serviceTimezone,
        serviceCode: services.code,
        serviceName: services.name,
        categoryName: serviceCategories.name,
      })
      .from(matchingCandidates)
      .innerJoin(repairRequests, eq(matchingCandidates.repairRequestId, repairRequests.id))
      .innerJoin(services, eq(repairRequests.serviceId, services.id))
      .innerJoin(serviceCategories, eq(services.categoryId, serviceCategories.id))
      .where(
        and(
          eq(matchingCandidates.technicianId, technicianId),
          inArray(matchingCandidates.status, ['OFFERED', 'DECLINED', 'QUOTED']),
          inArray(repairRequests.status, ['OPEN_FOR_QUOTES', 'QUOTED']),
          or(
            ne(matchingCandidates.status, 'OFFERED'),
            isNull(matchingCandidates.expiresAt),
            gt(matchingCandidates.expiresAt, new Date()),
          ),
        ),
      )
      .orderBy(desc(matchingCandidates.offeredAt));

    if (rows.length === 0) return [];

    const reqIds = Array.from(new Set(rows.map((r) => r.repairRequestId)));
    const attachmentRows = await this.db
      .select({
        repairRequestId: repairRequestAttachments.repairRequestId,
        id: repairRequestAttachments.id,
        fileId: repairRequestAttachments.fileId,
        createdAt: repairRequestAttachments.createdAt,
        originalFilename: fileObjects.originalFilename,
        mimeType: fileObjects.mimeType,
        byteSize: fileObjects.byteSize,
      })
      .from(repairRequestAttachments)
      .innerJoin(fileObjects, eq(repairRequestAttachments.fileId, fileObjects.id))
      .where(inArray(repairRequestAttachments.repairRequestId, reqIds));

    const attMap = new Map<string, RepairRequestAttachmentDto[]>();
    for (const a of attachmentRows) {
      if (!attMap.has(a.repairRequestId)) attMap.set(a.repairRequestId, []);
      attMap.get(a.repairRequestId)!.push({
        id: a.id,
        fileId: a.fileId,
        originalFilename: a.originalFilename,
        mimeType: a.mimeType,
        byteSize: a.byteSize,
        downloadPath: `/api/v1/files/${a.fileId}`,
        createdAt: a.createdAt.toISOString(),
      });
    }

    return rows.map((r) => ({
      candidateId: r.candidateId,
      repairRequestId: r.repairRequestId,
      requestCode: r.requestCode,
      status: r.candidateStatus as TechnicianOpportunityDto['status'],
      serviceCode: r.serviceCode,
      serviceName: r.serviceName,
      categoryName: r.categoryName,
      title: r.title,
      description: r.description,
      urgency: r.urgency as RepairRequestUrgency,
      pincode: r.pincode,
      city: r.city,
      maskedLocality: `${r.city} · PIN ${r.pincode} (street address masked)`,
      preferredDateIst: r.preferredDateIst,
      preferredStartLocal: r.preferredStartLocal,
      preferredEndLocal: r.preferredEndLocal,
      serviceTimezone: r.serviceTimezone,
      matchTier: r.matchTier,
      rankPosition: r.rankPosition,
      attachments: attMap.get(r.repairRequestId) ?? [],
      offeredAt: r.offeredAt.toISOString(),
      expiresAt: r.expiresAt ? r.expiresAt.toISOString() : null,
    }));
  }

  async declineOpportunityTx(
    technicianId: string,
    candidateId: string,
    reasonCode: DeclineReasonCode,
    notes?: string,
  ): Promise<boolean> {
    const [updated] = await this.db
      .update(matchingCandidates)
      .set({
        status: 'DECLINED',
        declineReasonCode: reasonCode,
        declineNotes: notes ?? null,
        respondedAt: new Date(),
      })
      .where(
        and(
          eq(matchingCandidates.id, candidateId),
          eq(matchingCandidates.technicianId, technicianId),
          eq(matchingCandidates.status, 'OFFERED'),
          or(isNull(matchingCandidates.expiresAt), gt(matchingCandidates.expiresAt, new Date())),
        ),
      )
      .returning({ id: matchingCandidates.id });

    return Boolean(updated);
  }
}
