import crypto from 'node:crypto';
import { and, desc, eq, gt, inArray } from 'drizzle-orm';
import { ValidationError } from '@fixloop/shared-kernel';
import type {
  AdminKycQueueItemDto,
  DocumentStatus,
  InvitationStatus,
  KycDecision,
  KycStatus,
  OrgDocumentType,
  OrgMemberRole,
  OrganizationDocumentDto,
  OrganizationDto,
  OrganizationInvitationDto,
  OrganizationMemberDto,
} from '@fixloop/contracts';
import type { Database } from '../../shared/db/client.js';
import {
  auditLogs,
  fileObjects,
  organizationInvitations,
  organizationMembers,
  organizationVerificationDocuments,
  organizations,
  outboxEvents,
  providerServiceAreas,
  technicianProfiles,
  technicianServiceAreas,
  userProfiles,
  users,
} from '../../shared/db/schema/index.js';

export type OrgDbTx = Parameters<Parameters<Database['transaction']>[0]>[0];

export function hashOrgToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function generateOrgCode(): string {
  const num = crypto.randomInt(1000, 9999);
  return `ORG-${num}`;
}

export class OrganizationsRepository {
  constructor(private readonly db: Database) {}

  async runInTx<T>(fn: (tx: OrgDbTx) => Promise<T>): Promise<T> {
    return this.db.transaction(fn);
  }

  async findOrganizationRowById(executor: Database | OrgDbTx, orgId: string) {
    const [row] = await executor
      .select()
      .from(organizations)
      .where(eq(organizations.id, orgId))
      .limit(1);
    return row ?? null;
  }

  async findActiveMembership(executor: Database | OrgDbTx, orgId: string, userId: string) {
    const [row] = await executor
      .select()
      .from(organizationMembers)
      .where(
        and(
          eq(organizationMembers.organizationId, orgId),
          eq(organizationMembers.userId, userId),
          eq(organizationMembers.status, 'ACTIVE'),
        ),
      )
      .limit(1);
    return row ?? null;
  }

  async getPrimaryOrgForUser(userId: string) {
    const [row] = await this.db
      .select({
        organizationId: organizations.id,
        code: organizations.code,
        legalName: organizations.legalName,
      })
      .from(organizationMembers)
      .innerJoin(organizations, eq(organizationMembers.organizationId, organizations.id))
      .where(and(eq(organizationMembers.userId, userId), eq(organizationMembers.status, 'ACTIVE')))
      .orderBy(organizationMembers.joinedAt)
      .limit(1);
    return row ?? null;
  }

  async loadOrganizationDto(
    executor: Database | OrgDbTx,
    orgId: string,
  ): Promise<OrganizationDto | null> {
    const org = await this.findOrganizationRowById(executor, orgId);
    if (!org) return null;

    const areas = await executor
      .select({ pincode: providerServiceAreas.pincode })
      .from(providerServiceAreas)
      .where(
        and(
          eq(providerServiceAreas.organizationId, orgId),
          eq(providerServiceAreas.isActive, true),
        ),
      );

    const docs = await executor
      .select({
        id: organizationVerificationDocuments.id,
        fileId: organizationVerificationDocuments.fileId,
        documentType: organizationVerificationDocuments.documentType,
        status: organizationVerificationDocuments.status,
        reviewerNote: organizationVerificationDocuments.reviewerNote,
        createdAt: organizationVerificationDocuments.createdAt,
        originalFilename: fileObjects.originalFilename,
        mimeType: fileObjects.mimeType,
        byteSize: fileObjects.byteSize,
      })
      .from(organizationVerificationDocuments)
      .innerJoin(fileObjects, eq(organizationVerificationDocuments.fileId, fileObjects.id))
      .where(
        and(
          eq(organizationVerificationDocuments.organizationId, orgId),
          eq(organizationVerificationDocuments.isCurrent, true),
        ),
      );

    return {
      id: org.id,
      code: org.code,
      legalName: org.legalName,
      tradeName: org.tradeName,
      gstin: org.gstin,
      panMasked: org.panMasked,
      primaryCity: org.primaryCity,
      supportPhone: org.supportPhone,
      kycStatus: org.kycStatus as KycStatus,
      kycReasonCode: org.kycReasonCode,
      kycReviewNotes: org.kycReviewNotes,
      kycReviewedAt: org.kycReviewedAt ? org.kycReviewedAt.toISOString() : null,
      servicePincodes: areas.map((a) => a.pincode),
      documents: docs.map((d): OrganizationDocumentDto => ({
        id: d.id,
        fileId: d.fileId,
        documentType: d.documentType as OrgDocumentType,
        status: d.status as DocumentStatus,
        reviewerNote: d.reviewerNote,
        originalFilename: d.originalFilename,
        mimeType: d.mimeType,
        byteSize: d.byteSize,
        downloadPath: `/api/v1/files/${d.fileId}`,
        createdAt: d.createdAt.toISOString(),
      })),
      createdAt: org.createdAt.toISOString(),
      updatedAt: org.updatedAt.toISOString(),
    };
  }

