import { and, eq } from 'drizzle-orm';
import type { Readable } from 'node:stream';
import { ForbiddenError, NotFoundError } from '@fixloop/shared-kernel';
import type { ActorContext } from '../auth/auth.middleware.js';
import type { Database } from '../db/client.js';
import { fileObjects, organizationMembers } from '../db/schema/index.js';
import type { StoragePort } from './storage.port.js';
import { type SupportedUploadKind, validateUploadedBinary } from './upload-validator.js';

export type FileAccessScope = 'TECH_KYC' | 'ORG_KYC';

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
  }): Promise<StoredFileRecord> {
    const allowedKinds = params.allowedKinds ?? ['PDF', 'PNG', 'JPEG', 'WEBP'];
    const isPdf = params.claimedMimeType.toLowerCase().includes('pdf');
    const maxBytes = isPdf ? this.maxDocBytes : Math.max(this.maxDocBytes, this.maxImageBytes);

    const validated = validateUploadedBinary({
      buffer: params.buffer,
      originalFilename: params.originalFilename,
      claimedMimeType: params.claimedMimeType,
      allowedKinds,
      maxBytes,
      keyPrefix: params.accessScope.toLowerCase(),
    });

    await this.storage.putObject({
      key: validated.storageKey,
      buffer: params.buffer,
    });

    try {
      const [inserted] = await this.db
        .insert(fileObjects)
        .values({
          storageKey: validated.storageKey,
          originalFilename: validated.sanitizedFilename,
          mimeType: validated.mimeType,
          byteSize: validated.byteSize,
          sha256: validated.sha256,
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
