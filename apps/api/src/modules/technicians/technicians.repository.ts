import crypto from 'node:crypto';
import { and, desc, eq } from 'drizzle-orm';
import type {
  AdminKycQueueItemDto,
  DocumentStatus,
  KycDecision,
  KycDecisionRequest,
  KycStatus,
  TechDocumentType,
  TechnicianDocumentDto,
  TechnicianProfileDto,
  UpdateTechnicianProfileRequest,
} from '@fixloop/contracts';
import type { Database } from '../../shared/db/client.js';
import {
  auditLogs,
  fileObjects,
  outboxEvents,
  technicianDocuments,
  technicianProfiles,
  technicianServiceAreas,
  technicianSkills,
  technicianVerificationReviews,
} from '../../shared/db/schema/index.js';

export type TechDbTx = Parameters<Parameters<Database['transaction']>[0]>[0];

export function generateTechnicianCode(): string {
  return `TECH-${crypto.randomInt(1000, 9999)}`;
}

export class TechniciansRepository {
  constructor(private readonly db: Database) {}

  async runInTx<T>(fn: (tx: TechDbTx) => Promise<T>): Promise<T> {
    return this.db.transaction(fn);
  }

  async findProfileByUserId(executor: Database | TechDbTx, userId: string) {
    const [row] = await executor
      .select()
      .from(technicianProfiles)
      .where(eq(technicianProfiles.userId, userId))
      .limit(1);
    return row ?? null;
  }

  async findProfileById(executor: Database | TechDbTx, technicianId: string) {
    const [row] = await executor
      .select()
      .from(technicianProfiles)
      .where(eq(technicianProfiles.id, technicianId))
      .limit(1);
    return row ?? null;
  }

  async insertProfile(
    tx: TechDbTx,
    params: {
      userId: string;
      code: string;
      primaryOrganizationId: string | null;
      displayName: string;
      primaryCity: string;
    },
  ) {
    const [created] = await tx
      .insert(technicianProfiles)
      .values({
        userId: params.userId,
        code: params.code,
        primaryOrganizationId: params.primaryOrganizationId,
        displayName: params.displayName,
        primaryCity: params.primaryCity,
        kycStatus: 'DRAFT',
      })
      .returning();
    if (!created) throw new Error('Failed to create technician profile');
    return created;
  }

  async loadTechnicianDto(
    executor: Database | TechDbTx,
    technicianId: string,
  ): Promise<TechnicianProfileDto | null> {
    const profile = await this.findProfileById(executor, technicianId);
    if (!profile) return null;

    const [skills, areas, docs, reviews] = await Promise.all([
      executor
        .select({
          skillKey: technicianSkills.skillKey,
          skillName: technicianSkills.skillName,
        })
        .from(technicianSkills)
        .where(eq(technicianSkills.technicianId, technicianId)),
      executor
        .select({ pincode: technicianServiceAreas.pincode })
        .from(technicianServiceAreas)
        .where(
          and(
            eq(technicianServiceAreas.technicianId, technicianId),
            eq(technicianServiceAreas.serviceAreaStatus, 'ACTIVE'),
          ),
        ),
      executor
        .select({
          id: technicianDocuments.id,
          fileId: technicianDocuments.fileId,
          documentType: technicianDocuments.documentType,
          status: technicianDocuments.status,
          reviewerNote: technicianDocuments.reviewerNote,
          createdAt: technicianDocuments.createdAt,
          originalFilename: fileObjects.originalFilename,
          mimeType: fileObjects.mimeType,
          byteSize: fileObjects.byteSize,
        })
        .from(technicianDocuments)
        .innerJoin(fileObjects, eq(technicianDocuments.fileId, fileObjects.id))
        .where(
          and(
            eq(technicianDocuments.technicianId, technicianId),
            eq(technicianDocuments.isCurrent, true),
          ),
        ),
      executor
        .select({
          id: technicianVerificationReviews.id,
          decision: technicianVerificationReviews.decision,
          reasonCode: technicianVerificationReviews.reasonCode,
          notes: technicianVerificationReviews.notes,
          createdAt: technicianVerificationReviews.createdAt,
        })
        .from(technicianVerificationReviews)
        .where(eq(technicianVerificationReviews.technicianId, technicianId))
        .orderBy(desc(technicianVerificationReviews.createdAt))
        .limit(10),
    ]);

    return {
      id: profile.id,
      userId: profile.userId,
      code: profile.code,
      primaryOrganizationId: profile.primaryOrganizationId,
      displayName: profile.displayName,
      headline: profile.headline,
      yearsExperience: profile.yearsExperience,
      primaryCity: profile.primaryCity,
      panMasked: profile.panMasked,
      kycStatus: profile.kycStatus as KycStatus,
      kycReasonCode: profile.kycReasonCode,
      kycReviewNotes: profile.kycReviewNotes,
      kycSubmittedAt: profile.kycSubmittedAt ? profile.kycSubmittedAt.toISOString() : null,
      kycReviewedAt: profile.kycReviewedAt ? profile.kycReviewedAt.toISOString() : null,
      isAvailableForDispatch: profile.isAvailableForDispatch,
      skills,
      servicePincodes: areas.map((a) => a.pincode),
      documents: docs.map((d): TechnicianDocumentDto => ({
        id: d.id,
        fileId: d.fileId,
        documentType: d.documentType as TechDocumentType,
        status: d.status as DocumentStatus,
        reviewerNote: d.reviewerNote,
        originalFilename: d.originalFilename,
        mimeType: d.mimeType,
        byteSize: d.byteSize,
        downloadPath: `/api/v1/files/${d.fileId}`,
        createdAt: d.createdAt.toISOString(),
      })),
      reviews: reviews.map((r) => ({
        id: r.id,
        decision: r.decision as KycDecision,
        reasonCode: r.reasonCode,
        notes: r.notes,
        createdAt: r.createdAt.toISOString(),
      })),
      createdAt: profile.createdAt.toISOString(),
      updatedAt: profile.updatedAt.toISOString(),
    };
  }