  async listOrganizationsForUser(userId: string): Promise<OrganizationDto[]> {
    const memberships = await this.db
      .select({ orgId: organizationMembers.organizationId })
      .from(organizationMembers)
      .where(and(eq(organizationMembers.userId, userId), eq(organizationMembers.status, 'ACTIVE')));

    const result: OrganizationDto[] = [];
    for (const m of memberships) {
      const dto = await this.loadOrganizationDto(this.db, m.orgId);
      if (dto) result.push(dto);
    }
    return result;
  }

  async createOrganizationWithOwner(
    tx: OrgDbTx,
    params: {
      ownerUserId: string;
      code: string;
      legalName: string;
      tradeName: string | null;
      gstin: string | null;
      panMasked: string | null;
      primaryCity: string;
      supportPhone: string | null;
      requestId: string;
    },
  ): Promise<string> {
    const [created] = await tx
      .insert(organizations)
      .values({
        code: params.code,
        legalName: params.legalName,
        tradeName: params.tradeName,
        gstin: params.gstin,
        panMasked: params.panMasked,
        primaryCity: params.primaryCity,
        supportPhone: params.supportPhone,
        kycStatus: 'PENDING',
      })
      .returning();

    if (!created) throw new Error('Failed to create organization');

    await tx.insert(organizationMembers).values({
      organizationId: created.id,
      userId: params.ownerUserId,
      memberRole: 'OWNER',
      status: 'ACTIVE',
    });

    await tx.insert(auditLogs).values({
      actorUserId: params.ownerUserId,
      actorRole: 'PROVIDER_MANAGER',
      action: 'ORGANIZATION_CREATED',
      entityType: 'Organization',
      entityId: created.id,
      requestId: params.requestId,
      newValue: {
        code: created.code,
        legalName: created.legalName,
        primaryCity: created.primaryCity,
      },
    });

    return created.id;
  }

  async updateOrganizationDetails(
    tx: OrgDbTx,
    params: {
      orgId: string;
      actorUserId: string;
      requestId: string;
      legalName?: string;
      tradeName?: string | null;
      gstin?: string | null;
      panMasked?: string | null;
      primaryCity?: string;
      supportPhone?: string | null;
      reopenKyc: boolean;
    },
  ): Promise<void> {
    await tx
      .update(organizations)
      .set({
        ...(params.legalName !== undefined ? { legalName: params.legalName } : {}),
        ...(params.tradeName !== undefined ? { tradeName: params.tradeName } : {}),
        ...(params.gstin !== undefined ? { gstin: params.gstin } : {}),
        ...(params.panMasked !== undefined ? { panMasked: params.panMasked } : {}),
        ...(params.primaryCity !== undefined ? { primaryCity: params.primaryCity } : {}),
        ...(params.supportPhone !== undefined ? { supportPhone: params.supportPhone } : {}),
        ...(params.reopenKyc
          ? { kycStatus: 'PENDING', kycReviewNotes: null, kycReasonCode: null }
          : {}),
        updatedAt: new Date(),
      })
      .where(eq(organizations.id, params.orgId));

    await tx.insert(auditLogs).values({
      actorUserId: params.actorUserId,
      actorRole: 'PROVIDER_MANAGER',
      action: 'ORGANIZATION_UPDATED',
      entityType: 'Organization',
      entityId: params.orgId,
      requestId: params.requestId,
      newValue: { reopenKyc: params.reopenKyc },
    });
  }

