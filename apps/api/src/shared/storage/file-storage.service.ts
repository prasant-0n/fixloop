import crypto from 'node:crypto';
import { and, eq, inArray } from 'drizzle-orm';
import type { Readable } from 'node:stream';
import { ForbiddenError, NotFoundError } from '@fixloop/shared-kernel';
import type { ActorContext } from '../auth/auth.middleware.js';
import type { Database } from '../db/client.js';
import {
  bookings,
  disputeEvidence,
  disputes,
  fileObjects,
  matchingCandidates,
  organizationMembers,
  repairRequestAttachments,
  serviceEvidence,
  technicianProfiles,
} from '../db/schema/index.js';
import { stripImageMetadata } from './exif-stripper.js';
import type { StoragePort } from './storage.port.js';
import { type SupportedUploadKind, validateUploadedBinary } from './upload-validator.js';

export type FileAccessScope =
  | 'TECH_KYC'
  | 'ORG_KYC'
  | 'REQUEST_PHOTO'
  | 'SERVICE_EVIDENCE'
  | 'DISPUTE_EVIDENCE'
  | 'DATA_EXPORT';

export interface StoredFileRecord {
  id: string;
  originalFilename: string;
  mimeType: string;
  byteSize: number;
  sha256: string;
  accessScope: string;
  downloadPath: string;
  createdAt: Date;
}

export class FileStorageService {
  constructor(
    private readonly db: Database,
    private readonly storage: StoragePort,
    private readonly maxDocBytes: number,
    private readonly maxImageBytes: number,
  ) {}

  async storeValidatedUpload(params: {
    buffer: Buffer;
    originalFilename: string;
    claimedMimeType: string;
    allowedKinds?: ReadonlyArray<SupportedUploadKind>;
    accessScope: FileAccessScope;
    uploadedByUserId: string;
    ownerUserId: string;
    organizationId?: string | null;
    stripMetadata?: boolean;
  }): Promise<StoredFileRecord> {
    const allowedKinds = params.allowedKinds ?? ['PDF', 'PNG', 'JPEG', 'WEBP'];
    const isDoc =
      params.accessScope !== 'REQUEST_PHOTO' && params.accessScope !== 'SERVICE_EVIDENCE';
    const maxBytes = isDoc ? this.maxDocBytes : this.maxImageBytes;

    const validated = validateUploadedBinary({
      buffer: params.buffer,
      originalFilename: params.originalFilename,
      claimedMimeType: params.claimedMimeType,
      allowedKinds,
      maxBytes,
      keyPrefix: params.accessScope.toLowerCase(),
    });

    const finalBuffer = params.stripMetadata
      ? stripImageMetadata(params.buffer, validated.kind)
      : params.buffer;
    const finalSha256 = params.stripMetadata
      ? crypto.createHash('sha256').update(finalBuffer).digest('hex')
      : validated.sha256;

    await this.storage.putObject({
      key: validated.storageKey,
      buffer: finalBuffer,
    });

    try {
      const [inserted] = await this.db
        .insert(fileObjects)
        .values({
          storageKey: validated.storageKey,
          originalFilename: validated.sanitizedFilename,
          mimeType: validated.mimeType,
          byteSize: finalBuffer.length,
          sha256: finalSha256,
          uploadedByUserId: params.uploadedByUserId,
          ownerUserId: params.ownerUserId,
          organizationId: params.organizationId ?? null,
          accessScope: params.accessScope,
        })
        .returning();

      if (!inserted) {
        throw new Error('Failed to persist file metadata');
      }

      return {
        id: inserted.id,
        originalFilename: inserted.originalFilename,
        mimeType: inserted.mimeType,
        byteSize: inserted.byteSize,
        sha256: inserted.sha256,
        accessScope: inserted.accessScope,
        downloadPath: `/api/v1/files/${inserted.id}`,
        createdAt: inserted.createdAt,
      };
    } catch (error) {
      await this.storage.deleteObject(validated.storageKey).catch(() => undefined);
      throw error;
    }
  }

