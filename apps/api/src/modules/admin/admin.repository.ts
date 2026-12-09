import { and, desc, eq, gt, gte, inArray, isNull, lt, ne, or, sql } from 'drizzle-orm';
import type {
  AdminDashboardSummaryDto,
  AdminPriorityItemDto,
  AuditLogEntryDto,
  DecideFraudFlagInput,
  FraudFlagDto,
  FraudFlagStatus,
  FraudRuleKey,
  OpsExceptionItemDto,
  SystemPolicyDto,
  UpdateSystemPolicyInput,
} from '@fixloop/contracts';
import type { Database } from '../../shared/db/client.js';
import {
  auditLogs,
  bookings,
  disputes,
  fraudFlags,
  loginEvents,
  noShowRecords,
  notificationDeliveries,
  organizations,
  outboxEvents,
  processedEvents,
  repairRequests,
  reviews,
  roles,
  supportTickets,
  systemPolicies,
  technicianProfiles,
  userProfiles,
  userRoleAssignments,
  users,
  userSessions,
} from '../../shared/db/schema/index.js';
import { ForbiddenError, NotFoundError } from '@fixloop/shared-kernel';
import {
  DEFAULT_FRAUD_THRESHOLDS,
  evaluateDeterministicFraudSignals,
  maskSensitiveAuditValue,
  type FraudThresholds,
} from './admin.fraud.js';

export type AdminDbTx = Parameters<Parameters<Database['transaction']>[0]>[0];

function encodeCursor(createdAt: Date, id: string): string {
  return Buffer.from(`${createdAt.toISOString()}|${id}`, 'utf8').toString('base64url');
}

function decodeCursor(cursor: string): { createdAt: Date; id: string } | null {
  try {
    const raw = Buffer.from(cursor, 'base64url').toString('utf8');
    const sep = raw.indexOf('|');
    if (sep <= 0) return null;
    const d = new Date(raw.slice(0, sep));
    const id = raw.slice(sep + 1);
    if (Number.isNaN(d.getTime()) || !id) return null;
    return { createdAt: d, id };
  } catch {
    return null;
  }
}

export class AdminRepository {
  constructor(private readonly db: Database) {}

  async runInTx<T>(fn: (tx: AdminDbTx) => Promise<T>): Promise<T> {
    return this.db.transaction(fn);
  }

  private async getUserDisplayMap(
    tx: AdminDbTx,
    userIds: ReadonlyArray<string>,
  ): Promise<Map<string, string>> {
    const ids = Array.from(new Set(userIds.filter(Boolean)));
    if (ids.length === 0) return new Map();
    const rows = await tx
      .select({
        id: users.id,
        email: users.email,
        fullName: userProfiles.fullName,
      })
      .from(users)
      .leftJoin(userProfiles, eq(users.id, userProfiles.userId))
      .where(inArray(users.id, ids));
    const map = new Map<string, string>();
    for (const r of rows) {
      map.set(r.id, r.fullName ? `${r.fullName} (${r.email})` : r.email);
    }
    return map;
  }

  private async getOperationalThresholds(tx: AdminDbTx): Promise<FraudThresholds> {
    const [policy] = await tx
      .select({ rules: systemPolicies.rules })
      .from(systemPolicies)
      .where(
        and(
          eq(systemPolicies.policyKey, 'OPERATIONAL_GUARDRAILS'),
          eq(systemPolicies.isCurrent, true),
        ),
      )
      .limit(1);

    if (!policy) return DEFAULT_FRAUD_THRESHOLDS;
    const rules = policy.rules;
    return {
      authFailureAlertThreshold:
        typeof rules['authFailureAlertThreshold'] === 'number'
          ? rules['authFailureAlertThreshold']
          : DEFAULT_FRAUD_THRESHOLDS.authFailureAlertThreshold,
      repeatedFailureThreshold:
        typeof rules['repeatedFailureThreshold'] === 'number'
          ? rules['repeatedFailureThreshold']
          : DEFAULT_FRAUD_THRESHOLDS.repeatedFailureThreshold,
      spamRequestHourlyThreshold:
        typeof rules['spamRequestHourlyThreshold'] === 'number'
          ? rules['spamRequestHourlyThreshold']
          : DEFAULT_FRAUD_THRESHOLDS.spamRequestHourlyThreshold,
    };
  }

