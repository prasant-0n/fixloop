import { z } from 'zod';
import { IstDateSchema, LocalTimeSchema } from './scheduling.js';
import { createSuccessResponseSchema } from './schemas.js';

export const RepairRequestStatusSchema = z.enum([
  'DRAFT',
  'OPEN_FOR_QUOTES',
  'QUOTED',
  'BOOKED',
  'CANCELLED',
  'EXPIRED',
]);
export type RepairRequestStatus = z.infer<typeof RepairRequestStatusSchema>;

export const RepairRequestUrgencySchema = z.enum(['STANDARD', 'URGENT']);
export type RepairRequestUrgency = z.infer<typeof RepairRequestUrgencySchema>;

export const DeclineReasonCodeSchema = z.enum([
  'OPPORTUNITY_DECLINED_CAPACITY',
  'OPPORTUNITY_DECLINED_DISTANCE',
  'OPPORTUNITY_DECLINED_SCOPE',
]);
export type DeclineReasonCode = z.infer<typeof DeclineReasonCodeSchema>;

export const CreateRepairRequestSchema = z.object({
  serviceId: z.string().uuid(),
  addressId: z.string().uuid(),
  title: z.string().trim().min(8).max(180),
  description: z.string().trim().min(16).max(2000),
  urgency: RepairRequestUrgencySchema.default('STANDARD'),
  preferredDateIst: IstDateSchema,
  preferredStartLocal: LocalTimeSchema,
  preferredEndLocal: LocalTimeSchema,
  submitImmediately: z.boolean().default(false),
});
export type CreateRepairRequestInput = z.infer<typeof CreateRepairRequestSchema>;

export const UpdateRepairRequestSchema = z.object({
  title: z.string().trim().min(8).max(180).optional(),
  description: z.string().trim().min(16).max(2000).optional(),
  urgency: RepairRequestUrgencySchema.optional(),
  preferredDateIst: IstDateSchema.optional(),
  preferredStartLocal: LocalTimeSchema.optional(),
  preferredEndLocal: LocalTimeSchema.optional(),
  version: z.number().int().min(1),
});
export type UpdateRepairRequestInput = z.infer<typeof UpdateRepairRequestSchema>;

export const CancelRepairRequestSchema = z.object({
  cancelReason: z.string().trim().min(5).max(240),
});
export type CancelRepairRequestInput = z.infer<typeof CancelRepairRequestSchema>;

export const DeclineOpportunityRequestSchema = z.object({
  reasonCode: DeclineReasonCodeSchema,
  notes: z.string().trim().max(240).optional(),
});
export type DeclineOpportunityRequest = z.infer<typeof DeclineOpportunityRequestSchema>;

export const RepairRequestAttachmentDtoSchema = z.object({
  id: z.string().uuid(),
  fileId: z.string().uuid(),
  originalFilename: z.string(),
  mimeType: z.string(),
  byteSize: z.number().int().positive(),
  downloadPath: z.string(),
  createdAt: z.string(),
});
export type RepairRequestAttachmentDto = z.infer<typeof RepairRequestAttachmentDtoSchema>;

export const RepairRequestDtoSchema = z.object({
  id: z.string().uuid(),
  code: z.string(),
  customerId: z.string().uuid(),
  addressId: z.string().uuid().nullable(),
  serviceId: z.string().uuid(),
  serviceCode: z.string(),
  serviceName: z.string(),
  categorySlug: z.string(),
  categoryName: z.string(),
  title: z.string(),
  description: z.string(),
  status: RepairRequestStatusSchema,
  urgency: RepairRequestUrgencySchema,
  preferredDateIst: IstDateSchema,
  preferredStartLocal: LocalTimeSchema,
  preferredEndLocal: LocalTimeSchema,
  preferredStartAt: z.string(),
  preferredEndAt: z.string(),
  serviceTimezone: z.string(),
  pincodeSnapshot: z.string(),
  citySnapshot: z.string(),
  streetLineSnapshot: z.string(),
  cancelReason: z.string().nullable(),
  version: z.number().int(),
  candidatesOfferedCount: z.number().int().min(0),
  attachments: z.array(RepairRequestAttachmentDtoSchema),
  submittedAt: z.string().nullable(),
  cancelledAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type RepairRequestDto = z.infer<typeof RepairRequestDtoSchema>;

export const TechnicianOpportunityDtoSchema = z.object({
  candidateId: z.string().uuid(),
  repairRequestId: z.string().uuid(),
  requestCode: z.string(),
  status: z.enum(['OFFERED', 'DECLINED', 'QUOTED', 'EXPIRED']),
  serviceCode: z.string(),
  serviceName: z.string(),
  categoryName: z.string(),
  title: z.string(),
  description: z.string(),
  urgency: RepairRequestUrgencySchema,
  pincode: z.string(),
  city: z.string(),
  maskedLocality: z.string(),
  preferredDateIst: IstDateSchema,
  preferredStartLocal: LocalTimeSchema,
  preferredEndLocal: LocalTimeSchema,
  serviceTimezone: z.string(),
  matchTier: z.number().int(),
  rankPosition: z.number().int().nullable(),
  attachments: z.array(RepairRequestAttachmentDtoSchema),
  offeredAt: z.string(),
  expiresAt: z.string().nullable(),
});
export type TechnicianOpportunityDto = z.infer<typeof TechnicianOpportunityDtoSchema>;

export const RepairRequestResponseSchema = createSuccessResponseSchema(RepairRequestDtoSchema);
export const RepairRequestsListResponseSchema = createSuccessResponseSchema(
  z.object({ requests: z.array(RepairRequestDtoSchema) }),
);
export const RepairRequestAttachmentResponseSchema = createSuccessResponseSchema(
  RepairRequestAttachmentDtoSchema,
);
export const TechnicianOpportunitiesListResponseSchema = createSuccessResponseSchema(
  z.object({ opportunities: z.array(TechnicianOpportunityDtoSchema) }),
);
export const TechnicianOpportunityResponseSchema = createSuccessResponseSchema(
  TechnicianOpportunityDtoSchema,
);