  async storeGeneratedExportFile(params: {
    buffer: Buffer;
    originalFilename: string;
    ownerUserId: string;
  }): Promise<StoredFileRecord> {
    const sha256 = crypto.createHash('sha256').update(params.buffer).digest('hex');
    const storageKey = `data_export/${crypto.randomUUID()}.json`;
    await this.storage.putObject({ key: storageKey, buffer: params.buffer });
    try {
      const [inserted] = await this.db
        .insert(fileObjects)
        .values({
          storageKey,
          originalFilename: params.originalFilename,
          mimeType: 'application/json',
          byteSize: params.buffer.length,
          sha256,
          uploadedByUserId: params.ownerUserId,
          ownerUserId: params.ownerUserId,
          organizationId: null,
          accessScope: 'DATA_EXPORT',
        })
        .returning();
      if (!inserted) throw new Error('Failed to persist data export file');
      return {
        id: inserted.id,
        originalFilename: inserted.originalFilename,
        mimeType: inserted.mimeType,
        byteSize: inserted.byteSize,
        sha256: inserted.sha256,
        accessScope: inserted.accessScope,
        downloadPath: `/api/v1/files/${inserted.id}`,
        createdAt: inserted.createdAt,
      };
    } catch (err) {
      await this.storage.deleteObject(storageKey).catch(() => undefined);
      throw err;
    }
  }

