import type { Redis } from 'ioredis';
import type { ApiEnv } from '@fixloop/config';
import type { Logger } from '@fixloop/logger';
import type {
  AdminUserRowDto,
  AuthSessionDto,
  AuthUserDto,
  RegisterRequest,
  RoleKey,
} from '@fixloop/contracts';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from '@fixloop/shared-kernel';
import type { ActorContext } from '../../shared/auth/auth.middleware.js';
import type { EmailPort } from '../../shared/notifications/email.port.js';
import type { SmsPort } from '../../shared/notifications/sms.port.js';
import { IamCrypto } from './iam.crypto.js';
import { buildIamOutboxEvent } from './iam.events.js';
import { canAssignRole, canManageUserStatus } from './iam.policy.js';
import { IamRepository } from './iam.repository.js';
import type { AuthSessionResult, RequestMetadata } from './iam.types.js';

export interface IamServiceDeps {
  repo: IamRepository;
  crypto: IamCrypto;
  emailPort: EmailPort;
  smsPort: SmsPort;
  valkey: Pick<Redis, 'set' | 'status'>;
  env: ApiEnv;
  logger: Logger;
}

export class IamService {
  constructor(private readonly deps: IamServiceDeps) {}

  private async markUserRevokedInValkey(userId: string): Promise<void> {
    if (this.deps.valkey.status === 'ready') {
      await this.deps.valkey.set(
        `iam:v1:revoked:user:${userId}`,
        String(Date.now()),
        'EX',
        this.deps.env.JWT_ACCESS_TTL_SECONDS,
      );
    }
  }

  private getRefreshExpiryDate(): Date {
    return new Date(Date.now() + this.deps.env.REFRESH_TOKEN_TTL_DAYS * 86_400_000);
  }

  async register(input: RegisterRequest, meta: RequestMetadata) {
    const passwordHash = await this.deps.crypto.hashPassword(input.password);
    const rawVerifyToken = this.deps.crypto.generateOpaqueToken(32);
    const tokenHash = this.deps.crypto.hashToken(rawVerifyToken);
    const ipHash = meta.ipAddress ? this.deps.crypto.hashIdentifier(meta.ipAddress) : null;

    let createdUserId: string;
    try {
      createdUserId = await this.deps.repo.runInTx(async (tx) => {
        const role = await this.deps.repo.findRoleByKey(tx, input.role);
        if (!role) {
          throw new Error(`System role ${input.role} is not seeded`);
        }

        const userId = await this.deps.repo.insertUserWithProfileAndConsent(tx, {
          email: input.email,
          phone: input.phone,
          passwordHash,
          fullName: input.fullName,
          roleId: role.id,
          ipAddressHash: ipHash,
        });

        await this.deps.repo.createAuthToken(tx, {
          userId,
          channel: 'EMAIL',
          tokenType: 'EMAIL_VERIFICATION',
          tokenHash,
          targetValue: input.email,
          expiresAt: new Date(Date.now() + 24 * 3_600_000),
        });

        await this.deps.repo.insertAuditLog(tx, {
          actorUserId: userId,
          actorRole: input.role,
          action: 'USER_REGISTERED',
          entityType: 'User',
          entityId: userId,
          requestId: meta.requestId,
          newValue: { role: input.role, accountStatus: 'PENDING_EMAIL_VERIFICATION' },
        });

        await this.deps.repo.insertOutboxEvent(
          tx,
          buildIamOutboxEvent({
            eventName: 'UserRegistered',
            aggregateId: userId,
            actorId: userId,
            correlationId: meta.requestId,
            payload: { role: input.role },
          }),
        );

        await this.deps.repo.insertOutboxEvent(
          tx,
          buildIamOutboxEvent({
            eventName: 'EmailVerificationRequested',
            aggregateId: userId,
            actorId: userId,
            correlationId: meta.requestId,
            payload: { channel: 'EMAIL' },
          }),
        );

        return userId;
      });
    } catch (err) {
      if (isUniqueViolation(err)) {
        throw new ConflictError(
          'EMAIL_OR_PHONE_TAKEN',
          'An account with these credentials already exists.',
        );
      }
      throw err;
    }

    const verifyUrl = `${this.deps.env.WEB_ORIGIN}/verify-email?token=${encodeURIComponent(rawVerifyToken)}`;
    try {
      await this.deps.emailPort.send({
        to: input.email,
        subject: 'Verify your FixLoop account',
        text: `Welcome to FixLoop! Verify your email address using this single-use link: ${verifyUrl}`,
      });
    } catch (err) {
      this.deps.logger.warn({ err, userId: createdUserId }, 'Verification email dispatch failed');
    }

    return {
      userId: createdUserId,
      email: input.email,
      accountStatus: 'PENDING_EMAIL_VERIFICATION' as const,
      verificationRequired: true,
    };
  }

