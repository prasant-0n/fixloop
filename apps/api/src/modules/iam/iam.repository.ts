import crypto from 'node:crypto';
import { and, desc, eq, gt, isNull, sql } from 'drizzle-orm';
import type { AccountStatus, AdminUserRowDto, AuthUserDto, RoleKey } from '@fixloop/contracts';
import type { Database } from '../../shared/db/client.js';
import {
  auditLogs,
  authTokens,
  consentRecords,
  loginEvents,
  organizationMembers,
  organizations,
  outboxEvents,
  permissions,
  rolePermissions,
  roles,
  technicianProfiles,
  userProfiles,
  userRoleAssignments,
  userSessions,
  users,
} from '../../shared/db/schema/index.js';
import type { OutboxEventInput } from './iam.events.js';

export type DbTx = Parameters<Parameters<Database['transaction']>[0]>[0];

export class IamRepository {
  constructor(private readonly db: Database) {}

  async runInTx<T>(fn: (tx: DbTx) => Promise<T>): Promise<T> {
    return this.db.transaction(fn);
  }

  async findUserByEmail(email: string) {
    const [row] = await this.db
      .select()
      .from(users)
      .where(eq(users.email, email.toLowerCase().trim()))
      .limit(1);
    return row ?? null;
  }

  async findUserById(userId: string) {
    const [row] = await this.db.select().from(users).where(eq(users.id, userId)).limit(1);
    return row ?? null;
  }

  async getAuthUserDtoById(userId: string): Promise<AuthUserDto | null> {
    return this.loadAuthUserDto(this.db, userId);
  }

  async recordLoginEvent(params: {
    userId: string | null;
    emailAttemptedHash: string;
    outcome: string;
    ipAddressHash: string | null;
    userAgent: string | null;
    requestId: string;
  }): Promise<void> {
    await this.insertLoginEvent(this.db, params);
  }

  async loadAuthUserDto(executor: Database | DbTx, userId: string): Promise<AuthUserDto | null> {
    const [userRow] = await executor
      .select({
        id: users.id,
        email: users.email,
        phone: users.phone,
        accountStatus: users.accountStatus,
        emailVerifiedAt: users.emailVerifiedAt,
        phoneVerifiedAt: users.phoneVerifiedAt,
        fullName: userProfiles.fullName,
      })
      .from(users)
      .innerJoin(userProfiles, eq(users.id, userProfiles.userId))
      .where(eq(users.id, userId))
      .limit(1);

    if (!userRow) return null;

    const roleRows = await executor
      .select({
        roleKey: roles.key,
        permissionKey: permissions.key,
      })
      .from(userRoleAssignments)
      .innerJoin(roles, eq(userRoleAssignments.roleId, roles.id))
      .leftJoin(rolePermissions, eq(roles.id, rolePermissions.roleId))
      .leftJoin(permissions, eq(rolePermissions.permissionId, permissions.id))
      .where(and(eq(userRoleAssignments.userId, userId), isNull(userRoleAssignments.revokedAt)));

    const roleSet = new Set<RoleKey>();
    const permSet = new Set<string>();
    for (const r of roleRows) {
      roleSet.add(r.roleKey as RoleKey);
      if (r.permissionKey) {
        permSet.add(r.permissionKey);
      }
    }

    return {
      id: userRow.id,
      email: userRow.email,
      fullName: userRow.fullName,
      phone: userRow.phone,
      accountStatus: userRow.accountStatus as AccountStatus,
      emailVerified: userRow.emailVerifiedAt !== null,
      phoneVerified: userRow.phoneVerifiedAt !== null,
      roles: Array.from(roleSet),
      permissions: Array.from(permSet),
    };
  }

  async findRoleByKey(executor: Database | DbTx, key: string) {
    const [row] = await executor.select().from(roles).where(eq(roles.key, key)).limit(1);
    return row ?? null;
  }