  async replaceServiceAreas(
    tx: OrgDbTx,
    orgId: string,
    pincodes: string[],
    city: string,
  ): Promise<void> {
    await tx.delete(providerServiceAreas).where(eq(providerServiceAreas.organizationId, orgId));
    const uniquePins = Array.from(new Set(pincodes));
    if (uniquePins.length > 0) {
      await tx.insert(providerServiceAreas).values(
        uniquePins.map((pincode) => ({
          organizationId: orgId,
          pincode,
          city,
          isActive: true,
        })),
      );
    }
  }

  async listStaffMembers(orgId: string): Promise<OrganizationMemberDto[]> {
    const memberRows = await this.db
      .select({
        id: organizationMembers.id,
        organizationId: organizationMembers.organizationId,
        userId: organizationMembers.userId,
        memberRole: organizationMembers.memberRole,
        status: organizationMembers.status,
        joinedAt: organizationMembers.joinedAt,
        fullName: userProfiles.fullName,
        email: users.email,
        phone: users.phone,
        technicianId: technicianProfiles.id,
        technicianCode: technicianProfiles.code,
        technicianKycStatus: technicianProfiles.kycStatus,
      })
      .from(organizationMembers)
      .innerJoin(users, eq(organizationMembers.userId, users.id))
      .innerJoin(userProfiles, eq(users.id, userProfiles.userId))
      .leftJoin(technicianProfiles, eq(users.id, technicianProfiles.userId))
      .where(
        and(
          eq(organizationMembers.organizationId, orgId),
          eq(organizationMembers.status, 'ACTIVE'),
        ),
      )
      .orderBy(organizationMembers.joinedAt);

    const techIds = memberRows.map((m) => m.technicianId).filter((id): id is string => Boolean(id));

    const areaMap = new Map<string, string[]>();
    if (techIds.length > 0) {
      const areas = await this.db
        .select({
          technicianId: technicianServiceAreas.technicianId,
          pincode: technicianServiceAreas.pincode,
        })
        .from(technicianServiceAreas)
        .where(inArray(technicianServiceAreas.technicianId, techIds));
      for (const a of areas) {
        if (!areaMap.has(a.technicianId)) areaMap.set(a.technicianId, []);
        areaMap.get(a.technicianId)!.push(a.pincode);
      }
    }

    return memberRows.map((m) => ({
      id: m.id,
      organizationId: m.organizationId,
      userId: m.userId,
      fullName: m.fullName,
      email: m.email,
      phone: m.phone,
      memberRole: m.memberRole as OrgMemberRole,
      status: m.status as 'ACTIVE' | 'REMOVED',
      technicianCode: m.technicianCode ?? null,
      technicianKycStatus: (m.technicianKycStatus as KycStatus | null) ?? null,
      servicePincodes: m.technicianId ? (areaMap.get(m.technicianId) ?? []) : [],
      joinedAt: m.joinedAt.toISOString(),
    }));
  }

  async listInvitations(orgId: string): Promise<OrganizationInvitationDto[]> {
    const rows = await this.db
      .select()
      .from(organizationInvitations)
      .where(eq(organizationInvitations.organizationId, orgId))
      .orderBy(desc(organizationInvitations.createdAt));

    return rows.map((r) => ({
      id: r.id,
      organizationId: r.organizationId,
      email: r.email,
      memberRole: r.memberRole as OrgMemberRole,
      status: r.status as InvitationStatus,
      expiresAt: r.expiresAt.toISOString(),
      createdAt: r.createdAt.toISOString(),
    }));
  }