  async verifyEmail(rawToken: string, meta: RequestMetadata): Promise<void> {
    const tokenHash = this.deps.crypto.hashToken(rawToken);

    await this.deps.repo.runInTx(async (tx) => {
      const tokenRow = await this.deps.repo.lockAuthTokenByHash(
        tx,
        tokenHash,
        'EMAIL_VERIFICATION',
      );

      if (!tokenRow || tokenRow.consumedAt !== null || tokenRow.expiresAt <= new Date()) {
        throw new ValidationError('Verification token is invalid or expired');
      }

      await this.deps.repo.consumeAuthToken(tx, tokenRow.id);
      await this.deps.repo.activateUserEmail(tx, tokenRow.userId);
      await this.deps.repo.insertAuditLog(tx, {
        actorUserId: tokenRow.userId,
        actorRole: null,
        action: 'EMAIL_VERIFIED',
        entityType: 'User',
        entityId: tokenRow.userId,
        requestId: meta.requestId,
      });
    });
  }

  async login(
    input: { email: string; password: string },
    meta: RequestMetadata,
  ): Promise<AuthSessionResult> {
    const emailHash = this.deps.crypto.hashIdentifier(input.email);
    const ipHash = meta.ipAddress ? this.deps.crypto.hashIdentifier(meta.ipAddress) : null;
    const userAgent = meta.userAgent?.slice(0, 512) ?? null;

    const user = await this.deps.repo.findUserByEmail(input.email);
    if (!user) {
      await this.deps.repo.recordLoginEvent({
        userId: null,
        emailAttemptedHash: emailHash,
        outcome: 'INVALID_CREDENTIALS',
        ipAddressHash: ipHash,
        userAgent,
        requestId: meta.requestId,
      });
      throw new UnauthorizedError('UNAUTHENTICATED', 'Invalid email or password');
    }

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      await this.deps.repo.recordLoginEvent({
        userId: user.id,
        emailAttemptedHash: emailHash,
        outcome: 'ACCOUNT_LOCKED',
        ipAddressHash: ipHash,
        userAgent,
        requestId: meta.requestId,
      });
      throw new UnauthorizedError(
        'UNAUTHENTICATED',
        'Account temporarily locked due to repeated failed attempts',
      );
    }

    const validPassword = await this.deps.crypto.verifyPassword(user.passwordHash, input.password);
    if (!validPassword) {
      await this.deps.repo.recordFailedLoginAttempt(user.id, 5, 15);
      await this.deps.repo.recordLoginEvent({
        userId: user.id,
        emailAttemptedHash: emailHash,
        outcome: 'INVALID_CREDENTIALS',
        ipAddressHash: ipHash,
        userAgent,
        requestId: meta.requestId,
      });
      throw new UnauthorizedError('UNAUTHENTICATED', 'Invalid email or password');
    }

    if (user.accountStatus === 'PENDING_EMAIL_VERIFICATION') {
      throw new ForbiddenError(
        'FORBIDDEN_RESOURCE',
        'Please verify your email address before signing in',
      );
    }

    if (user.accountStatus !== 'ACTIVE') {
      await this.deps.repo.recordLoginEvent({
        userId: user.id,
        emailAttemptedHash: emailHash,
        outcome: 'ACCOUNT_SUSPENDED',
        ipAddressHash: ipHash,
        userAgent,
        requestId: meta.requestId,
      });
      throw new ForbiddenError('FORBIDDEN_RESOURCE', 'Account is not active');
    }

