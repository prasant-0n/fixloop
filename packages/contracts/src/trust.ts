import { z } from 'zod';
import { createSuccessResponseSchema } from './schemas.js';

export const ReviewModerationStatusSchema = z.enum(['PUBLISHED', 'FLAGGED', 'HIDDEN', 'REMOVED']);
export type ReviewModerationStatus = z.infer<typeof ReviewModerationStatusSchema>;

export const CreateReviewRequestSchema = z.object({
  rating: z.number().int().min(1).max(5),
  title: z.string().trim().min(2).max(160).optional(),
  comment: z.string().trim().min(5).max(2000),
});
export type CreateReviewInput = z.infer<typeof CreateReviewRequestSchema>;

export const UpdateReviewRequestSchema = z.object({
  rating: z.number().int().min(1).max(5).optional(),
  title: z.string().trim().min(2).max(160).nullable().optional(),
  comment: z.string().trim().min(5).max(2000).optional(),
});
export type UpdateReviewInput = z.infer<typeof UpdateReviewRequestSchema>;

export const RespondReviewRequestSchema = z.object({
  response: z.string().trim().min(5).max(1000),
});
export type RespondReviewInput = z.infer<typeof RespondReviewRequestSchema>;

export const ModerateReviewRequestSchema = z.object({
  moderationStatus: ReviewModerationStatusSchema,
  reason: z.string().trim().min(10).max(500),
});
export type ModerateReviewInput = z.infer<typeof ModerateReviewRequestSchema>;