  async updateProfileDetails(
    tx: TechDbTx,
    technicianId: string,
    input: UpdateTechnicianProfileRequest & { panMasked?: string | null },
  ): Promise<void> {
    await tx
      .update(technicianProfiles)
      .set({
        displayName: input.displayName,
        headline: input.headline ?? null,
        yearsExperience: input.yearsExperience,
        primaryCity: input.primaryCity,
        ...(input.panMasked !== undefined ? { panMasked: input.panMasked } : {}),
        updatedAt: new Date(),
      })
      .where(eq(technicianProfiles.id, technicianId));
  }

  async replaceSkills(
    tx: TechDbTx,
    technicianId: string,
    skills: Array<{ skillKey: string; skillName: string }>,
  ): Promise<void> {
    await tx.delete(technicianSkills).where(eq(technicianSkills.technicianId, technicianId));
    const deduped = new Map<string, string>();
    for (const s of skills) {
      deduped.set(s.skillKey, s.skillName);
    }
    if (deduped.size > 0) {
      await tx.insert(technicianSkills).values(
        Array.from(deduped.entries()).map(([skillKey, skillName]) => ({
          technicianId,
          skillKey,
          skillName,
        })),
      );
    }
  }

  async replaceServiceAreas(tx: TechDbTx, technicianId: string, pincodes: string[]): Promise<void> {
    await tx
      .delete(technicianServiceAreas)
      .where(eq(technicianServiceAreas.technicianId, technicianId));
    const uniquePins = Array.from(new Set(pincodes));
    if (uniquePins.length > 0) {
      await tx.insert(technicianServiceAreas).values(
        uniquePins.map((pincode) => ({
          technicianId,
          pincode,
          serviceAreaStatus: 'ACTIVE',
        })),
      );
    }
  }

