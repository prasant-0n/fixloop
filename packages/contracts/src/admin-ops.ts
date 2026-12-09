import { z } from 'zod';
import { createSuccessResponseSchema } from './schemas.js';

export const AdminPriorityItemDtoSchema = z.object({
  id: z.string(),
  code: z.string(),
  queue: z.string(),
  title: z.string(),
  detail: z.string(),
  severity: z.enum(['INFO', 'WARNING', 'CRITICAL']),
  href: z.string(),
  createdAt: z.string(),
});
export type AdminPriorityItemDto = z.infer<typeof AdminPriorityItemDtoSchema>;

export const AdminDashboardSummaryDtoSchema = z.object({
  counts: z.object({
    pendingKycCount: z.number().int().min(0),
    unassignedExceptionsCount: z.number().int().min(0),
    overdueJobsCount: z.number().int().min(0),
    noShowExceptionsCount: z.number().int().min(0),
    openDisputesCount: z.number().int().min(0),
    openSupportTicketsCount: z.number().int().min(0),
    failedJobsCount: z.number().int().min(0),
    openFraudFlagsCount: z.number().int().min(0),
  }),
  priorityItems: z.array(AdminPriorityItemDtoSchema),
  dailyActivity: z.array(
    z.object({
      day: z.string(),
      bookings: z.number().int().min(0),
      disputes: z.number().int().min(0),
    }),
  ),
});
export type AdminDashboardSummaryDto = z.infer<typeof AdminDashboardSummaryDtoSchema>;

export const OpsExceptionBucketSchema = z.enum(['unassigned', 'overdue', 'noshow', 'dlq']);
export type OpsExceptionBucket = z.infer<typeof OpsExceptionBucketSchema>;

export const OpsExceptionItemDtoSchema = z.object({
  id: z.string(),
  code: z.string(),
  bucket: OpsExceptionBucketSchema,
  title: z.string(),
  detail: z.string(),
  status: z.string(),
  entityId: z.string(),
  retryable: z.boolean(),
  payload: z.record(z.string(), z.unknown()),
  createdAt: z.string(),
});
export type OpsExceptionItemDto = z.infer<typeof OpsExceptionItemDtoSchema>;

export const RetryFailedJobRequestSchema = z.object({
  reason: z.string().trim().min(10).max(500),
});
export type RetryFailedJobInput = z.infer<typeof RetryFailedJobRequestSchema>;

export const SystemPolicyDtoSchema = z.object({
  id: z.string().uuid(),
  policyKey: z.string(),
  version: z.number().int().min(1),
  title: z.string(),
  rules: z.record(z.string(), z.unknown()),
  isCurrent: z.boolean(),
  effectiveFrom: z.string(),
  createdAt: z.string(),
});
export type SystemPolicyDto = z.infer<typeof SystemPolicyDtoSchema>;

export const UpdateSystemPolicyRequestSchema = z.object({
  title: z.string().trim().min(3).max(160).optional(),
  rules: z.record(z.string(), z.unknown()),
  reason: z.string().trim().min(10).max(500),
});
export type UpdateSystemPolicyInput = z.infer<typeof UpdateSystemPolicyRequestSchema>;

export const AuditLogEntryDtoSchema = z.object({
  id: z.string().uuid(),
  actorUserId: z.string().uuid().nullable(),
  actorDisplay: z.string(),
  actorRole: z.string().nullable(),
  action: z.string(),
  entityType: z.string(),
  entityId: z.string(),
  requestId: z.string(),
  reason: z.string().nullable(),
  oldValue: z.unknown().nullable(),
  newValue: z.unknown().nullable(),
  createdAt: z.string(),
});
export type AuditLogEntryDto = z.infer<typeof AuditLogEntryDtoSchema>;

export const FraudRuleKeySchema = z.enum([
  'EXCESSIVE_AUTH_FAILURES',
  'REPEATED_BOOKING_FAILURE',
  'SPAM_REQUEST_BURST',
  'SUSPICIOUS_REVIEW_PATTERN',
]);
export type FraudRuleKey = z.infer<typeof FraudRuleKeySchema>;

export const FraudFlagStatusSchema = z.enum([
  'OPEN',
  'CONFIRMED',
  'DISMISSED',
  'ACCOUNT_RESTRICTED',
]);
export type FraudFlagStatus = z.infer<typeof FraudFlagStatusSchema>;

export const FraudFlagDtoSchema = z.object({
  id: z.string().uuid(),
  ruleKey: FraudRuleKeySchema,
  severity: z.enum(['LOW', 'MEDIUM', 'HIGH']),
  subjectUserId: z.string().uuid(),
  subjectUserDisplay: z.string(),
  evidenceSummary: z.string(),
  metrics: z.record(z.string(), z.unknown()),
  status: FraudFlagStatusSchema,
  decisionNote: z.string().nullable(),
  reviewedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type FraudFlagDto = z.infer<typeof FraudFlagDtoSchema>;

export const DecideFraudFlagRequestSchema = z.object({
  status: z.enum(['CONFIRMED', 'DISMISSED', 'ACCOUNT_RESTRICTED']),
  reason: z.string().trim().min(10).max(500),
});
export type DecideFraudFlagInput = z.infer<typeof DecideFraudFlagRequestSchema>;

export const AdminDashboardResponseSchema = createSuccessResponseSchema(
  AdminDashboardSummaryDtoSchema,
);
export const AdminOpsQueuesResponseSchema = createSuccessResponseSchema(
  z.object({ exceptions: z.array(OpsExceptionItemDtoSchema) }),
);
export const SystemPoliciesListResponseSchema = createSuccessResponseSchema(
  z.object({ policies: z.array(SystemPolicyDtoSchema) }),
);
export const SystemPolicyResponseSchema = createSuccessResponseSchema(SystemPolicyDtoSchema);
export const AuditLogsListResponseSchema = createSuccessResponseSchema(
  z.object({
    entries: z.array(AuditLogEntryDtoSchema),
    nextCursor: z.string().nullable(),
  }),
);
export const FraudFlagsListResponseSchema = createSuccessResponseSchema(
  z.object({ flags: z.array(FraudFlagDtoSchema) }),
);
export const FraudFlagResponseSchema = createSuccessResponseSchema(FraudFlagDtoSchema);
