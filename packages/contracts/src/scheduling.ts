import { z } from 'zod';
import { createSuccessResponseSchema } from './schemas.js';

export const LocalTimeSchema = z
  .string()
  .trim()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Time must use 24-hour HH:mm format');

export const IstDateSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must use YYYY-MM-DD format');

export const WorkingScheduleDaySchema = z.object({
  dayOfWeek: z.number().int().min(0).max(6),
  isEnabled: z.boolean(),
  startTimeLocal: LocalTimeSchema,
  endTimeLocal: LocalTimeSchema,
  breakStartLocal: LocalTimeSchema.nullable().optional(),
  breakEndLocal: LocalTimeSchema.nullable().optional(),
  slotDurationMinutes: z.number().int().min(15).max(240).default(60),
});
export type WorkingScheduleDayDto = z.infer<typeof WorkingScheduleDaySchema>;

export const ReplaceWorkingScheduleRequestSchema = z.object({
  days: z.array(WorkingScheduleDaySchema).min(1).max(7),
});
export type ReplaceWorkingScheduleRequest = z.infer<typeof ReplaceWorkingScheduleRequestSchema>;

export const AvailabilityExceptionTypeSchema = z.enum([
  'HOLIDAY_OFF',
  'PARTIAL_BLOCK',
  'CUSTOM_HOURS',
]);
export type AvailabilityExceptionType = z.infer<typeof AvailabilityExceptionTypeSchema>;

export const CreateAvailabilityExceptionRequestSchema = z.object({
  exceptionDate: IstDateSchema,
  exceptionType: AvailabilityExceptionTypeSchema.default('HOLIDAY_OFF'),
  startTimeLocal: LocalTimeSchema.nullable().optional(),
  endTimeLocal: LocalTimeSchema.nullable().optional(),
  reason: z.string().trim().max(240).nullable().optional(),
});
export type CreateAvailabilityExceptionRequest = z.infer<
  typeof CreateAvailabilityExceptionRequestSchema
>;

export const AvailabilityExceptionDtoSchema = z.object({
  id: z.string().uuid(),
  exceptionDate: IstDateSchema,
  exceptionType: AvailabilityExceptionTypeSchema,
  startTimeLocal: z.string().nullable(),
  endTimeLocal: z.string().nullable(),
  reason: z.string().nullable(),
  serviceTimezone: z.string(),
  createdAt: z.string(),
});
export type AvailabilityExceptionDto = z.infer<typeof AvailabilityExceptionDtoSchema>;

export const TechnicianScheduleStateDtoSchema = z.object({
  technicianId: z.string().uuid(),
  technicianCode: z.string(),
  serviceTimezone: z.string(),
  weekly: z.array(WorkingScheduleDaySchema),
  exceptions: z.array(AvailabilityExceptionDtoSchema),
});
export type TechnicianScheduleStateDto = z.infer<typeof TechnicianScheduleStateDtoSchema>;

export const AvailableSlotDtoSchema = z.object({
  dateIst: IstDateSchema,
  dayOfWeek: z.number().int().min(0).max(6),
  startLocal: LocalTimeSchema,
  endLocal: LocalTimeSchema,
  startAtUtc: z.string(),
  endAtUtc: z.string(),
  serviceTimezone: z.string(),
});
export type AvailableSlotDto = z.infer<typeof AvailableSlotDtoSchema>;

export const TechnicianAvailabilityDtoSchema = z.object({
  technicianCode: z.string(),
  serviceTimezone: z.string(),
  fromDate: IstDateSchema,
  toDate: IstDateSchema,
  slotDurationMinutes: z.number().int(),
  slots: z.array(AvailableSlotDtoSchema),
});
export type TechnicianAvailabilityDto = z.infer<typeof TechnicianAvailabilityDtoSchema>;

export const TechnicianScheduleStateResponseSchema = createSuccessResponseSchema(
  TechnicianScheduleStateDtoSchema,
);
export const AvailabilityExceptionResponseSchema = createSuccessResponseSchema(
  AvailabilityExceptionDtoSchema,
);
export const TechnicianAvailabilityResponseSchema = createSuccessResponseSchema(
  TechnicianAvailabilityDtoSchema,
);
