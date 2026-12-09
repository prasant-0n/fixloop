import { z } from 'zod';
import { ChangeOrderDtoSchema } from './quotations.js';
import { IstDateSchema, LocalTimeSchema } from './scheduling.js';
import { createSuccessResponseSchema } from './schemas.js';

export const BookingStatusSchema = z.enum([
  'PENDING_ACCEPTANCE',
  'CONFIRMED',
  'IN_PROGRESS',
  'COMPLETION_PENDING',
  'COMPLETED',
  'CANCELLED',
  'EXPIRED',
  'NO_SHOW',
  'FAILED_SERVICE',
]);
export type BookingStatus = z.infer<typeof BookingStatusSchema>;

export const BookingModeSchema = z.enum(['QUOTE_LED', 'FIXED_PRICE']);
export type BookingMode = z.infer<typeof BookingModeSchema>;

export const BookingEvidenceStageSchema = z.enum(['BEFORE', 'DURING', 'AFTER']);
export type BookingEvidenceStage = z.infer<typeof BookingEvidenceStageSchema>;

export const RescheduleStatusSchema = z.enum([
  'PENDING',
  'APPROVED',
  'REJECTED',
  'CANCELLED',
  'EXPIRED',
]);
export type RescheduleStatus = z.infer<typeof RescheduleStatusSchema>;

export const CreateQuoteLedBookingRequestSchema = z.object({
  mode: z.literal('QUOTE_LED'),
  quotationId: z.string().uuid(),
});

export const CreateFixedPriceBookingRequestSchema = z.object({
  mode: z.literal('FIXED_PRICE'),
  serviceId: z.string().uuid(),
  addressId: z.string().uuid(),
  organizationId: z.string().uuid().optional(),
  technicianId: z.string().uuid().optional(),
  scheduledDateIst: IstDateSchema,
  scheduledStartLocal: LocalTimeSchema,
  scheduledEndLocal: LocalTimeSchema,
});

export const CreateBookingRequestSchema = z.discriminatedUnion('mode', [
  CreateQuoteLedBookingRequestSchema,
  CreateFixedPriceBookingRequestSchema,
]);
export type CreateBookingInput = z.infer<typeof CreateBookingRequestSchema>;

export const AssignTechnicianBookingRequestSchema = z.object({
  technicianId: z.string().uuid(),
});
export type AssignTechnicianBookingInput = z.infer<typeof AssignTechnicianBookingRequestSchema>;

export const CancelBookingRequestSchema = z.object({
  reasonCode: z.string().trim().min(3).max(64).default('CUSTOMER_CANCELLED'),
  notes: z.string().trim().min(5).max(300),
});
export type CancelBookingInput = z.infer<typeof CancelBookingRequestSchema>;

export const CreateRescheduleRequestSchema = z.object({
  proposedDateIst: IstDateSchema,
  proposedStartLocal: LocalTimeSchema,
  proposedEndLocal: LocalTimeSchema,
  reason: z.string().trim().min(5).max(300),
});
export type CreateRescheduleRequestInput = z.infer<typeof CreateRescheduleRequestSchema>;

export const RespondRescheduleRequestSchema = z.object({
  decision: z.enum(['APPROVED', 'REJECTED']),
});
export type RespondRescheduleInput = z.infer<typeof RespondRescheduleRequestSchema>;

export const StartBookingJobRequestSchema = z.object({
  otp: z.string().regex(/^\d{4}$/, '4-digit check-in OTP is required'),
});
export type StartBookingJobInput = z.infer<typeof StartBookingJobRequestSchema>;

export const SubmitCompletionRequestSchema = z.object({
  summary: z.string().trim().min(10).max(2000),
});
export type SubmitCompletionInput = z.infer<typeof SubmitCompletionRequestSchema>;

export const ReportNoShowRequestSchema = z.object({
  noShowParty: z.enum(['TECHNICIAN', 'CUSTOMER']),
  reasonCode: z.enum(['NO_SHOW_TECHNICIAN', 'NO_SHOW_CUSTOMER']),
  notes: z.string().trim().min(5).max(300),
});
export type ReportNoShowInput = z.infer<typeof ReportNoShowRequestSchema>;

export const FailServiceRequestSchema = z.object({
  reasonCode: z.enum(['FAILED_UNDIAGNOSABLE', 'FAILED_BEYOND_REPAIR', 'PART_UNAVAILABLE_DELAY']),
  notes: z.string().trim().min(5).max(300),
});
export type FailServiceInput = z.infer<typeof FailServiceRequestSchema>;