  async getDashboardSummary(tx: AdminDbTx): Promise<AdminDashboardSummaryDto> {
    const now = new Date();
    const stalePendingCutoff = new Date(now.getTime() - 2 * 60_000);

    const [
      pendingTechRes,
      pendingOrgRes,
      unassignedBkgRows,
      overdueBkgRows,
      noShowRows,
      openDisputeRows,
      openTicketRows,
      failedDeliveries,
      staleOutbox,
      openFraudRows,
      recentBookings,
      recentDisputes,
      unassignedCountRes,
      overdueCountRes,
      openDisputeCountRes,
      failedDeliveryCountRes,
      staleOutboxCountRes,
    ] = await Promise.all([
      tx
        .select({ count: sql<number>`count(*)::int` })
        .from(technicianProfiles)
        .where(eq(technicianProfiles.kycStatus, 'PENDING_REVIEW')),
      tx
        .select({ count: sql<number>`count(*)::int` })
        .from(organizations)
        .where(eq(organizations.kycStatus, 'PENDING_REVIEW')),
      tx
        .select({
          id: bookings.id,
          code: bookings.code,
          createdAt: bookings.createdAt,
          city: bookings.citySnapshot,
          pincode: bookings.pincodeSnapshot,
        })
        .from(bookings)
        .where(eq(bookings.status, 'PENDING_ACCEPTANCE'))
        .orderBy(bookings.createdAt)
        .limit(10),
      tx
        .select({
          id: bookings.id,
          code: bookings.code,
          scheduledEndAt: bookings.scheduledEndAt,
          status: bookings.status,
        })
        .from(bookings)
        .where(
          and(
            inArray(bookings.status, ['IN_PROGRESS', 'COMPLETION_PENDING']),
            lt(bookings.scheduledEndAt, now),
          ),
        )
        .orderBy(bookings.scheduledEndAt)
        .limit(10),
      tx.select({ count: sql<number>`count(*)::int` }).from(noShowRecords),
      tx
        .select({
          id: disputes.id,
          code: disputes.code,
          title: disputes.title,
          createdAt: disputes.createdAt,
        })
        .from(disputes)
        .where(
          inArray(disputes.status, [
            'OPENED',
            'UNDER_REVIEW',
            'INVESTIGATION',
            'AWAITING_INFORMATION',
            'ESCALATED',
          ]),
        )
        .orderBy(desc(disputes.createdAt))
        .limit(10),
      tx
        .select({ count: sql<number>`count(*)::int` })
        .from(supportTickets)
        .where(
          inArray(supportTickets.status, ['OPEN', 'IN_PROGRESS', 'AWAITING_CUSTOMER', 'ESCALATED']),
        ),
      tx
        .select({
          id: notificationDeliveries.id,
          eventId: notificationDeliveries.eventId,
          createdAt: notificationDeliveries.createdAt,
        })
        .from(notificationDeliveries)
        .where(eq(notificationDeliveries.status, 'FAILED'))
        .limit(10),
      tx
        .select({
          id: outboxEvents.id,
          eventName: outboxEvents.eventName,
          createdAt: outboxEvents.createdAt,
        })
        .from(outboxEvents)
        .where(
          and(ne(outboxEvents.status, 'PUBLISHED'), lt(outboxEvents.createdAt, stalePendingCutoff)),
        )
        .limit(10),
      tx
        .select({ count: sql<number>`count(*)::int` })
        .from(fraudFlags)
        .where(eq(fraudFlags.status, 'OPEN')),
      tx
        .select({ createdAt: bookings.createdAt })
        .from(bookings)
        .where(gte(bookings.createdAt, new Date(now.getTime() - 7 * 86_400_000))),
      tx
        .select({ createdAt: disputes.createdAt })
        .from(disputes)
        .where(gte(disputes.createdAt, new Date(now.getTime() - 7 * 86_400_000))),
      tx
        .select({ count: sql<number>`count(*)::int` })
        .from(bookings)
        .where(eq(bookings.status, 'PENDING_ACCEPTANCE')),
      tx
        .select({ count: sql<number>`count(*)::int` })
        .from(bookings)
        .where(
          and(
            inArray(bookings.status, ['IN_PROGRESS', 'COMPLETION_PENDING']),
            lt(bookings.scheduledEndAt, now),
          ),
        ),
      tx
        .select({ count: sql<number>`count(*)::int` })
        .from(disputes)
        .where(
          inArray(disputes.status, [
            'OPENED',
            'UNDER_REVIEW',
            'INVESTIGATION',
            'AWAITING_INFORMATION',
            'ESCALATED',
          ]),
        ),
      tx
        .select({ count: sql<number>`count(*)::int` })
        .from(notificationDeliveries)
        .where(eq(notificationDeliveries.status, 'FAILED')),
      tx
        .select({ count: sql<number>`count(*)::int` })
        .from(outboxEvents)
        .where(
          and(ne(outboxEvents.status, 'PUBLISHED'), lt(outboxEvents.createdAt, stalePendingCutoff)),
        ),
    ]);

    const priorityItems: AdminPriorityItemDto[] = [];
    for (const b of unassignedBkgRows.slice(0, 3)) {
      priorityItems.push({
        id: b.id,
        code: b.code,
        queue: 'Unassigned booking',
        title: `${b.code} awaiting assignment (${b.city} ${b.pincode})`,
        detail: 'Monitor SLA window and reassign if needed.',
        severity: 'WARNING',
        href: '/admin/exceptions',
        createdAt: b.createdAt.toISOString(),
      });
    }
    for (const o of overdueBkgRows.slice(0, 3)) {
      priorityItems.push({
        id: o.id,
        code: o.code,
        queue: 'Overdue execution',
        title: `${o.code} passed IST slot window in ${o.status}`,
        detail: 'Check technician completion evidence upload.',
        severity: 'CRITICAL',
        href: '/admin/exceptions',
        createdAt: o.scheduledEndAt.toISOString(),
      });
    }
    for (const d of openDisputeRows.slice(0, 3)) {
      priorityItems.push({
        id: d.id,
        code: d.code,
        queue: 'Open dispute',
        title: `${d.code}: ${d.title}`,
        detail: 'Independent case review pending moderator action.',
        severity: 'WARNING',
        href: '/admin/support',
        createdAt: d.createdAt.toISOString(),
      });
    }
    for (const f of staleOutbox.slice(0, 2)) {
      priorityItems.push({
        id: f.id,
        code: f.eventName,
        queue: 'Outbox backlog',
        title: `Pending outbox event ${f.eventName}`,
        detail: 'Verify worker relay or trigger safe manual retry.',
        severity: 'CRITICAL',
        href: '/admin/exceptions',
        createdAt: f.createdAt.toISOString(),
      });
    }

    const fmtDay = (d: Date) =>
      new Intl.DateTimeFormat('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'short',
      }).format(d);