    const rawRefreshToken = this.deps.crypto.generateOpaqueToken(48);
    const refreshTokenHash = this.deps.crypto.hashToken(rawRefreshToken);
    const tokenFamilyId = crypto.randomUUID();

    const { sessionId, userDto } = await this.deps.repo.runInTx(async (tx) => {
      await this.deps.repo.resetFailedLoginCounter(tx, user.id);

      const newSessionId = await this.deps.repo.createSession(tx, {
        userId: user.id,
        tokenFamilyId,
        refreshTokenHash,
        userAgent,
        ipAddressHash: ipHash,
        expiresAt: this.getRefreshExpiryDate(),
      });

      await this.deps.repo.insertLoginEvent(tx, {
        userId: user.id,
        emailAttemptedHash: emailHash,
        outcome: 'SUCCESS',
        ipAddressHash: ipHash,
        userAgent,
        requestId: meta.requestId,
      });

      await this.deps.repo.insertAuditLog(tx, {
        actorUserId: user.id,
        actorRole: null,
        action: 'LOGIN_SUCCESS',
        entityType: 'UserSession',
        entityId: newSessionId,
        requestId: meta.requestId,
      });

      const dto = await this.deps.repo.loadAuthUserDto(tx, user.id);
      if (!dto) {
        throw new Error('User profile missing during login');
      }

      return { sessionId: newSessionId, userDto: dto };
    });

    const accessToken = await this.deps.crypto.signAccessToken({
      userId: user.id,
      sessionId,
      roles: userDto.roles,
    });