  async authorizeAndOpenStream(
    fileId: string,
    actor: ActorContext,
  ): Promise<{
    id: string;
    originalFilename: string;
    mimeType: string;
    byteSize: number;
    stream: Readable;
  }> {
    const [fileRow] = await this.db
      .select()
      .from(fileObjects)
      .where(eq(fileObjects.id, fileId))
      .limit(1);

    if (!fileRow) {
      throw new NotFoundError('Document file was not found');
    }

    const hasVerifyPermission = actor.permissions.includes('technician:verify');
    let authorized = false;

    if (fileRow.accessScope === 'TECH_KYC') {
      authorized = fileRow.ownerUserId === actor.userId || hasVerifyPermission;
    } else if (fileRow.accessScope === 'ORG_KYC') {
      if (hasVerifyPermission) {
        authorized = true;
      } else if (fileRow.organizationId) {
        const [membership] = await this.db
          .select({ id: organizationMembers.id, memberRole: organizationMembers.memberRole })
          .from(organizationMembers)
          .where(
            and(
              eq(organizationMembers.organizationId, fileRow.organizationId),
              eq(organizationMembers.userId, actor.userId),
              eq(organizationMembers.status, 'ACTIVE'),
            ),
          )
          .limit(1);

        authorized =
          Boolean(membership) &&
          (membership!.memberRole === 'OWNER' || membership!.memberRole === 'MANAGER');
      }
    } else if (fileRow.accessScope === 'REQUEST_PHOTO') {
      if (
        fileRow.ownerUserId === actor.userId ||
        actor.permissions.includes('admin:dashboard:read')
      ) {
        authorized = true;
      } else {
        const [matched] = await this.db
          .select({ id: matchingCandidates.id })
          .from(repairRequestAttachments)
          .innerJoin(
            matchingCandidates,
            eq(repairRequestAttachments.repairRequestId, matchingCandidates.repairRequestId),
          )
          .innerJoin(technicianProfiles, eq(matchingCandidates.technicianId, technicianProfiles.id))
          .where(
            and(
              eq(repairRequestAttachments.fileId, fileRow.id),
              eq(technicianProfiles.userId, actor.userId),
              inArray(matchingCandidates.status, ['OFFERED', 'QUOTED']),
            ),
          )
          .limit(1);
        authorized = Boolean(matched);
      }
    } else if (fileRow.accessScope === 'SERVICE_EVIDENCE') {
      if (
        fileRow.ownerUserId === actor.userId ||
        actor.permissions.includes('admin:dashboard:read')
      ) {
        authorized = true;
      } else {
        const [ev] = await this.db
          .select({
            customerId: bookings.customerId,
            assignedTechnicianId: bookings.assignedTechnicianId,
            organizationId: bookings.organizationId,
          })
          .from(serviceEvidence)
          .innerJoin(bookings, eq(serviceEvidence.bookingId, bookings.id))
          .where(eq(serviceEvidence.fileId, fileRow.id))
          .limit(1);

        if (ev) {
          if (ev.customerId === actor.userId) {
            authorized = true;
          } else if (ev.assignedTechnicianId) {
            const [tech] = await this.db
              .select({ id: technicianProfiles.id })
              .from(technicianProfiles)
              .where(
                and(
                  eq(technicianProfiles.id, ev.assignedTechnicianId),
                  eq(technicianProfiles.userId, actor.userId),
                ),
              )
              .limit(1);
            authorized = Boolean(tech);
          }
          if (!authorized && ev.organizationId) {
            const [member] = await this.db
              .select({ memberRole: organizationMembers.memberRole })
              .from(organizationMembers)
              .where(
                and(
                  eq(organizationMembers.organizationId, ev.organizationId),
                  eq(organizationMembers.userId, actor.userId),
                  eq(organizationMembers.status, 'ACTIVE'),
                ),
              )
              .limit(1);
            authorized =
              Boolean(member) &&
              (member!.memberRole === 'OWNER' || member!.memberRole === 'MANAGER');
          }
        }
      }
    } else if (fileRow.accessScope === 'DISPUTE_EVIDENCE') {
      if (
        fileRow.ownerUserId === actor.userId ||
        actor.permissions.includes('dispute:resolve') ||
        actor.permissions.includes('admin:dashboard:read')
      ) {
        authorized = true;
      } else {
        const [ev] = await this.db
          .select({
            openedByUserId: disputes.openedByUserId,
            customerId: bookings.customerId,
            assignedTechnicianId: bookings.assignedTechnicianId,
            organizationId: bookings.organizationId,
          })
          .from(disputeEvidence)
          .innerJoin(disputes, eq(disputeEvidence.disputeId, disputes.id))
          .innerJoin(bookings, eq(disputes.bookingId, bookings.id))
          .where(eq(disputeEvidence.fileId, fileRow.id))
          .limit(1);

        if (ev) {
          if (ev.openedByUserId === actor.userId || ev.customerId === actor.userId) {
            authorized = true;
          } else if (ev.assignedTechnicianId) {
            const [tech] = await this.db
              .select({ id: technicianProfiles.id })
              .from(technicianProfiles)
              .where(
                and(
                  eq(technicianProfiles.id, ev.assignedTechnicianId),
                  eq(technicianProfiles.userId, actor.userId),
                ),
              )
              .limit(1);
            authorized = Boolean(tech);
          }
          if (!authorized && ev.organizationId) {
            const [member] = await this.db
              .select({ memberRole: organizationMembers.memberRole })
              .from(organizationMembers)
              .where(
                and(
                  eq(organizationMembers.organizationId, ev.organizationId),
                  eq(organizationMembers.userId, actor.userId),
                  eq(organizationMembers.status, 'ACTIVE'),
                ),
              )
              .limit(1);
            authorized =
              Boolean(member) &&
              (member!.memberRole === 'OWNER' || member!.memberRole === 'MANAGER');
          }
        }
      }
    } else {
      authorized = fileRow.ownerUserId === actor.userId;
    }

    if (!authorized) {
      throw new ForbiddenError(
        'FORBIDDEN_RESOURCE',
        'You are not authorized to download this protected document',
      );
    }

    const stream = await this.storage.getObjectStream(fileRow.storageKey);
    return {
      id: fileRow.id,
      originalFilename: fileRow.originalFilename,
      mimeType: fileRow.mimeType,
      byteSize: fileRow.byteSize,
      stream,
    };
  }
}
