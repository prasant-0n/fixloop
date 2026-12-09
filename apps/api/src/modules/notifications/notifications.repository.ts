import crypto from 'node:crypto';
import { and, desc, eq, inArray, isNull, lt, or, sql } from 'drizzle-orm';
import type {
  DataExportJobDto,
  NotificationCategory,
  NotificationDto,
  NotificationPreferencesDto,
} from '@fixloop/contracts';
import { ConflictError } from '@fixloop/shared-kernel';
import type { Database } from '../../shared/db/client.js';
import {
  auditLogs,
  authTokens,
  bookings,
  consentRecords,
  dataExportJobs,
  notificationPreferences,
  notifications,
  outboxEvents,
  repairRequests,
  userAddresses,
  userProfiles,
  userSessions,
  users,
} from '../../shared/db/schema/index.js';

function encodeCursor(createdAt: Date, id: string): string {
  return Buffer.from(`${createdAt.toISOString()}|${id}`, 'utf8').toString('base64url');
}

function decodeCursor(cursor: string): { createdAt: Date; id: string } | null {
  try {
    const raw = Buffer.from(cursor, 'base64url').toString('utf8');
    const [iso, id] = raw.split('|');
    if (!iso || !id) return null;
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return null;
    return { createdAt: date, id };
  } catch {
    return null;
  }
}

export class NotificationsRepository {
  constructor(private readonly db: Database) {}

  async listForUser(
    userId: string,
    cursor?: string,
    limit = 20,
  ): Promise<{ notifications: NotificationDto[]; unreadCount: number; nextCursor: string | null }> {
    const boundedLimit = Math.min(Math.max(limit, 1), 50);
    const parsedCursor = cursor ? decodeCursor(cursor) : null;

    const condition = parsedCursor
      ? and(
          eq(notifications.userId, userId),
          or(
            lt(notifications.createdAt, parsedCursor.createdAt),
            and(
              eq(notifications.createdAt, parsedCursor.createdAt),
              lt(notifications.id, parsedCursor.id),
            ),
          ),
        )
      : eq(notifications.userId, userId);

    const [rows, unreadRow] = await Promise.all([
      this.db
        .select()
        .from(notifications)
        .where(condition)
        .orderBy(desc(notifications.createdAt), desc(notifications.id))
        .limit(boundedLimit + 1),
      this.db
        .select({ count: sql<number>`count(*)::int` })
        .from(notifications)
        .where(and(eq(notifications.userId, userId), eq(notifications.isRead, false))),
    ]);

    const hasMore = rows.length > boundedLimit;
    const slice = hasMore ? rows.slice(0, boundedLimit) : rows;
    const last = slice.at(-1);

    return {
      notifications: slice.map((n) => ({
        id: n.id,
        eventId: n.eventId,
        eventName: n.eventName,
        category: n.category as NotificationCategory,
        title: n.title,
        body: n.body,
        actionPath: n.actionPath,
        isRead: n.isRead,
        readAt: n.readAt ? n.readAt.toISOString() : null,
        createdAt: n.createdAt.toISOString(),
      })),
      unreadCount: unreadRow[0]?.count ?? 0,
      nextCursor: hasMore && last ? encodeCursor(last.createdAt, last.id) : null,
    };
  }

  async markRead(userId: string, notificationId: string): Promise<NotificationDto | null> {
    const now = new Date();
    const [updated] = await this.db
      .update(notifications)
      .set({ isRead: true, readAt: now })
      .where(and(eq(notifications.id, notificationId), eq(notifications.userId, userId)))
      .returning();

    if (!updated) return null;
    return {
      id: updated.id,
      eventId: updated.eventId,
      eventName: updated.eventName,
      category: updated.category as NotificationCategory,
      title: updated.title,
      body: updated.body,
      actionPath: updated.actionPath,
      isRead: updated.isRead,
      readAt: updated.readAt ? updated.readAt.toISOString() : null,
      createdAt: updated.createdAt.toISOString(),
    };
  }

  async markAllRead(userId: string): Promise<void> {
    await this.db
      .update(notifications)
      .set({ isRead: true, readAt: new Date() })
      .where(and(eq(notifications.userId, userId), eq(notifications.isRead, false)));
  }

