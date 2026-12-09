import type {
  AccountDeletionResponseDto,
  DataExportJobDto,
  NotificationDto,
  NotificationPreferencesDto,
  RequestAccountDeletionInput,
  UpdateNotificationPreferencesInput,
} from '@fixloop/contracts';
import { NotFoundError } from '@fixloop/shared-kernel';
import type { ActorContext } from '../../shared/auth/auth.middleware.js';
import type { FileStorageService } from '../../shared/storage/file-storage.service.js';
import { NotificationsRepository } from './notifications.repository.js';

export class NotificationsService {
  constructor(
    private readonly repo: NotificationsRepository,
    private readonly fileStorageService: FileStorageService,
  ) {}

  async listNotifications(actor: ActorContext, cursor?: string, limit?: number) {
    return this.repo.listForUser(actor.userId, cursor, limit);
  }

  async markRead(actor: ActorContext, notificationId: string): Promise<NotificationDto> {
    const updated = await this.repo.markRead(actor.userId, notificationId);
    if (!updated) throw new NotFoundError('Notification not found');
    return updated;
  }

  async markAllRead(actor: ActorContext): Promise<void> {
    await this.repo.markAllRead(actor.userId);
  }

  async getPreferences(actor: ActorContext): Promise<NotificationPreferencesDto> {
    return this.repo.getPreferences(actor.userId);
  }

  async updatePreferences(
    actor: ActorContext,
    input: UpdateNotificationPreferencesInput,
  ): Promise<NotificationPreferencesDto> {
    return this.repo.upsertPreferences(actor.userId, input);
  }

  async requestDataExport(actor: ActorContext, correlationId: string): Promise<DataExportJobDto> {
    const bundle = await this.repo.collectUserExportBundle(actor.userId);
    const buffer = Buffer.from(JSON.stringify(bundle, null, 2), 'utf8');
    const stored = await this.fileStorageService.storeGeneratedExportFile({
      buffer,
      originalFilename: `fixloop-dpdpa-export-${actor.userId.slice(0, 8)}.json`,
      ownerUserId: actor.userId,
    });
    return this.repo.insertCompletedExportJob(actor.userId, stored.id, correlationId);
  }

  async listDataExportJobs(actor: ActorContext): Promise<DataExportJobDto[]> {
    return this.repo.listExportJobs(actor.userId);
  }

  async getDataExportJob(actor: ActorContext, jobId: string): Promise<DataExportJobDto> {
    const job = await this.repo.getExportJob(actor.userId, jobId);
    if (!job) throw new NotFoundError('Data export job not found');
    return job;
  }

  async requestAccountDeletion(
    actor: ActorContext,
    input: RequestAccountDeletionInput,
    correlationId: string,
  ): Promise<AccountDeletionResponseDto> {
    await this.repo.requestAccountDeletionTx(actor.userId, input.reason, correlationId);
    return {
      accountStatus: 'DELETION_PENDING',
      sessionsRevoked: true,
      anonymizationScheduled: true,
    };
  }
}