  async insertUserWithProfileAndConsent(
    tx: DbTx,
    params: {
      email: string;
      phone?: string;
      passwordHash: string;
      fullName: string;
      roleId: string;
      ipAddressHash: string | null;
    },
  ): Promise<string> {
    const [insertedUser] = await tx
      .insert(users)
      .values({
        email: params.email,
        phone: params.phone ?? null,
        passwordHash: params.passwordHash,
        accountStatus: 'PENDING_EMAIL_VERIFICATION',
      })
      .returning({ id: users.id });

    const userId = insertedUser!.id;

    await tx.insert(userProfiles).values({
      userId,
      fullName: params.fullName,
      preferredLanguage: 'en-IN',
    });

    await tx.insert(userRoleAssignments).values({
      userId,
      roleId: params.roleId,
      assignedBy: null,
    });

    await tx.insert(consentRecords).values([
      {
        userId,
        consentType: 'PRIVACY_NOTICE',
        policyVersion: 'v1.0',
        accepted: true,
        ipAddressHash: params.ipAddressHash,
      },
      {
        userId,
        consentType: 'TERMS_OF_SERVICE',
        policyVersion: 'v1.0',
        accepted: true,
        ipAddressHash: params.ipAddressHash,
      },
    ]);

    return userId;
  }

  async createAuthToken(
    tx: DbTx,
    params: {
      userId: string;
      channel: 'EMAIL' | 'SMS';
      tokenType: 'EMAIL_VERIFICATION' | 'PHONE_OTP' | 'PASSWORD_RESET';
      tokenHash: string;
      targetValue: string;
      expiresAt: Date;
    },
  ): Promise<void> {
    // Invalidate prior unconsumed tokens of the same type for this user
    await tx
      .update(authTokens)
      .set({ consumedAt: new Date() })
      .where(
        and(
          eq(authTokens.userId, params.userId),
          eq(authTokens.tokenType, params.tokenType),
          isNull(authTokens.consumedAt),
        ),
      );

    await tx.insert(authTokens).values({
      userId: params.userId,
      channel: params.channel,
      tokenType: params.tokenType,
      tokenHash: params.tokenHash,
      targetValue: params.targetValue,
      expiresAt: params.expiresAt,
    });
  }

  async lockAuthTokenByHash(
    tx: DbTx,
    tokenHash: string,
    tokenType: 'EMAIL_VERIFICATION' | 'PHONE_OTP' | 'PASSWORD_RESET',
  ) {
    const [row] = await tx
      .select()
      .from(authTokens)
      .where(and(eq(authTokens.tokenHash, tokenHash), eq(authTokens.tokenType, tokenType)))
      .for('update')
      .limit(1);
    return row ?? null;
  }

  async consumeAuthToken(tx: DbTx, tokenId: string): Promise<void> {
    await tx.update(authTokens).set({ consumedAt: new Date() }).where(eq(authTokens.id, tokenId));
  }

  async activateUserEmail(tx: DbTx, userId: string): Promise<void> {
    const [u] = await tx
      .select({ accountStatus: users.accountStatus })
      .from(users)
      .where(eq(users.id, userId))
      .for('update')
      .limit(1);

    if (!u) return;

    await tx
      .update(users)
      .set({
        emailVerifiedAt: new Date(),
        ...(u.accountStatus === 'PENDING_EMAIL_VERIFICATION' ? { accountStatus: 'ACTIVE' } : {}),
        updatedAt: new Date(),
      })
      .where(eq(users.id, userId));
  }