export const ReviewDtoSchema = z.object({
  id: z.string().uuid(),
  bookingId: z.string().uuid(),
  bookingCode: z.string().nullable(),
  customerId: z.string().uuid(),
  customerDisplayName: z.string(),
  technicianId: z.string().uuid().nullable(),
  organizationId: z.string().uuid().nullable(),
  rating: z.number().int().min(1).max(5),
  title: z.string().nullable(),
  comment: z.string(),
  technicianResponse: z.string().nullable(),
  technicianRespondedAt: z.string().nullable(),
  moderationStatus: ReviewModerationStatusSchema,
  moderationReason: z.string().nullable(),
  editableUntil: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type ReviewDto = z.infer<typeof ReviewDtoSchema>;

export const TechnicianReviewsSummaryDtoSchema = z.object({
  technicianCode: z.string(),
  averageRating: z.number().min(0).max(5).nullable(),
  reviewCount: z.number().int().min(0),
  reviews: z.array(ReviewDtoSchema),
});
export type TechnicianReviewsSummaryDto = z.infer<typeof TechnicianReviewsSummaryDtoSchema>;

export const DisputeCategorySchema = z.enum([
  'QUALITY',
  'INCOMPLETE_WORK',
  'OVERCHARGE',
  'NO_SHOW',
  'BEHAVIOR',
  'WARRANTY',
  'OTHER',
]);
export type DisputeCategory = z.infer<typeof DisputeCategorySchema>;

export const DisputeStatusSchema = z.enum([
  'OPENED',
  'UNDER_REVIEW',
  'INVESTIGATION',
  'AWAITING_INFORMATION',
  'ESCALATED',
  'RESOLVED',
  'REJECTED',
  'CLOSED',
]);
export type DisputeStatus = z.infer<typeof DisputeStatusSchema>;

export const DisputeResolutionOutcomeSchema = z.enum([
  'UPHELD_FOR_CUSTOMER',
  'UPHELD_FOR_PROVIDER',
  'PARTIAL_ADJUSTMENT',
  'NO_FAULT',
]);
export type DisputeResolutionOutcome = z.infer<typeof DisputeResolutionOutcomeSchema>;

export const VisibilityScopeSchema = z.enum(['PUBLIC', 'INTERNAL_NOTE']);
export type VisibilityScope = z.infer<typeof VisibilityScopeSchema>;

export const CreateDisputeRequestSchema = z.object({
  category: DisputeCategorySchema,
  title: z.string().trim().min(5).max(180),
  description: z.string().trim().min(15).max(3000),
});
export type CreateDisputeInput = z.infer<typeof CreateDisputeRequestSchema>;

export const AddDisputeMessageRequestSchema = z.object({
  message: z.string().trim().min(2).max(2000),
  visibility: VisibilityScopeSchema.default('PUBLIC'),
});
export type AddDisputeMessageInput = z.infer<typeof AddDisputeMessageRequestSchema>;

export const TransitionDisputeRequestSchema = z.object({
  status: DisputeStatusSchema,
  reason: z.string().trim().min(10).max(1000),
  resolutionOutcome: DisputeResolutionOutcomeSchema.optional(),
  assignStaffId: z.string().uuid().optional(),
});
export type TransitionDisputeInput = z.infer<typeof TransitionDisputeRequestSchema>;

export const DisputeEvidenceDtoSchema = z.object({
  id: z.string().uuid(),
  disputeId: z.string().uuid(),
  uploadedByUserId: z.string().uuid(),
  uploadedByName: z.string(),
  fileId: z.string().uuid().nullable(),
  downloadPath: z.string().nullable(),
  originalFilename: z.string().nullable(),
  evidenceType: z.enum(['PHOTO', 'DOCUMENT', 'STATEMENT']),
  caption: z.string(),
  createdAt: z.string(),
});
export type DisputeEvidenceDto = z.infer<typeof DisputeEvidenceDtoSchema>;

export const DisputeEventDtoSchema = z.object({
  id: z.string().uuid(),
  disputeId: z.string().uuid(),
  actorUserId: z.string().uuid().nullable(),
  actorName: z.string(),
  actorRole: z.string(),
  visibility: VisibilityScopeSchema,
  eventType: z.string(),
  fromStatus: DisputeStatusSchema.nullable(),
  toStatus: DisputeStatusSchema.nullable(),
  message: z.string(),
  createdAt: z.string(),
});
export type DisputeEventDto = z.infer<typeof DisputeEventDtoSchema>;

export const DisputeDtoSchema = z.object({
  id: z.string().uuid(),
  code: z.string(),
  bookingId: z.string().uuid(),
  bookingCode: z.string(),
  bookingStatus: z.string(),
  openedByUserId: z.string().uuid(),
  openedByName: z.string(),
  category: DisputeCategorySchema,
  status: DisputeStatusSchema,
  title: z.string(),
  description: z.string(),
  assignedStaffId: z.string().uuid().nullable(),
  assignedStaffName: z.string().nullable(),
  resolutionOutcome: DisputeResolutionOutcomeSchema.nullable(),
  resolutionReason: z.string().nullable(),
  resolvedAt: z.string().nullable(),
  escalatedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
  evidence: z.array(DisputeEvidenceDtoSchema),
  timeline: z.array(DisputeEventDtoSchema),
});
export type DisputeDto = z.infer<typeof DisputeDtoSchema>;

export const SupportCategorySchema = z.enum([
  'BOOKING',
  'WARRANTY',
  'QUOTATION',
  'ACCOUNT',
  'PAYMENT',
  'DISPUTE',
  'OTHER',
]);
export type SupportCategory = z.infer<typeof SupportCategorySchema>;

export const SupportPrioritySchema = z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']);
export type SupportPriority = z.infer<typeof SupportPrioritySchema>;

export const SupportTicketStatusSchema = z.enum([
  'OPEN',
  'IN_PROGRESS',
  'AWAITING_CUSTOMER',
  'ESCALATED',
  'RESOLVED',
  'CLOSED',
]);
export type SupportTicketStatus = z.infer<typeof SupportTicketStatusSchema>;

export const CreateSupportTicketRequestSchema = z.object({
  category: SupportCategorySchema.default('BOOKING'),
  priority: SupportPrioritySchema.default('MEDIUM'),
  subject: z.string().trim().min(5).max(200),
  description: z.string().trim().min(10).max(3000),
  linkedBookingId: z.string().uuid().optional(),
  linkedRepairRequestId: z.string().uuid().optional(),
  linkedDisputeId: z.string().uuid().optional(),
});
export type CreateSupportTicketInput = z.infer<typeof CreateSupportTicketRequestSchema>;

export const AddSupportMessageRequestSchema = z.object({
  body: z.string().trim().min(2).max(2000),
  visibility: VisibilityScopeSchema.default('PUBLIC'),
});
export type AddSupportMessageInput = z.infer<typeof AddSupportMessageRequestSchema>;

export const UpdateSupportTicketRequestSchema = z.object({
  status: SupportTicketStatusSchema.optional(),
  priority: SupportPrioritySchema.optional(),
  assignAgentId: z.string().uuid().nullable().optional(),
  reason: z.string().trim().min(10).max(500),
});
export type UpdateSupportTicketInput = z.infer<typeof UpdateSupportTicketRequestSchema>;

export const SupportTicketMessageDtoSchema = z.object({
  id: z.string().uuid(),
  ticketId: z.string().uuid(),
  authorUserId: z.string().uuid(),
  authorName: z.string(),
  authorRole: z.string(),
  visibility: VisibilityScopeSchema,
  body: z.string(),
  createdAt: z.string(),
});
export type SupportTicketMessageDto = z.infer<typeof SupportTicketMessageDtoSchema>;

export const SupportTicketDtoSchema = z.object({
  id: z.string().uuid(),
  code: z.string(),
  requesterUserId: z.string().uuid(),
  requesterName: z.string(),
  assignedAgentId: z.string().uuid().nullable(),
  assignedAgentName: z.string().nullable(),
  category: SupportCategorySchema,
  priority: SupportPrioritySchema,
  status: SupportTicketStatusSchema,
  subject: z.string(),
  linkedBookingId: z.string().uuid().nullable(),
  linkedBookingCode: z.string().nullable(),
  linkedRepairRequestId: z.string().uuid().nullable(),
  linkedDisputeId: z.string().uuid().nullable(),
  firstResponseDueAt: z.string(),
  firstRespondedAt: z.string().nullable(),
  resolutionDueAt: z.string(),
  resolvedAt: z.string().nullable(),
  slaBreached: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
  messages: z.array(SupportTicketMessageDtoSchema),
});
export type SupportTicketDto = z.infer<typeof SupportTicketDtoSchema>;

export const ReportTargetTypeSchema = z.enum(['USER', 'REVIEW', 'MESSAGE']);
export type ReportTargetType = z.infer<typeof ReportTargetTypeSchema>;

export const CreateReportRequestSchema = z.object({
  reasonCode: z
    .enum(['ABUSE', 'HARASSMENT', 'SPAM', 'FAKE_REVIEW', 'FRAUD_SUSPECTED', 'OTHER'])
    .default('OTHER'),
  details: z.string().trim().min(10).max(1500),
});
export type CreateReportInput = z.infer<typeof CreateReportRequestSchema>;

export const DecideReportRequestSchema = z.object({
  status: z.enum(['UNDER_REVIEW', 'ACTION_TAKEN', 'DISMISSED']),
  resolutionNote: z.string().trim().min(10).max(500),
  hideTargetReview: z.boolean().optional(),
});
export type DecideReportInput = z.infer<typeof DecideReportRequestSchema>;

export const UserReportDtoSchema = z.object({
  id: z.string().uuid(),
  reporterUserId: z.string().uuid(),
  reporterName: z.string(),
  targetType: ReportTargetTypeSchema,
  targetUserId: z.string().uuid().nullable(),
  targetReviewId: z.string().uuid().nullable(),
  targetMessageId: z.string().uuid().nullable(),
  reasonCode: z.string(),
  details: z.string(),
  status: z.enum(['OPEN', 'UNDER_REVIEW', 'ACTION_TAKEN', 'DISMISSED']),
  resolutionNote: z.string().nullable(),
  reviewedAt: z.string().nullable(),
  createdAt: z.string(),
});
export type UserReportDto = z.infer<typeof UserReportDtoSchema>;

export const CreateUserBlockRequestSchema = z.object({
  reason: z.string().trim().min(5).max(500).optional(),
});
export type CreateUserBlockInput = z.infer<typeof CreateUserBlockRequestSchema>;

export const UserBlockDtoSchema = z.object({
  id: z.string().uuid(),
  blockerUserId: z.string().uuid(),
  blockedUserId: z.string().uuid(),
  blockedUserName: z.string(),
  reason: z.string().nullable(),
  isActive: z.boolean(),
  createdAt: z.string(),
});
export type UserBlockDto = z.infer<typeof UserBlockDtoSchema>;

export const ReviewResponseSchema = createSuccessResponseSchema(ReviewDtoSchema);
export const TechnicianReviewsResponseSchema = createSuccessResponseSchema(
  TechnicianReviewsSummaryDtoSchema,
);
export const DisputeResponseSchema = createSuccessResponseSchema(DisputeDtoSchema);
export const DisputesListResponseSchema = createSuccessResponseSchema(
  z.object({ disputes: z.array(DisputeDtoSchema) }),
);
export const DisputeEvidenceResponseSchema = createSuccessResponseSchema(DisputeEvidenceDtoSchema);
export const SupportTicketResponseSchema = createSuccessResponseSchema(SupportTicketDtoSchema);
export const SupportTicketsListResponseSchema = createSuccessResponseSchema(
  z.object({ tickets: z.array(SupportTicketDtoSchema) }),
);
export const UserReportResponseSchema = createSuccessResponseSchema(UserReportDtoSchema);
export const UserReportsListResponseSchema = createSuccessResponseSchema(
  z.object({ reports: z.array(UserReportDtoSchema) }),
);
export const UserBlockResponseSchema = createSuccessResponseSchema(UserBlockDtoSchema);
export const UserBlocksListResponseSchema = createSuccessResponseSchema(
  z.object({ blocks: z.array(UserBlockDtoSchema) }),
);