    const dayBuckets = new Map<string, { bookings: number; disputes: number }>();
    for (let i = 4; i >= 0; i--) {
      const label = fmtDay(new Date(now.getTime() - i * 86_400_000));
      dayBuckets.set(label, { bookings: 0, disputes: 0 });
    }
    for (const b of recentBookings) {
      const key = fmtDay(b.createdAt);
      const entry = dayBuckets.get(key);
      if (entry) entry.bookings += 1;
    }
    for (const d of recentDisputes) {
      const key = fmtDay(d.createdAt);
      const entry = dayBuckets.get(key);
      if (entry) entry.disputes += 1;
    }

    return {
      counts: {
        pendingKycCount: (pendingTechRes[0]?.count ?? 0) + (pendingOrgRes[0]?.count ?? 0),
        unassignedExceptionsCount: unassignedCountRes[0]?.count ?? unassignedBkgRows.length,
        overdueJobsCount: overdueCountRes[0]?.count ?? overdueBkgRows.length,
        noShowExceptionsCount: noShowRows[0]?.count ?? 0,
        openDisputesCount: openDisputeCountRes[0]?.count ?? openDisputeRows.length,
        openSupportTicketsCount: openTicketRows[0]?.count ?? 0,
        failedJobsCount:
          (failedDeliveryCountRes[0]?.count ?? failedDeliveries.length) +
          (staleOutboxCountRes[0]?.count ?? staleOutbox.length),
        openFraudFlagsCount: openFraudRows[0]?.count ?? 0,
      },
      priorityItems: priorityItems.slice(0, 8),
      dailyActivity: Array.from(dayBuckets.entries()).map(([day, val]) => ({
        day,
        bookings: val.bookings,
        disputes: val.disputes,
      })),
    };
  }

  async listOpsQueues(tx: AdminDbTx): Promise<OpsExceptionItemDto[]> {
    const now = new Date();
    const stalePendingCutoff = new Date(now.getTime() - 2 * 60_000);

    const [unassignedRows, overdueRows, noShowRows, failedDeliveries, staleOutbox] =
      await Promise.all([
        tx
          .select()
          .from(bookings)
          .where(eq(bookings.status, 'PENDING_ACCEPTANCE'))
          .orderBy(bookings.createdAt)
          .limit(50),
        tx
          .select()
          .from(bookings)
          .where(
            and(
              inArray(bookings.status, ['IN_PROGRESS', 'COMPLETION_PENDING']),
              lt(bookings.scheduledEndAt, now),
            ),
          )
          .orderBy(bookings.scheduledEndAt)
          .limit(50),
        tx
          .select({
            id: noShowRecords.id,
            bookingId: noShowRecords.bookingId,
            noShowParty: noShowRecords.noShowParty,
            reasonCode: noShowRecords.reasonCode,
            notes: noShowRecords.notes,
            createdAt: noShowRecords.createdAt,
            bookingCode: bookings.code,
          })
          .from(noShowRecords)
          .innerJoin(bookings, eq(noShowRecords.bookingId, bookings.id))
          .orderBy(desc(noShowRecords.createdAt))
          .limit(50),
        tx
          .select()
          .from(notificationDeliveries)
          .where(eq(notificationDeliveries.status, 'FAILED'))
          .orderBy(desc(notificationDeliveries.createdAt))
          .limit(50),
        tx
          .select()
          .from(outboxEvents)
          .where(
            and(
              ne(outboxEvents.status, 'PUBLISHED'),
              lt(outboxEvents.createdAt, stalePendingCutoff),
            ),
          )
          .orderBy(desc(outboxEvents.createdAt))
          .limit(50),
      ]);

    const items: OpsExceptionItemDto[] = [];

    for (const b of unassignedRows) {
      items.push({
        id: `unassigned-${b.id}`,
        code: b.code,
        bucket: 'unassigned',
        title: `${b.code} awaiting acceptance (${b.scheduledDateIst} ${b.scheduledStartLocal}–${b.scheduledEndLocal} IST)`,
        detail: `${b.citySnapshot} PIN ${b.pincodeSnapshot} · ${b.serviceId}`,
        status: b.status,
        entityId: b.id,
        retryable: false,
        payload: {
          bookingId: b.id,
          bookingCode: b.code,
          pincode: b.pincodeSnapshot,
          scheduledDateIst: b.scheduledDateIst,
        },
        createdAt: b.createdAt.toISOString(),
      });
    }

    for (const b of overdueRows) {
      items.push({
        id: `overdue-${b.id}`,
        code: b.code,
        bucket: 'overdue',
        title: `${b.code} overdue past slot end (${b.scheduledEndLocal} IST)`,
        detail: `Current status ${b.status} in ${b.citySnapshot}`,
        status: b.status,
        entityId: b.id,
        retryable: false,
        payload: {
          bookingId: b.id,
          bookingCode: b.code,
          status: b.status,
          scheduledEndAt: b.scheduledEndAt.toISOString(),
        },
        createdAt: b.scheduledEndAt.toISOString(),
      });
    }

    for (const n of noShowRows) {
      items.push({
        id: `noshow-${n.id}`,
        code: n.bookingCode,
        bucket: 'noshow',
        title: `${n.noShowParty} no-show recorded on ${n.bookingCode}`,
        detail: `${n.reasonCode}${n.notes ? ` · ${n.notes}` : ''}`,
        status: 'NO_SHOW',
        entityId: n.bookingId,
        retryable: false,
        payload: {
          bookingId: n.bookingId,
          bookingCode: n.bookingCode,
          noShowParty: n.noShowParty,
          reasonCode: n.reasonCode,
        },
        createdAt: n.createdAt.toISOString(),
      });
    }

    for (const f of staleOutbox) {
      items.push({
        id: `outbox-${f.eventId}`,
        code: `DLQ-${f.eventId.slice(0, 6).toUpperCase()}`,
        bucket: 'dlq',
        title: `Outbox event ${f.eventName} (${f.status})`,
        detail: `Aggregate ${f.aggregateType}/${f.aggregateId}`,
        status: f.status,
        entityId: f.eventId,
        retryable: true,
        payload: f.payload,
        createdAt: f.createdAt.toISOString(),
      });
    }

    for (const d of failedDeliveries) {
      items.push({
        id: `delivery-${d.id}`,
        code: `DLV-${d.id.slice(0, 6).toUpperCase()}`,
        bucket: 'dlq',
        title: `Notification delivery (${d.channel}) failed`,
        detail: d.lastError ?? 'Delivery failure',
        status: d.status,
        entityId: d.eventId,
        retryable: true,
        payload: {
          deliveryId: d.id,
          eventId: d.eventId,
          channel: d.channel,
          attemptCount: d.attemptCount,
        },
        createdAt: d.createdAt.toISOString(),
      });
    }

    return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async retryFailedOutboxEventTx(
    tx: AdminDbTx,
    params: {
      eventId: string;
      actorUserId: string;
      actorRole: string;
      reason: string;
      requestId: string;
    },
  ): Promise<void> {
    const [evt] = await tx
      .select()
      .from(outboxEvents)
      .where(eq(outboxEvents.eventId, params.eventId))
      .limit(1);

    if (!evt) {
      throw new NotFoundError('Failed outbox event was not found');
    }

    const now = new Date();
    // Clear consumer guard and failed email delivery rows so manual retry re-dispatches cleanly
    await tx.delete(processedEvents).where(eq(processedEvents.eventId, params.eventId));
    await tx
      .delete(notificationDeliveries)
      .where(
        and(
          eq(notificationDeliveries.eventId, params.eventId),
          eq(notificationDeliveries.status, 'FAILED'),
        ),
      );
    await tx
      .update(outboxEvents)
      .set({
        status: 'PENDING',
        availableAt: now,
        publishedAt: null,
      })
      .where(eq(outboxEvents.eventId, params.eventId));

    await tx.insert(auditLogs).values({
      actorUserId: params.actorUserId,
      actorRole: params.actorRole,
      action: 'OUTBOX_JOB_RETRIED',
      entityType: 'OutboxEvent',
      entityId: params.eventId,
      requestId: params.requestId,
      reason: params.reason,
      oldValue: { status: evt.status },
      newValue: { status: 'PENDING', manualRetryAt: now.toISOString() },
    });
  }

  async listCurrentPolicies(tx: AdminDbTx): Promise<SystemPolicyDto[]> {
    const rows = await tx
      .select()
      .from(systemPolicies)
      .where(eq(systemPolicies.isCurrent, true))
      .orderBy(systemPolicies.policyKey);

    return rows.map((r) => ({
      id: r.id,
      policyKey: r.policyKey,
      version: r.version,
      title: r.title,
      rules: r.rules,
      isCurrent: r.isCurrent,
      effectiveFrom: r.effectiveFrom.toISOString(),
      createdAt: r.createdAt.toISOString(),
    }));
  }

  async updatePolicyVersionTx(
    tx: AdminDbTx,
    params: {
      policyKey: string;
      actorUserId: string;
      actorRole: string;
      input: UpdateSystemPolicyInput;
      requestId: string;
    },
  ): Promise<SystemPolicyDto> {
    const [current] = await tx
      .select()
      .from(systemPolicies)
      .where(
        and(eq(systemPolicies.policyKey, params.policyKey), eq(systemPolicies.isCurrent, true)),
      )
      .limit(1);

    if (!current) {
      throw new NotFoundError(`System policy "${params.policyKey}" not found`);
    }

    const now = new Date();
    await tx
      .update(systemPolicies)
      .set({ isCurrent: false })
      .where(eq(systemPolicies.id, current.id));

    const nextVersion = current.version + 1;
    const nextTitle = params.input.title ?? current.title;
    const mergedRules = { ...current.rules, ...params.input.rules };

    const [inserted] = await tx
      .insert(systemPolicies)
      .values({
        policyKey: params.policyKey,
        version: nextVersion,
        title: nextTitle,
        rules: mergedRules,
        isCurrent: true,
        effectiveFrom: now,
        createdAt: now,
      })
      .returning();

    if (!inserted) throw new Error('Failed to create next policy version');

    await tx.insert(auditLogs).values({
      actorUserId: params.actorUserId,
      actorRole: params.actorRole,
      action: 'SYSTEM_POLICY_UPDATED',
      entityType: 'SystemPolicy',
      entityId: `${params.policyKey}@v${nextVersion}`,
      requestId: params.requestId,
      reason: params.input.reason,
      oldValue: { version: current.version, rules: current.rules },
      newValue: { version: nextVersion, rules: mergedRules },
    });

    return {
      id: inserted.id,
      policyKey: inserted.policyKey,
      version: inserted.version,
      title: inserted.title,
      rules: inserted.rules,
      isCurrent: inserted.isCurrent,
      effectiveFrom: inserted.effectiveFrom.toISOString(),
      createdAt: inserted.createdAt.toISOString(),
    };
  }

  async listAuditLogs(
    tx: AdminDbTx,
    params: {
      cursor?: string;
      limit: number;
      entityType?: string;
      q?: string;
      includeUnmaskedPii: boolean;
    },
  ): Promise<{ entries: AuditLogEntryDto[]; nextCursor: string | null }> {
    const conditions = [];
    if (params.entityType) {
      conditions.push(eq(auditLogs.entityType, params.entityType));
    }
    if (params.cursor) {
      const parsed = decodeCursor(params.cursor);
      if (parsed) {
        conditions.push(
          or(
            lt(auditLogs.createdAt, parsed.createdAt),
            and(eq(auditLogs.createdAt, parsed.createdAt), lt(auditLogs.id, parsed.id)),
          ),
        );
      }
    }
    if (params.q && params.q.trim()) {
      const term = `%${params.q.trim().toLowerCase()}%`;
      conditions.push(
        or(
          sql`lower(${auditLogs.action}) LIKE ${term}`,
          sql`lower(${auditLogs.entityType}) LIKE ${term}`,
          sql`lower(${auditLogs.entityId}) LIKE ${term}`,
          sql`lower(coalesce(${auditLogs.reason}, '')) LIKE ${term}`,
        ),
      );
    }

    const fetchLimit = Math.min(Math.max(params.limit, 1), 100);
    const rows = await tx
      .select()
      .from(auditLogs)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(auditLogs.createdAt), desc(auditLogs.id))
      .limit(fetchLimit + 1);

    const hasMore = rows.length > fetchLimit;
    const sliced = hasMore ? rows.slice(0, fetchLimit) : rows;

    const actorIds = sliced.map((r) => r.actorUserId).filter((id): id is string => Boolean(id));
    const userNames = params.includeUnmaskedPii
      ? await this.getUserDisplayMap(tx, actorIds)
      : new Map<string, string>();

    const entries: AuditLogEntryDto[] = sliced.map((r) => ({
      id: r.id,
      actorUserId: params.includeUnmaskedPii ? r.actorUserId : null,
      actorDisplay:
        params.includeUnmaskedPii && r.actorUserId
          ? (userNames.get(r.actorUserId) ?? r.actorUserId)
          : `${r.actorRole ?? 'SYSTEM'} (masked)`,
      actorRole: r.actorRole,
      action: r.action,
      entityType: r.entityType,
      entityId: r.entityId,
      requestId: r.requestId,
      reason: r.reason,
      oldValue: maskSensitiveAuditValue(r.oldValue, params.includeUnmaskedPii),
      newValue: maskSensitiveAuditValue(r.newValue, params.includeUnmaskedPii),
      createdAt: r.createdAt.toISOString(),
    }));

    const tail = sliced[sliced.length - 1];
    return {
      entries,
      nextCursor: hasMore && tail ? encodeCursor(tail.createdAt, tail.id) : null,
    };
  }

  async evaluateAndListFraudFlagsTx(tx: AdminDbTx): Promise<FraudFlagDto[]> {
    const now = new Date();
    const min15Ago = new Date(now.getTime() - 15 * 60_000);
    const hour1Ago = new Date(now.getTime() - 3600_000);
    const day30Ago = new Date(now.getTime() - 30 * 86_400_000);

    const thresholds = await this.getOperationalThresholds(tx);

    const [failedLogins, tokenReuses, failedBookings, burstRequests, flaggedReviews] =
      await Promise.all([
        tx
          .select({
            userId: loginEvents.userId,
            count: sql<number>`count(*)::int`,
          })
          .from(loginEvents)
          .where(
            and(
              gt(loginEvents.createdAt, min15Ago),
              inArray(loginEvents.outcome, ['INVALID_CREDENTIALS', 'ACCOUNT_LOCKED']),
            ),
          )
          .groupBy(loginEvents.userId),
        tx
          .select({ userId: loginEvents.userId })
          .from(loginEvents)
          .where(
            and(
              gt(loginEvents.createdAt, hour1Ago),
              eq(loginEvents.outcome, 'TOKEN_REUSE_DETECTED'),
            ),
          ),
        tx
          .select({
            userId: bookings.customerId,
            count: sql<number>`count(*)::int`,
          })
          .from(bookings)
          .where(
            and(
              gt(bookings.updatedAt, day30Ago),
              inArray(bookings.status, ['NO_SHOW', 'CANCELLED']),
            ),
          )
          .groupBy(bookings.customerId),
        tx
          .select({
            userId: repairRequests.customerId,
            count: sql<number>`count(*)::int`,
          })
          .from(repairRequests)
          .where(gt(repairRequests.createdAt, hour1Ago))
          .groupBy(repairRequests.customerId),
        tx
          .select({
            userId: reviews.customerId,
            count: sql<number>`count(*)::int`,
          })
          .from(reviews)
          .where(and(gt(reviews.createdAt, hour1Ago), eq(reviews.moderationStatus, 'FLAGGED')))
          .groupBy(reviews.customerId),
      ]);

    const signals = evaluateDeterministicFraudSignals({
      thresholds,
      authFailureCounts: failedLogins
        .filter((r): r is { userId: string; count: number } => Boolean(r.userId))
        .map((r) => ({ userId: r.userId, count: r.count })),
      tokenReuseUserIds: tokenReuses.map((r) => r.userId).filter((id): id is string => Boolean(id)),
      repeatedBookingFailureCounts: failedBookings,
      spamRequestCounts: burstRequests,
      suspiciousReviewBursts: flaggedReviews,
    });

    for (const sig of signals) {
      await tx
        .insert(fraudFlags)
        .values({
          ruleKey: sig.ruleKey,
          severity: sig.severity,
          subjectUserId: sig.subjectUserId,
          evidenceSummary: sig.evidenceSummary,
          metrics: sig.metrics,
          status: 'OPEN',
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: [fraudFlags.ruleKey, fraudFlags.subjectUserId],
          targetWhere: sql`${fraudFlags.status} = 'OPEN'`,
          set: {
            severity: sig.severity,
            evidenceSummary: sig.evidenceSummary,
            metrics: sig.metrics,
            updatedAt: now,
          },
        });
    }

    const rows = await tx.select().from(fraudFlags).orderBy(desc(fraudFlags.updatedAt));
    const names = await this.getUserDisplayMap(
      tx,
      rows.map((r) => r.subjectUserId),
    );

    return rows.map((r) => ({
      id: r.id,
      ruleKey: r.ruleKey as FraudRuleKey,
      severity: r.severity as 'LOW' | 'MEDIUM' | 'HIGH',
      subjectUserId: r.subjectUserId,
      subjectUserDisplay: names.get(r.subjectUserId) ?? r.subjectUserId,
      evidenceSummary: r.evidenceSummary,
      metrics: r.metrics,
      status: r.status as FraudFlagStatus,
      decisionNote: r.decisionNote,
      reviewedAt: r.reviewedAt ? r.reviewedAt.toISOString() : null,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    }));
  }

  async decideFraudFlagTx(
    tx: AdminDbTx,
    params: {
      flagId: string;
      reviewerUserId: string;
      reviewerRole: string;
      input: DecideFraudFlagInput;
      requestId: string;
    },
  ): Promise<FraudFlagDto> {
    const [current] = await tx
      .select()
      .from(fraudFlags)
      .where(eq(fraudFlags.id, params.flagId))
      .limit(1);
    if (!current) throw new NotFoundError('Fraud flag not found');

    const now = new Date();
    const [updated] = await tx
      .update(fraudFlags)
      .set({
        status: params.input.status,
        reviewedByUserId: params.reviewerUserId,
        decisionNote: params.input.reason,
        reviewedAt: now,
        updatedAt: now,
      })
      .where(eq(fraudFlags.id, params.flagId))
      .returning();

    if (!updated) throw new NotFoundError('Fraud flag not found');

    if (params.input.status === 'ACCOUNT_RESTRICTED') {
      const [superAdminRole] = await tx
        .select({ id: userRoleAssignments.id })
        .from(userRoleAssignments)
        .innerJoin(roles, eq(userRoleAssignments.roleId, roles.id))
        .where(
          and(
            eq(userRoleAssignments.userId, current.subjectUserId),
            eq(roles.key, 'SUPER_ADMIN'),
            isNull(userRoleAssignments.revokedAt),
          ),
        )
        .limit(1);

      if (superAdminRole) {
        throw new ForbiddenError(
          'FORBIDDEN_PERMISSION',
          'SUPER_ADMIN accounts cannot be suspended via automated fraud-flag actions',
        );
      }

      await tx
        .update(users)
        .set({ accountStatus: 'SUSPENDED', updatedAt: now })
        .where(eq(users.id, current.subjectUserId));

      await tx
        .update(userSessions)
        .set({ revokedAt: now, revokedReason: 'FRAUD_FLAG_RESTRICTED' })
        .where(and(eq(userSessions.userId, current.subjectUserId), isNull(userSessions.revokedAt)));
    }

    await tx.insert(auditLogs).values({
      actorUserId: params.reviewerUserId,
      actorRole: params.reviewerRole,
      action: 'FRAUD_FLAG_DECIDED',
      entityType: 'FraudFlag',
      entityId: params.flagId,
      requestId: params.requestId,
      reason: params.input.reason,
      oldValue: { status: current.status, ruleKey: current.ruleKey },
      newValue: {
        status: params.input.status,
        subjectUserId: current.subjectUserId,
        suspendedUser: params.input.status === 'ACCOUNT_RESTRICTED',
      },
    });

    const names = await this.getUserDisplayMap(tx, [updated.subjectUserId]);
    return {
      id: updated.id,
      ruleKey: updated.ruleKey as FraudRuleKey,
      severity: updated.severity as 'LOW' | 'MEDIUM' | 'HIGH',
      subjectUserId: updated.subjectUserId,
      subjectUserDisplay: names.get(updated.subjectUserId) ?? updated.subjectUserId,
      evidenceSummary: updated.evidenceSummary,
      metrics: updated.metrics,
      status: updated.status as FraudFlagStatus,
      decisionNote: updated.decisionNote,
      reviewedAt: updated.reviewedAt ? updated.reviewedAt.toISOString() : null,
      createdAt: updated.createdAt.toISOString(),
      updatedAt: updated.updatedAt.toISOString(),
    };
  }
}