  async getPreferences(userId: string): Promise<NotificationPreferencesDto> {
    const [row] = await this.db
      .select()
      .from(notificationPreferences)
      .where(eq(notificationPreferences.userId, userId))
      .limit(1);

    if (!row) {
      return {
        inAppEnabled: true,
        emailEnabled: true,
        marketingOptIn: false,
        updatedAt: new Date().toISOString(),
      };
    }
    return {
      inAppEnabled: row.inAppEnabled,
      emailEnabled: row.emailEnabled,
      marketingOptIn: row.marketingOptIn,
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  async upsertPreferences(
    userId: string,
    patch: { inAppEnabled?: boolean; emailEnabled?: boolean; marketingOptIn?: boolean },
  ): Promise<NotificationPreferencesDto> {
    const current = await this.getPreferences(userId);
    const now = new Date();
    const [saved] = await this.db
      .insert(notificationPreferences)
      .values({
        userId,
        inAppEnabled: patch.inAppEnabled ?? current.inAppEnabled,
        emailEnabled: patch.emailEnabled ?? current.emailEnabled,
        marketingOptIn: patch.marketingOptIn ?? current.marketingOptIn,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: notificationPreferences.userId,
        set: {
          inAppEnabled: patch.inAppEnabled ?? current.inAppEnabled,
          emailEnabled: patch.emailEnabled ?? current.emailEnabled,
          marketingOptIn: patch.marketingOptIn ?? current.marketingOptIn,
          updatedAt: now,
        },
      })
      .returning();

    return {
      inAppEnabled: saved!.inAppEnabled,
      emailEnabled: saved!.emailEnabled,
      marketingOptIn: saved!.marketingOptIn,
      updatedAt: saved!.updatedAt.toISOString(),
    };
  }

  async collectUserExportBundle(userId: string) {
    const [userRow, profileRow, addresses, consents, requests, userBookings] = await Promise.all([
      this.db
        .select({
          id: users.id,
          email: users.email,
          phone: users.phone,
          accountStatus: users.accountStatus,
          createdAt: users.createdAt,
        })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1),
      this.db
        .select({
          fullName: userProfiles.fullName,
          preferredLanguage: userProfiles.preferredLanguage,
        })
        .from(userProfiles)
        .where(eq(userProfiles.userId, userId))
        .limit(1),
      this.db.select().from(userAddresses).where(eq(userAddresses.userId, userId)),
      this.db.select().from(consentRecords).where(eq(consentRecords.userId, userId)),
      this.db
        .select({
          id: repairRequests.id,
          code: repairRequests.code,
          title: repairRequests.title,
          status: repairRequests.status,
          preferredDateIst: repairRequests.preferredDateIst,
          citySnapshot: repairRequests.citySnapshot,
          pincodeSnapshot: repairRequests.pincodeSnapshot,
          createdAt: repairRequests.createdAt,
        })
        .from(repairRequests)
        .where(eq(repairRequests.customerId, userId)),
      this.db
        .select({
          id: bookings.id,
          code: bookings.code,
          status: bookings.status,
          finalTotalInr: bookings.finalTotalInr,
          scheduledDateIst: bookings.scheduledDateIst,
          createdAt: bookings.createdAt,
        })
        .from(bookings)
        .where(eq(bookings.customerId, userId)),
    ]);

    return {
      exportedAt: new Date().toISOString(),
      account: userRow[0] ?? null,
      profile: profileRow[0] ?? null,
      addresses,
      consents,
      repairRequests: requests,
      bookings: userBookings,
    };
  }

  async insertCompletedExportJob(
    userId: string,
    fileId: string,
    requestId: string,
  ): Promise<DataExportJobDto> {
    const now = new Date();
    const [job] = await this.db
      .insert(dataExportJobs)
      .values({
        userId,
        status: 'COMPLETED',
        fileId,
        requestedAt: now,
        completedAt: now,
      })
      .returning();

    await this.db.insert(auditLogs).values({
      actorUserId: userId,
      actorRole: 'USER',
      action: 'DATA_EXPORT_COMPLETED',
      entityType: 'DataExportJob',
      entityId: job!.id,
      requestId,
    });

    return {
      id: job!.id,
      status: 'COMPLETED',
      fileId: job!.fileId,
      downloadPath: `/api/v1/files/${job!.fileId}`,
      errorMessage: null,
      requestedAt: job!.requestedAt.toISOString(),
      completedAt: job!.completedAt ? job!.completedAt.toISOString() : null,
    };
  }

  async listExportJobs(userId: string): Promise<DataExportJobDto[]> {
    const rows = await this.db
      .select()
      .from(dataExportJobs)
      .where(eq(dataExportJobs.userId, userId))
      .orderBy(desc(dataExportJobs.requestedAt));

    return rows.map((j) => ({
      id: j.id,
      status: j.status as DataExportJobDto['status'],
      fileId: j.fileId,
      downloadPath: j.fileId ? `/api/v1/files/${j.fileId}` : null,
      errorMessage: j.errorMessage,
      requestedAt: j.requestedAt.toISOString(),
      completedAt: j.completedAt ? j.completedAt.toISOString() : null,
    }));
  }

  async getExportJob(userId: string, jobId: string): Promise<DataExportJobDto | null> {
    const [j] = await this.db
      .select()
      .from(dataExportJobs)
      .where(and(eq(dataExportJobs.id, jobId), eq(dataExportJobs.userId, userId)))
      .limit(1);

    if (!j) return null;
    return {
      id: j.id,
      status: j.status as DataExportJobDto['status'],
      fileId: j.fileId,
      downloadPath: j.fileId ? `/api/v1/files/${j.fileId}` : null,
      errorMessage: j.errorMessage,
      requestedAt: j.requestedAt.toISOString(),
      completedAt: j.completedAt ? j.completedAt.toISOString() : null,
    };
  }

  async requestAccountDeletionTx(userId: string, reason: string, requestId: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      const [activeBooking] = await tx
        .select({ id: bookings.id })
        .from(bookings)
        .where(
          and(
            eq(bookings.customerId, userId),
            inArray(bookings.status, ['CONFIRMED', 'IN_PROGRESS', 'COMPLETION_PENDING']),
          ),
        )
        .limit(1);

      if (activeBooking) {
        throw new ConflictError(
          'INVALID_STATE_TRANSITION',
          'Cannot delete account while confirmed or in-progress bookings remain open',
        );
      }

      const now = new Date();
      await tx
        .update(users)
        .set({ accountStatus: 'DELETION_PENDING', updatedAt: now })
        .where(eq(users.id, userId));

      await tx
        .update(userSessions)
        .set({ revokedAt: now, revokedReason: 'ACCOUNT_DELETION_REQUESTED' })
        .where(and(eq(userSessions.userId, userId), isNull(userSessions.revokedAt)));

      await tx.insert(auditLogs).values({
        actorUserId: userId,
        actorRole: 'USER',
        action: 'ACCOUNT_DELETION_REQUESTED',
        entityType: 'User',
        entityId: userId,
        requestId,
        reason,
      });

      await tx.insert(outboxEvents).values({
        eventId: crypto.randomUUID(),
        eventName: 'AccountDeletionRequested',
        eventVersion: 1,
        aggregateType: 'User',
        aggregateId: userId,
        actorId: userId,
        correlationId: crypto.randomUUID(),
        payload: { userId, reason },
        status: 'PENDING',
      });
    });
  }

  async anonymizePendingAccount(userId: string): Promise<boolean> {
    return this.db.transaction(async (tx) => {
      const [user] = await tx.select().from(users).where(eq(users.id, userId)).for('update');

      if (!user || user.accountStatus !== 'DELETION_PENDING') {
        return false;
      }

      const now = new Date();
      await tx
        .update(users)
        .set({
          email: `anonymized-${userId}@redacted.fixloop.invalid`,
          phone: null,
          phoneVerifiedAt: null,
          passwordHash: 'ANONYMIZED',
          accountStatus: 'ANONYMIZED',
          updatedAt: now,
        })
        .where(eq(users.id, userId));

      await tx
        .update(userProfiles)
        .set({
          fullName: 'Deleted User',
          updatedAt: now,
        })
        .where(eq(userProfiles.userId, userId));

      await tx.delete(userAddresses).where(eq(userAddresses.userId, userId));
      await tx.delete(authTokens).where(eq(authTokens.userId, userId));
      await tx.delete(userSessions).where(eq(userSessions.userId, userId));

      await tx
        .update(repairRequests)
        .set({ streetLineSnapshot: 'REDACTED_ON_DELETION', addressId: null, updatedAt: now })
        .where(eq(repairRequests.customerId, userId));

      await tx
        .update(bookings)
        .set({ streetLineSnapshot: 'REDACTED_ON_DELETION', addressId: null, updatedAt: now })
        .where(eq(bookings.customerId, userId));

      await tx.insert(auditLogs).values({
        actorUserId: null,
        actorRole: 'SYSTEM_WORKER',
        action: 'ACCOUNT_ANONYMIZED',
        entityType: 'User',
        entityId: userId,
        requestId: `dpdpa-anon-${userId}`,
      });

      return true;
    });
  }
}