    return {
      accessToken,
      refreshToken: rawRefreshToken,
      expiresInSeconds: this.deps.env.JWT_ACCESS_TTL_SECONDS,
      user: userDto,
    };
  }

  async refresh(rawRefreshToken: string, meta: RequestMetadata): Promise<AuthSessionResult> {
    const presentedHash = this.deps.crypto.hashToken(rawRefreshToken);
    const nextRawRefresh = this.deps.crypto.generateOpaqueToken(48);
    const nextRefreshHash = this.deps.crypto.hashToken(nextRawRefresh);
    const ipHash = meta.ipAddress ? this.deps.crypto.hashIdentifier(meta.ipAddress) : null;
    const userAgent = meta.userAgent?.slice(0, 512) ?? null;

    const outcome = await this.deps.repo.runInTx(async (tx) => {
      const session = await this.deps.repo.lockSessionByRefreshHash(tx, presentedHash);
      if (!session) {
        return { kind: 'INVALID' as const };
      }

      if (session.rotatedAt !== null || session.revokedAt !== null) {
        await this.deps.repo.revokeTokenFamily(tx, session.tokenFamilyId, 'TOKEN_REUSE_DETECTED');

        await this.deps.repo.insertLoginEvent(tx, {
          userId: session.userId,
          emailAttemptedHash: 'refresh-reuse',
          outcome: 'TOKEN_REUSE_DETECTED',
          ipAddressHash: ipHash,
          userAgent,
          requestId: meta.requestId,
        });

        await this.deps.repo.insertAuditLog(tx, {
          actorUserId: session.userId,
          actorRole: null,
          action: 'TOKEN_REUSE_REVOKED',
          entityType: 'UserSession',
          entityId: session.tokenFamilyId,
          requestId: meta.requestId,
          reason: 'Refresh token replay detected; revoked entire token family',
        });

        await this.deps.repo.insertOutboxEvent(
          tx,
          buildIamOutboxEvent({
            eventName: 'AccountSecurityAlert',
            aggregateId: session.userId,
            actorId: session.userId,
            correlationId: meta.requestId,
            payload: { alertType: 'TOKEN_REUSE_DETECTED', tokenFamilyId: session.tokenFamilyId },
          }),
        );

        return { kind: 'REUSED' as const, userId: session.userId };
      }

      if (session.expiresAt <= new Date()) {
        await this.deps.repo.revokeTokenFamily(tx, session.tokenFamilyId, 'EXPIRED');
        return { kind: 'EXPIRED' as const };
      }

      const dto = await this.deps.repo.loadAuthUserDto(tx, session.userId);
      if (!dto || dto.accountStatus !== 'ACTIVE') {
        await this.deps.repo.revokeTokenFamily(tx, session.tokenFamilyId, 'ACCOUNT_INACTIVE');
        return { kind: 'INACTIVE' as const };
      }

      await this.deps.repo.markSessionRotated(tx, session.id);
      const nextSessionId = await this.deps.repo.createSession(tx, {
        userId: session.userId,
        tokenFamilyId: session.tokenFamilyId,
        refreshTokenHash: nextRefreshHash,
        userAgent,
        ipAddressHash: ipHash,
        expiresAt: this.getRefreshExpiryDate(),
      });

      return { kind: 'ROTATED' as const, sessionId: nextSessionId, userDto: dto };
    });

    if (outcome.kind === 'REUSED') {
      await this.markUserRevokedInValkey(outcome.userId);
      throw new UnauthorizedError(
        'TOKEN_REUSE_DETECTED',
        'Refresh token reuse detected. Session family has been revoked.',
      );
    }

    if (outcome.kind === 'INVALID' || outcome.kind === 'EXPIRED' || outcome.kind === 'INACTIVE') {
      throw new UnauthorizedError('UNAUTHENTICATED', 'Refresh session is invalid or expired');
    }

    const accessToken = await this.deps.crypto.signAccessToken({
      userId: outcome.userDto.id,
      sessionId: outcome.sessionId,
      roles: outcome.userDto.roles,
    });

    return {
      accessToken,
      refreshToken: nextRawRefresh,
      expiresInSeconds: this.deps.env.JWT_ACCESS_TTL_SECONDS,
      user: outcome.userDto,
    };
  }

  async logout(rawRefreshToken: string | undefined): Promise<void> {
    if (!rawRefreshToken) return;
    const hash = this.deps.crypto.hashToken(rawRefreshToken);
    await this.deps.repo.revokeSessionByRefreshHash(hash, 'USER_LOGOUT');
  }

  async logoutAll(actor: ActorContext, meta: RequestMetadata): Promise<void> {
    await this.deps.repo.runInTx(async (tx) => {
      await this.deps.repo.revokeAllUserSessions(tx, actor.userId, 'USER_LOGOUT_ALL');
      await this.deps.repo.insertAuditLog(tx, {
        actorUserId: actor.userId,
        actorRole: actor.roles[0] ?? null,
        action: 'LOGOUT_ALL',
        entityType: 'User',
        entityId: actor.userId,
        requestId: meta.requestId,
      });
    });
    await this.markUserRevokedInValkey(actor.userId);
  }

  async forgotPassword(email: string, meta: RequestMetadata): Promise<void> {
    const user = await this.deps.repo.findUserByEmail(email);
    if (
      !user ||
      (user.accountStatus !== 'ACTIVE' && user.accountStatus !== 'PENDING_EMAIL_VERIFICATION')
    ) {
      // Anti-enumeration: return silently with identical external behavior
      return;
    }

    const rawResetToken = this.deps.crypto.generateOpaqueToken(32);
    const tokenHash = this.deps.crypto.hashToken(rawResetToken);

    await this.deps.repo.runInTx(async (tx) => {
      await this.deps.repo.createAuthToken(tx, {
        userId: user.id,
        channel: 'EMAIL',
        tokenType: 'PASSWORD_RESET',
        tokenHash,
        targetValue: user.email,
        expiresAt: new Date(Date.now() + 30 * 60_000),
      });

      await this.deps.repo.insertAuditLog(tx, {
        actorUserId: user.id,
        actorRole: null,
        action: 'PASSWORD_RESET_REQUESTED',
        entityType: 'User',
        entityId: user.id,
        requestId: meta.requestId,
      });

      await this.deps.repo.insertOutboxEvent(
        tx,
        buildIamOutboxEvent({
          eventName: 'PasswordResetRequested',
          aggregateId: user.id,
          actorId: user.id,
          correlationId: meta.requestId,
          payload: { channel: 'EMAIL' },
        }),
      );
    });

    const resetUrl = `${this.deps.env.WEB_ORIGIN}/reset-password?token=${encodeURIComponent(rawResetToken)}`;
    try {
      await this.deps.emailPort.send({
        to: user.email,
        subject: 'Reset your FixLoop password',
        text: `Reset your FixLoop password using this single-use link (expires in 30 minutes): ${resetUrl}`,
      });
    } catch (err) {
      this.deps.logger.warn({ err, userId: user.id }, 'Password reset email dispatch failed');
    }
  }

  async resetPassword(rawToken: string, newPassword: string, meta: RequestMetadata): Promise<void> {
    const tokenHash = this.deps.crypto.hashToken(rawToken);
    const passwordHash = await this.deps.crypto.hashPassword(newPassword);

    const affectedUserId = await this.deps.repo.runInTx(async (tx) => {
      const tokenRow = await this.deps.repo.lockAuthTokenByHash(tx, tokenHash, 'PASSWORD_RESET');
      if (!tokenRow || tokenRow.consumedAt !== null || tokenRow.expiresAt <= new Date()) {
        throw new ValidationError('Password reset token is invalid or expired');
      }

      await this.deps.repo.consumeAuthToken(tx, tokenRow.id);
      await this.deps.repo.updatePasswordHash(tx, tokenRow.userId, passwordHash);
      await this.deps.repo.revokeAllUserSessions(tx, tokenRow.userId, 'PASSWORD_RESET');
      await this.deps.repo.insertAuditLog(tx, {
        actorUserId: tokenRow.userId,
        actorRole: null,
        action: 'PASSWORD_RESET_COMPLETED',
        entityType: 'User',
        entityId: tokenRow.userId,
        requestId: meta.requestId,
      });

      return tokenRow.userId;
    });

    await this.markUserRevokedInValkey(affectedUserId);
  }

  async sendPhoneOtp(actor: ActorContext, phone: string): Promise<void> {
    const otp = this.deps.crypto.generateNumericOtp();
    const otpHash = this.deps.crypto.hashToken(`${phone}:${otp}`);

    await this.deps.repo.runInTx(async (tx) => {
      await this.deps.repo.createAuthToken(tx, {
        userId: actor.userId,
        channel: 'SMS',
        tokenType: 'PHONE_OTP',
        tokenHash: otpHash,
        targetValue: phone,
        expiresAt: new Date(Date.now() + 10 * 60_000),
      });
    });

    await this.deps.smsPort.sendOtp({ phone, code: otp });
  }

  async confirmPhoneOtp(
    actor: ActorContext,
    phone: string,
    otp: string,
    meta: RequestMetadata,
  ): Promise<void> {
    const otpHash = this.deps.crypto.hashToken(`${phone}:${otp}`);

    try {
      await this.deps.repo.runInTx(async (tx) => {
        const tokenRow = await this.deps.repo.lockAuthTokenByHash(tx, otpHash, 'PHONE_OTP');
        if (
          !tokenRow ||
          tokenRow.userId !== actor.userId ||
          tokenRow.targetValue !== phone ||
          tokenRow.consumedAt !== null ||
          tokenRow.expiresAt <= new Date()
        ) {
          throw new ValidationError('Phone verification code is invalid or expired');
        }

        await this.deps.repo.consumeAuthToken(tx, tokenRow.id);
        await this.deps.repo.markPhoneVerified(tx, actor.userId, phone);
        await this.deps.repo.insertAuditLog(tx, {
          actorUserId: actor.userId,
          actorRole: actor.roles[0] ?? null,
          action: 'PHONE_VERIFIED',
          entityType: 'User',
          entityId: actor.userId,
          requestId: meta.requestId,
        });
      });
    } catch (err) {
      if (isUniqueViolation(err)) {
        throw new ConflictError('EMAIL_OR_PHONE_TAKEN', 'This phone number is already in use');
      }
      throw err;
    }
  }

  async getMe(userId: string): Promise<AuthUserDto> {
    const dto = await this.deps.repo.getAuthUserDtoById(userId);
    if (!dto) {
      throw new NotFoundError('User not found');
    }
    return dto;
  }

  async listSessions(actor: ActorContext): Promise<AuthSessionDto[]> {
    const rows = await this.deps.repo.listActiveSessions(actor.userId);
    return rows.map((row) => ({
      id: row.id,
      userAgent: row.userAgent,
      createdAt: row.createdAt.toISOString(),
      expiresAt: row.expiresAt.toISOString(),
      current: row.id === actor.sessionId,
    }));
  }

  async revokeSession(
    actor: ActorContext,
    sessionId: string,
    meta: RequestMetadata,
  ): Promise<void> {
    await this.deps.repo.runInTx(async (tx) => {
      const revoked = await this.deps.repo.revokeOwnedSession(tx, sessionId, actor.userId);
      if (!revoked) {
        throw new NotFoundError('Session not found');
      }
      await this.deps.repo.insertAuditLog(tx, {
        actorUserId: actor.userId,
        actorRole: actor.roles[0] ?? null,
        action: 'SESSION_REVOKED',
        entityType: 'UserSession',
        entityId: sessionId,
        requestId: meta.requestId,
      });
    });
  }

  async assignRole(
    actor: ActorContext,
    targetUserId: string,
    roleKey: RoleKey,
    reason: string,
    meta: RequestMetadata,
  ): Promise<void> {
    if (!canAssignRole(actor.roles, roleKey)) {
      throw new ForbiddenError('FORBIDDEN_RESOURCE', 'Insufficient privilege to assign this role');
    }

    await this.deps.repo.runInTx(async (tx) => {
      const targetUser = await this.deps.repo.loadAuthUserDto(tx, targetUserId);
      if (!targetUser) {
        throw new NotFoundError('Target user not found');
      }
      const role = await this.deps.repo.findRoleByKey(tx, roleKey);
      if (!role) {
        throw new NotFoundError('Role not found');
      }

      await this.deps.repo.assignUserRole(tx, {
        userId: targetUserId,
        roleId: role.id,
        assignedBy: actor.userId,
      });

      await this.deps.repo.insertAuditLog(tx, {
        actorUserId: actor.userId,
        actorRole: actor.roles[0] ?? null,
        action: 'ROLE_ASSIGNED',
        entityType: 'User',
        entityId: targetUserId,
        requestId: meta.requestId,
        reason,
        oldValue: { roles: targetUser.roles },
        newValue: { addedRole: roleKey },
      });
    });
  }

  async updateUserStatus(
    actor: ActorContext,
    targetUserId: string,
    nextStatus: 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED',
    reason: string,
    meta: RequestMetadata,
  ): Promise<void> {
    await this.deps.repo.runInTx(async (tx) => {
      const targetUser = await this.deps.repo.loadAuthUserDto(tx, targetUserId);
      if (!targetUser) {
        throw new NotFoundError('Target user not found');
      }

      if (!canManageUserStatus(actor.userId, targetUserId, actor.roles, targetUser.roles)) {
        throw new ForbiddenError(
          'FORBIDDEN_RESOURCE',
          'Insufficient privilege to modify this account status',
        );
      }

      await this.deps.repo.updateUserAccountStatus(tx, targetUserId, nextStatus);
      if (nextStatus !== 'ACTIVE') {
        await this.deps.repo.revokeAllUserSessions(tx, targetUserId, `ACCOUNT_${nextStatus}`);
      }

      await this.deps.repo.insertAuditLog(tx, {
        actorUserId: actor.userId,
        actorRole: actor.roles[0] ?? null,
        action: 'USER_STATUS_CHANGED',
        entityType: 'User',
        entityId: targetUserId,
        requestId: meta.requestId,
        reason,
        oldValue: { accountStatus: targetUser.accountStatus },
        newValue: { accountStatus: nextStatus },
      });
    });

    if (nextStatus !== 'ACTIVE') {
      await this.markUserRevokedInValkey(targetUserId);
    }
  }

  async listUsersForAdmin(): Promise<AdminUserRowDto[]> {
    return this.deps.repo.listAdminUsers();
  }
}

function isUniqueViolation(err: unknown): boolean {
  if (typeof err !== 'object' || err === null) return false;
  const record = err as { code?: unknown; cause?: { code?: unknown } };
  return record.code === '23505' || record.cause?.code === '23505';
}
