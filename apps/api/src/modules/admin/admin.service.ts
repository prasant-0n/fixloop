import type {
  AdminDashboardSummaryDto,
  AuditLogEntryDto,
  DecideFraudFlagInput,
  FraudFlagDto,
  OpsExceptionItemDto,
  RetryFailedJobInput,
  SystemPolicyDto,
  UpdateSystemPolicyInput,
} from '@fixloop/contracts';
import { ForbiddenError } from '@fixloop/shared-kernel';
import type { ActorContext } from '../../shared/auth/auth.middleware.js';
import { AdminRepository } from './admin.repository.js';

export class AdminService {
  constructor(private readonly repo: AdminRepository) {}

  private isOpsAdmin(actor: ActorContext): boolean {
    return actor.roles.includes('ADMIN') || actor.roles.includes('SUPER_ADMIN');
  }

  private primaryRole(actor: ActorContext): string {
    return actor.roles[0] ?? 'ADMIN';
  }

  async getDashboard(actor: ActorContext): Promise<AdminDashboardSummaryDto> {
    if (!actor.permissions.includes('admin:dashboard:read')) {
      throw new ForbiddenError('FORBIDDEN_PERMISSION', 'admin:dashboard:read permission required');
    }
    return this.repo.runInTx((tx) => this.repo.getDashboardSummary(tx));
  }

  async listOpsQueues(actor: ActorContext): Promise<OpsExceptionItemDto[]> {
    if (!actor.permissions.includes('admin:dashboard:read')) {
      throw new ForbiddenError('FORBIDDEN_PERMISSION', 'admin:dashboard:read permission required');
    }
    return this.repo.runInTx((tx) => this.repo.listOpsQueues(tx));
  }

  async retryFailedJob(
    actor: ActorContext,
    eventId: string,
    input: RetryFailedJobInput,
    correlationId: string,
  ): Promise<void> {
    if (!this.isOpsAdmin(actor)) {
      throw new ForbiddenError(
        'FORBIDDEN_PERMISSION',
        'ADMIN or SUPER_ADMIN role required to retry failed jobs',
      );
    }

    await this.repo.runInTx((tx) =>
      this.repo.retryFailedOutboxEventTx(tx, {
        eventId,
        actorUserId: actor.userId,
        actorRole: this.primaryRole(actor),
        reason: input.reason,
        requestId: correlationId,
      }),
    );
  }

  async listPolicies(actor: ActorContext): Promise<SystemPolicyDto[]> {
    if (!actor.permissions.includes('admin:dashboard:read')) {
      throw new ForbiddenError('FORBIDDEN_PERMISSION', 'admin:dashboard:read permission required');
    }
    return this.repo.runInTx((tx) => this.repo.listCurrentPolicies(tx));
  }

  async updatePolicy(
    actor: ActorContext,
    policyKey: string,
    input: UpdateSystemPolicyInput,
    correlationId: string,
  ): Promise<SystemPolicyDto> {
    if (!this.isOpsAdmin(actor)) {
      throw new ForbiddenError(
        'FORBIDDEN_PERMISSION',
        'ADMIN or SUPER_ADMIN role required to modify platform policies',
      );
    }
    return this.repo.runInTx((tx) =>
      this.repo.updatePolicyVersionTx(tx, {
        policyKey,
        actorUserId: actor.userId,
        actorRole: this.primaryRole(actor),
        input,
        requestId: correlationId,
      }),
    );
  }

  async listAuditLogs(
    actor: ActorContext,
    params: { cursor?: string; limit: number; entityType?: string; q?: string },
  ): Promise<{ entries: AuditLogEntryDto[]; nextCursor: string | null }> {
    if (!actor.permissions.includes('audit_log:read')) {
      throw new ForbiddenError('FORBIDDEN_PERMISSION', 'audit_log:read permission required');
    }
    const includeUnmaskedPii = this.isOpsAdmin(actor);
    return this.repo.runInTx((tx) =>
      this.repo.listAuditLogs(tx, {
        ...params,
        includeUnmaskedPii,
      }),
    );
  }

  async listFraudFlags(actor: ActorContext): Promise<FraudFlagDto[]> {
    if (
      !actor.permissions.includes('admin:dashboard:read') &&
      !actor.permissions.includes('dispute:resolve')
    ) {
      throw new ForbiddenError('FORBIDDEN_PERMISSION', 'Staff trust review permission required');
    }
    return this.repo.runInTx((tx) => this.repo.evaluateAndListFraudFlagsTx(tx));
  }

  async decideFraudFlag(
    actor: ActorContext,
    flagId: string,
    input: DecideFraudFlagInput,
    correlationId: string,
  ): Promise<FraudFlagDto> {
    if (!actor.permissions.includes('dispute:resolve')) {
      throw new ForbiddenError('FORBIDDEN_PERMISSION', 'dispute:resolve permission required');
    }
    if (
      input.status === 'ACCOUNT_RESTRICTED' &&
      !actor.permissions.includes('user:manage:status')
    ) {
      throw new ForbiddenError(
        'FORBIDDEN_PERMISSION',
        'user:manage:status permission required to restrict accounts',
      );
    }

    return this.repo.runInTx((tx) =>
      this.repo.decideFraudFlagTx(tx, {
        flagId,
        reviewerUserId: actor.userId,
        reviewerRole: this.primaryRole(actor),
        input,
        requestId: correlationId,
      }),
    );
  }
}