  async insertInvitation(
    tx: OrgDbTx,
    params: {
      organizationId: string;
      invitedByUserId: string;
      email: string;
      memberRole: OrgMemberRole;
      tokenHash: string;
      expiresAt: Date;
    },
  ): Promise<OrganizationInvitationDto> {
    const [created] = await tx
      .insert(organizationInvitations)
      .values({
        organizationId: params.organizationId,
        invitedByUserId: params.invitedByUserId,
        email: params.email,
        memberRole: params.memberRole,
        tokenHash: params.tokenHash,
        status: 'PENDING',
        expiresAt: params.expiresAt,
      })
      .returning();

    if (!created) throw new Error('Failed to create organization invitation');
    return {
      id: created.id,
      organizationId: created.organizationId,
      email: created.email,
      memberRole: created.memberRole as OrgMemberRole,
      status: created.status as InvitationStatus,
      expiresAt: created.expiresAt.toISOString(),
      createdAt: created.createdAt.toISOString(),
    };
  }

  async revokeInvitation(orgId: string, invitationId: string): Promise<boolean> {
    const [updated] = await this.db
      .update(organizationInvitations)
      .set({ status: 'REVOKED' })
      .where(
        and(
          eq(organizationInvitations.id, invitationId),
          eq(organizationInvitations.organizationId, orgId),
          eq(organizationInvitations.status, 'PENDING'),
        ),
      )
      .returning({ id: organizationInvitations.id });
    return Boolean(updated);
  }

  async findInvitationByTokenHash(executor: Database | OrgDbTx, tokenHash: string) {
    const [row] = await executor
      .select({
        invitation: organizationInvitations,
        organizationName: organizations.legalName,
        organizationCode: organizations.code,
      })
      .from(organizationInvitations)
      .innerJoin(organizations, eq(organizationInvitations.organizationId, organizations.id))
      .where(eq(organizationInvitations.tokenHash, tokenHash))
      .limit(1);

    return row ?? null;
  }

  async acceptInvitationTx(
    tx: OrgDbTx,
    params: {
      invitationId: string;
      organizationId: string;
      userId: string;
      memberRole: OrgMemberRole;
      requestId: string;
    },
  ): Promise<void> {
    const [accepted] = await tx
      .update(organizationInvitations)
      .set({
        status: 'ACCEPTED',
        acceptedByUserId: params.userId,
        acceptedAt: new Date(),
      })
      .where(
        and(
          eq(organizationInvitations.id, params.invitationId),
          eq(organizationInvitations.status, 'PENDING'),
          gt(organizationInvitations.expiresAt, new Date()),
        ),
      )
      .returning({ id: organizationInvitations.id });

    if (!accepted) {
      throw new ValidationError('Invitation is invalid, already used, or expired');
    }

    const existingMember = await this.findActiveMembership(
      tx,
      params.organizationId,
      params.userId,
    );
    if (!existingMember) {
      await tx.insert(organizationMembers).values({
        organizationId: params.organizationId,
        userId: params.userId,
        memberRole: params.memberRole,
        status: 'ACTIVE',
      });
    }

    await tx
      .update(technicianProfiles)
      .set({ primaryOrganizationId: params.organizationId, updatedAt: new Date() })
      .where(eq(technicianProfiles.userId, params.userId));

    await tx.insert(auditLogs).values({
      actorUserId: params.userId,
      actorRole: params.memberRole,
      action: 'ORG_INVITATION_ACCEPTED',
      entityType: 'Organization',
      entityId: params.organizationId,
      requestId: params.requestId,
      newValue: { invitationId: params.invitationId, memberRole: params.memberRole },
    });
  }

  async upsertVerificationDocument(
    tx: OrgDbTx,
    params: {
      organizationId: string;
      fileId: string;
      documentType: OrgDocumentType;
      uploadedByUserId: string;
    },
  ): Promise<typeof organizationVerificationDocuments.$inferSelect> {
    await tx
      .update(organizationVerificationDocuments)
      .set({ isCurrent: false, updatedAt: new Date() })
      .where(
        and(
          eq(organizationVerificationDocuments.organizationId, params.organizationId),
          eq(organizationVerificationDocuments.documentType, params.documentType),
          eq(organizationVerificationDocuments.isCurrent, true),
        ),
      );

    const [inserted] = await tx
      .insert(organizationVerificationDocuments)
      .values({
        organizationId: params.organizationId,
        fileId: params.fileId,
        documentType: params.documentType,
        status: 'PENDING',
        isCurrent: true,
        uploadedByUserId: params.uploadedByUserId,
      })
      .returning();

    await tx
      .update(organizations)
      .set({ kycStatus: 'PENDING', updatedAt: new Date() })
      .where(eq(organizations.id, params.organizationId));

    if (!inserted) throw new Error('Failed to store organization verification document');
    return inserted;
  }