  async upsertTechnicianDocument(
    tx: TechDbTx,
    params: {
      technicianId: string;
      fileId: string;
      documentType: TechDocumentType;
    },
  ) {
    await tx
      .update(technicianDocuments)
      .set({ isCurrent: false, updatedAt: new Date() })
      .where(
        and(
          eq(technicianDocuments.technicianId, params.technicianId),
          eq(technicianDocuments.documentType, params.documentType),
          eq(technicianDocuments.isCurrent, true),
        ),
      );

    const [inserted] = await tx
      .insert(technicianDocuments)
      .values({
        technicianId: params.technicianId,
        fileId: params.fileId,
        documentType: params.documentType,
        status: 'PENDING',
        isCurrent: true,
      })
      .returning();

    await tx
      .update(technicianProfiles)
      .set({
        kycStatus: 'PENDING',
        kycSubmittedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(technicianProfiles.id, params.technicianId));

    if (!inserted) throw new Error('Failed to persist technician document record');
    return inserted;
  }

  async listTechniciansForAdminQueue(): Promise<AdminKycQueueItemDto[]> {
    const profiles = await this.db
      .select()
      .from(technicianProfiles)
      .orderBy(desc(technicianProfiles.updatedAt));

    const items: AdminKycQueueItemDto[] = [];
    for (const p of profiles) {
      const [areas, docs] = await Promise.all([
        this.db
          .select({ pincode: technicianServiceAreas.pincode })
          .from(technicianServiceAreas)
          .where(eq(technicianServiceAreas.technicianId, p.id)),
        this.db
          .select({
            id: technicianDocuments.id,
            fileId: technicianDocuments.fileId,
            documentType: technicianDocuments.documentType,
            status: technicianDocuments.status,
            reviewerNote: technicianDocuments.reviewerNote,
            originalFilename: fileObjects.originalFilename,
          })
          .from(technicianDocuments)
          .innerJoin(fileObjects, eq(technicianDocuments.fileId, fileObjects.id))
          .where(
            and(
              eq(technicianDocuments.technicianId, p.id),
              eq(technicianDocuments.isCurrent, true),
            ),
          ),
      ]);

      const pins = areas
        .map((a) => a.pincode)
        .slice(0, 4)
        .join(', ');
      items.push({
        entityType: 'TECHNICIAN',
        entityId: p.id,
        code: p.code,
        entityName: p.displayName,
        cityPins: pins ? `${p.primaryCity} · ${pins}` : p.primaryCity,
        taxOrIdentityRef: p.code,
        panMasked: p.panMasked,
        kycStatus: p.kycStatus as KycStatus,
        reasonCode: p.kycReasonCode,
        reviewNotes: p.kycReviewNotes,
        submittedAt: (p.kycSubmittedAt ?? p.updatedAt).toISOString(),
        documents: docs.map((d) => ({
          id: d.id,
          fileId: d.fileId,
          documentType: d.documentType,
          status: d.status as DocumentStatus,
          originalFilename: d.originalFilename,
          downloadPath: `/api/v1/files/${d.fileId}`,
          reviewerNote: d.reviewerNote,
        })),
      });
    }
    return items;
  }

  async recordKycDecisionTx(
    tx: TechDbTx,
    params: {
      technicianId: string;
      reviewerUserId: string;
      reviewerRole: string | null;
      input: KycDecisionRequest;
      requestId: string;
    },
  ): Promise<void> {
    const { decision, reasonCode, notes, documentDecisions } = params.input;

    await tx
      .update(technicianProfiles)
      .set({
        kycStatus: decision,
        kycReviewedBy: params.reviewerUserId,
        kycReviewedAt: new Date(),
        kycReasonCode: reasonCode ?? null,
        kycReviewNotes: notes,
        isAvailableForDispatch: decision === 'APPROVED',
        updatedAt: new Date(),
      })
      .where(eq(technicianProfiles.id, params.technicianId));

    if (documentDecisions && documentDecisions.length > 0) {
      for (const dd of documentDecisions) {
        await tx
          .update(technicianDocuments)
          .set({
            status: dd.status,
            reviewerNote: dd.reviewerNote ?? notes,
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(technicianDocuments.id, dd.documentId),
              eq(technicianDocuments.technicianId, params.technicianId),
            ),
          );
      }
    } else {
      await tx
        .update(technicianDocuments)
        .set({
          status: decision,
          reviewerNote: notes,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(technicianDocuments.technicianId, params.technicianId),
            eq(technicianDocuments.isCurrent, true),
          ),
        );
    }

    await tx.insert(technicianVerificationReviews).values({
      technicianId: params.technicianId,
      reviewerUserId: params.reviewerUserId,
      decision,
      reasonCode: reasonCode ?? null,
      notes,
    });

    await tx.insert(auditLogs).values({
      actorUserId: params.reviewerUserId,
      actorRole: params.reviewerRole,
      action: 'TECHNICIAN_KYC_DECIDED',
      entityType: 'TechnicianProfile',
      entityId: params.technicianId,
      requestId: params.requestId,
      reason: notes,
      newValue: { decision, reasonCode: reasonCode ?? null },
    });

    await tx.insert(outboxEvents).values({
      eventId: crypto.randomUUID(),
      eventName: 'TechnicianKycDecided',
      eventVersion: 1,
      aggregateType: 'TechnicianProfile',
      aggregateId: params.technicianId,
      actorId: params.reviewerUserId,
      correlationId: crypto.randomUUID(),
      payload: {
        technicianId: params.technicianId,
        decision,
        reasonCode: reasonCode ?? null,
      },
      status: 'PENDING',
    });
  }
}