export const BookingEventDtoSchema = z.object({
  id: z.string().uuid(),
  eventType: z.string(),
  fromStatus: z.string().nullable(),
  toStatus: z.string().nullable(),
  actorRole: z.string().nullable(),
  reasonCode: z.string().nullable(),
  notes: z.string().nullable(),
  createdAt: z.string(),
});
export type BookingEventDto = z.infer<typeof BookingEventDtoSchema>;

export const BookingRescheduleRequestDtoSchema = z.object({
  id: z.string().uuid(),
  requestedByUserId: z.string().uuid(),
  requestedByRole: z.string(),
  status: RescheduleStatusSchema,
  proposedDateIst: IstDateSchema,
  proposedStartLocal: LocalTimeSchema,
  proposedEndLocal: LocalTimeSchema,
  reason: z.string(),
  expiresAt: z.string(),
  respondedAt: z.string().nullable(),
  createdAt: z.string(),
});
export type BookingRescheduleRequestDto = z.infer<typeof BookingRescheduleRequestDtoSchema>;

export const ServiceEvidenceDtoSchema = z.object({
  id: z.string().uuid(),
  fileId: z.string().uuid(),
  evidenceStage: BookingEvidenceStageSchema,
  caption: z.string().nullable(),
  originalFilename: z.string(),
  mimeType: z.string(),
  byteSize: z.number().int(),
  downloadPath: z.string(),
  createdAt: z.string(),
});
export type ServiceEvidenceDto = z.infer<typeof ServiceEvidenceDtoSchema>;

export const BookingWarrantySnapshotDtoSchema = z.object({
  id: z.string().uuid(),
  bookingId: z.string().uuid(),
  warrantyDays: z.number().int(),
  warrantyTerms: z.string(),
  coveredScope: z.string(),
  excludedScope: z.string(),
  startsAt: z.string(),
  expiresAt: z.string(),
});
export type BookingWarrantySnapshotDto = z.infer<typeof BookingWarrantySnapshotDtoSchema>;

export const BookingDtoSchema = z.object({
  id: z.string().uuid(),
  code: z.string(),
  bookingMode: BookingModeSchema,
  status: BookingStatusSchema,
  customerId: z.string().uuid(),
  customerName: z.string().nullable(),
  repairRequestId: z.string().uuid().nullable(),
  quotationId: z.string().uuid().nullable(),
  quotationCode: z.string().nullable(),
  serviceId: z.string().uuid(),
  serviceCode: z.string(),
  serviceName: z.string(),
  organizationId: z.string().uuid().nullable(),
  organizationName: z.string().nullable(),
  assignedTechnicianId: z.string().uuid().nullable(),
  assignedTechnicianCode: z.string().nullable(),
  assignedTechnicianName: z.string().nullable(),
  currency: z.literal('INR'),
  quotedTotalInr: z.string(),
  approvedExtraInr: z.string(),
  finalTotalInr: z.string(),
  scheduledDateIst: IstDateSchema,
  scheduledStartLocal: LocalTimeSchema,
  scheduledEndLocal: LocalTimeSchema,
  scheduledStartAt: z.string(),
  scheduledEndAt: z.string(),
  serviceTimezone: z.string(),
  pincodeSnapshot: z.string(),
  citySnapshot: z.string(),
  streetLineSnapshot: z.string(),
  checkinOtpLast4: z.string().nullable(),
  acceptanceDeadlineAt: z.string().nullable(),
  completionSummary: z.string().nullable(),
  completionSubmittedAt: z.string().nullable(),
  completedAt: z.string().nullable(),
  cancelledAt: z.string().nullable(),
  events: z.array(BookingEventDtoSchema),
  rescheduleRequests: z.array(BookingRescheduleRequestDtoSchema),
  evidence: z.array(ServiceEvidenceDtoSchema),
  changeOrders: z.array(ChangeOrderDtoSchema),
  warranty: BookingWarrantySnapshotDtoSchema.nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type BookingDto = z.infer<typeof BookingDtoSchema>;

export const BookingResponseSchema = createSuccessResponseSchema(BookingDtoSchema);
export const BookingsListResponseSchema = createSuccessResponseSchema(
  z.object({ bookings: z.array(BookingDtoSchema) }),
);
export const BookingWarrantyResponseSchema = createSuccessResponseSchema(
  BookingWarrantySnapshotDtoSchema,
);
export const ServiceEvidenceResponseSchema = createSuccessResponseSchema(ServiceEvidenceDtoSchema);