  async listOrganizationsForAdminQueue(): Promise<AdminKycQueueItemDto[]> {
    const orgRows = await this.db
      .select()
      .from(organizations)
      .orderBy(desc(organizations.updatedAt));

    const results: AdminKycQueueItemDto[] = [];
    for (const org of orgRows) {
      const areas = await this.db
        .select({ pincode: providerServiceAreas.pincode })
        .from(providerServiceAreas)
        .where(
          and(
            eq(providerServiceAreas.organizationId, org.id),
            eq(providerServiceAreas.isActive, true),
          ),
        );

      const docs = await this.db
        .select({
          id: organizationVerificationDocuments.id,
          fileId: organizationVerificationDocuments.fileId,
          documentType: organizationVerificationDocuments.documentType,
          status: organizationVerificationDocuments.status,
          reviewerNote: organizationVerificationDocuments.reviewerNote,
          originalFilename: fileObjects.originalFilename,
        })
        .from(organizationVerificationDocuments)
        .innerJoin(fileObjects, eq(organizationVerificationDocuments.fileId, fileObjects.id))
        .where(
          and(
            eq(organizationVerificationDocuments.organizationId, org.id),
            eq(organizationVerificationDocuments.isCurrent, true),
          ),
        );

      const pinsLabel = areas
        .map((a) => a.pincode)
        .slice(0, 4)
        .join(', ');
      results.push({
        entityType: 'ORGANIZATION',
        entityId: org.id,
        code: org.code,
        entityName: org.legalName,
        cityPins: pinsLabel ? `${org.primaryCity} · ${pinsLabel}` : org.primaryCity,
        taxOrIdentityRef: org.gstin ?? org.code,
        panMasked: org.panMasked,
        kycStatus: org.kycStatus as KycStatus,
        reasonCode: org.kycReasonCode,
        reviewNotes: org.kycReviewNotes,
        submittedAt: org.updatedAt.toISOString(),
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
    return results;
  }

  async decideOrganizationKycTx(
    tx: OrgDbTx,
    params: {
      orgId: string;
      reviewerUserId: string;
      reviewerRole: string | null;
      decision: KycDecision;
      reasonCode?: string;
      notes: string;
      requestId: string;
    },
  ): Promise<void> {
    await tx
      .update(organizations)
      .set({
        kycStatus: params.decision,
        kycReviewedBy: params.reviewerUserId,
        kycReviewedAt: new Date(),
        kycReasonCode: params.reasonCode ?? null,
        kycReviewNotes: params.notes,
        updatedAt: new Date(),
      })
      .where(eq(organizations.id, params.orgId));

    await tx
      .update(organizationVerificationDocuments)
      .set({
        status: params.decision,
        reviewerNote: params.notes,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(organizationVerificationDocuments.organizationId, params.orgId),
          eq(organizationVerificationDocuments.isCurrent, true),
        ),
      );

    await tx.insert(auditLogs).values({
      actorUserId: params.reviewerUserId,
      actorRole: params.reviewerRole,
      action: 'ORGANIZATION_KYC_DECIDED',
      entityType: 'Organization',
      entityId: params.orgId,
      requestId: params.requestId,
      reason: params.notes,
      newValue: { decision: params.decision, reasonCode: params.reasonCode ?? null },
    });

    await tx.insert(outboxEvents).values({
      eventId: crypto.randomUUID(),
      eventName: 'OrganizationKycDecided',
      eventVersion: 1,
      aggregateType: 'Organization',
      aggregateId: params.orgId,
      actorId: params.reviewerUserId,
      correlationId: crypto.randomUUID(),
      payload: {
        organizationId: params.orgId,
        decision: params.decision,
        reasonCode: params.reasonCode ?? null,
      },
      status: 'PENDING',
    });
  }
}