  async markPhoneVerified(tx: DbTx, userId: string, phone: string): Promise<void> {
    await tx
      .update(users)
      .set({
        phone,
        phoneVerifiedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(users.id, userId));
  }

  async recordFailedLoginAttempt(userId: string, maxAttempts: number, lockMinutes: number) {
    await this.db.transaction(async (tx) => {
      const [u] = await tx
        .select({ failedLoginAttempts: users.failedLoginAttempts })
        .from(users)
        .where(eq(users.id, userId))
        .for('update')
        .limit(1);

      if (!u) return;
      const nextCount = u.failedLoginAttempts + 1;
      const lockedUntil =
        nextCount >= maxAttempts ? new Date(Date.now() + lockMinutes * 60_000) : null;

      await tx
        .update(users)
        .set({
          failedLoginAttempts: nextCount,
          ...(lockedUntil ? { lockedUntil } : {}),
          updatedAt: new Date(),
        })
        .where(eq(users.id, userId));
    });
  }

  async resetFailedLoginCounter(tx: DbTx, userId: string): Promise<void> {
    await tx
      .update(users)
      .set({ failedLoginAttempts: 0, lockedUntil: null, updatedAt: new Date() })
      .where(eq(users.id, userId));
  }

  async insertLoginEvent(
    executor: Database | DbTx,
    params: {
      userId: string | null;
      emailAttemptedHash: string;
      outcome: string;
      ipAddressHash: string | null;
      userAgent: string | null;
      requestId: string;
    },
  ): Promise<void> {
    await executor.insert(loginEvents).values(params);
  }

  async createSession(
    tx: DbTx,
    params: {
      id?: string;
      userId: string;
      tokenFamilyId: string;
      refreshTokenHash: string;
      userAgent: string | null;
      ipAddressHash: string | null;
      expiresAt: Date;
    },
  ): Promise<string> {
    const id = params.id ?? crypto.randomUUID();
    await tx.insert(userSessions).values({
      id,
      userId: params.userId,
      tokenFamilyId: params.tokenFamilyId,
      refreshTokenHash: params.refreshTokenHash,
      userAgent: params.userAgent,
      ipAddressHash: params.ipAddressHash,
      expiresAt: params.expiresAt,
    });
    return id;
  }

  async lockSessionByRefreshHash(tx: DbTx, refreshTokenHash: string) {
    const [session] = await tx
      .select()
      .from(userSessions)
      .where(eq(userSessions.refreshTokenHash, refreshTokenHash))
      .for('update')
      .limit(1);
    return session ?? null;
  }

  async markSessionRotated(tx: DbTx, sessionId: string): Promise<void> {
    const now = new Date();
    await tx
      .update(userSessions)
      .set({ rotatedAt: now, revokedAt: now, revokedReason: 'ROTATED' })
      .where(eq(userSessions.id, sessionId));
  }

  async revokeTokenFamily(tx: DbTx, tokenFamilyId: string, reason: string): Promise<void> {
    await tx
      .update(userSessions)
      .set({ revokedAt: new Date(), revokedReason: reason })
      .where(and(eq(userSessions.tokenFamilyId, tokenFamilyId), isNull(userSessions.revokedAt)));
  }

  async revokeSessionByRefreshHash(
    refreshTokenHash: string,
    reason: string,
  ): Promise<string | null> {
    const [row] = await this.db
      .update(userSessions)
      .set({ revokedAt: new Date(), revokedReason: reason })
      .where(
        and(eq(userSessions.refreshTokenHash, refreshTokenHash), isNull(userSessions.revokedAt)),
      )
      .returning({ userId: userSessions.userId });
    return row?.userId ?? null;
  }

  async revokeAllUserSessions(tx: DbTx, userId: string, reason: string): Promise<void> {
    await tx
      .update(userSessions)
      .set({ revokedAt: new Date(), revokedReason: reason })
      .where(and(eq(userSessions.userId, userId), isNull(userSessions.revokedAt)));
  }

  async listActiveSessions(userId: string) {
    return this.db
      .select({
        id: userSessions.id,
        userAgent: userSessions.userAgent,
        createdAt: userSessions.createdAt,
        expiresAt: userSessions.expiresAt,
      })
      .from(userSessions)
      .where(
        and(
          eq(userSessions.userId, userId),
          isNull(userSessions.revokedAt),
          gt(userSessions.expiresAt, new Date()),
        ),
      )
      .orderBy(desc(userSessions.createdAt));
  }

  async revokeOwnedSession(tx: DbTx, sessionId: string, userId: string): Promise<boolean> {
    const [revoked] = await tx
      .update(userSessions)
      .set({ revokedAt: new Date(), revokedReason: 'USER_REVOKED' })
      .where(
        and(
          eq(userSessions.id, sessionId),
          eq(userSessions.userId, userId),
          isNull(userSessions.revokedAt),
        ),
      )
      .returning({ id: userSessions.id });
    return Boolean(revoked);
  }

  async updatePasswordHash(tx: DbTx, userId: string, passwordHash: string): Promise<void> {
    await tx
      .update(users)
      .set({ passwordHash, failedLoginAttempts: 0, lockedUntil: null, updatedAt: new Date() })
      .where(eq(users.id, userId));
  }

  async assignUserRole(
    tx: DbTx,
    params: { userId: string; roleId: string; assignedBy: string },
  ): Promise<void> {
    await tx
      .insert(userRoleAssignments)
      .values({
        userId: params.userId,
        roleId: params.roleId,
        assignedBy: params.assignedBy,
      })
      .onConflictDoNothing({
        target: [userRoleAssignments.userId, userRoleAssignments.roleId],
        where: sql`${userRoleAssignments.revokedAt} IS NULL`,
      });
  }

  async updateUserAccountStatus(tx: DbTx, userId: string, accountStatus: string): Promise<void> {
    await tx
      .update(users)
      .set({ accountStatus, updatedAt: new Date() })
      .where(eq(users.id, userId));
  }

  async insertAuditLog(
    tx: DbTx,
    params: {
      actorUserId: string | null;
      actorRole: string | null;
      action: string;
      entityType: string;
      entityId: string;
      requestId: string;
      reason?: string;
      oldValue?: Record<string, unknown> | null;
      newValue?: Record<string, unknown> | null;
    },
  ): Promise<void> {
    await tx.insert(auditLogs).values({
      actorUserId: params.actorUserId,
      actorRole: params.actorRole,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId,
      requestId: params.requestId,
      reason: params.reason ?? null,
      oldValue: params.oldValue ?? null,
      newValue: params.newValue ?? null,
    });
  }

  async insertOutboxEvent(tx: DbTx, event: OutboxEventInput): Promise<void> {
    await tx.insert(outboxEvents).values({
      eventId: event.eventId,
      eventName: event.eventName,
      eventVersion: event.eventVersion,
      aggregateType: event.aggregateType,
      aggregateId: event.aggregateId,
      actorId: event.actorId,
      correlationId: event.correlationId,
      causationId: event.causationId,
      payload: event.payload,
      status: 'PENDING',
    });
  }

  async listAdminUsers(): Promise<AdminUserRowDto[]> {
    const userRows = await this.db
      .select({
        id: users.id,
        email: users.email,
        phone: users.phone,
        accountStatus: users.accountStatus,
        emailVerifiedAt: users.emailVerifiedAt,
        phoneVerifiedAt: users.phoneVerifiedAt,
        createdAt: users.createdAt,
        fullName: userProfiles.fullName,
      })
      .from(users)
      .innerJoin(userProfiles, eq(users.id, userProfiles.userId))
      .orderBy(desc(users.createdAt))
      .limit(200);

    if (userRows.length === 0) return [];

    const roleRows = await this.db
      .select({
        userId: userRoleAssignments.userId,
        roleKey: roles.key,
        permissionKey: permissions.key,
      })
      .from(userRoleAssignments)
      .innerJoin(roles, eq(userRoleAssignments.roleId, roles.id))
      .leftJoin(rolePermissions, eq(roles.id, rolePermissions.roleId))
      .leftJoin(permissions, eq(rolePermissions.permissionId, permissions.id))
      .where(isNull(userRoleAssignments.revokedAt));

    const orgRows = await this.db
      .select({
        userId: organizationMembers.userId,
        orgCode: organizations.code,
      })
      .from(organizationMembers)
      .innerJoin(organizations, eq(organizationMembers.organizationId, organizations.id))
      .where(eq(organizationMembers.status, 'ACTIVE'));

    const techRows = await this.db
      .select({
        userId: technicianProfiles.userId,
        code: technicianProfiles.code,
      })
      .from(technicianProfiles);

    const roleMap = new Map<string, Set<RoleKey>>();
    const permMap = new Map<string, Set<string>>();
    for (const r of roleRows) {
      if (!roleMap.has(r.userId)) roleMap.set(r.userId, new Set());
      roleMap.get(r.userId)!.add(r.roleKey as RoleKey);
      if (r.permissionKey) {
        if (!permMap.has(r.userId)) permMap.set(r.userId, new Set());
        permMap.get(r.userId)!.add(r.permissionKey);
      }
    }

    const orgMap = new Map<string, string>();
    for (const o of orgRows) {
      if (!orgMap.has(o.userId)) orgMap.set(o.userId, o.orgCode);
    }

    const techMap = new Map<string, string>();
    for (const t of techRows) {
      techMap.set(t.userId, t.code);
    }

    return userRows.map((u) => ({
      id: u.id,
      email: u.email,
      phone: u.phone,
      fullName: u.fullName,
      accountStatus: u.accountStatus as AccountStatus,
      emailVerified: Boolean(u.emailVerifiedAt),
      phoneVerified: Boolean(u.phoneVerifiedAt),
      roles: Array.from(roleMap.get(u.id) ?? []),
      permissions: Array.from(permMap.get(u.id) ?? []),
      primaryOrganizationCode: orgMap.get(u.id) ?? null,
      technicianCode: techMap.get(u.id) ?? null,
      createdAt: u.createdAt.toISOString(),
    }));
  }
}
