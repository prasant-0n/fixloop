import { z } from 'zod';
import { extendZodWithOpenApi } from '@asteasolutions/zod-to-openapi';

extendZodWithOpenApi(z);

export const ErrorCodeSchema = z.enum([
  'VALIDATION_ERROR',
  'UNAUTHENTICATED',
  'TOKEN_EXPIRED',
  'TOKEN_REUSE_DETECTED',
  'FORBIDDEN_RESOURCE',
  'TENANT_SCOPE_VIOLATION',
  'TECHNICIAN_NOT_VERIFIED',
  'RESOURCE_NOT_FOUND',
  'INVALID_STATE_TRANSITION',
  'BOOKING_SLOT_CONFLICT',
  'QUOTATION_IMMUTABLE',
  'IDEMPOTENCY_CONFLICT',
  'IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_PAYLOAD',
  'CONCURRENT_REQUEST_IN_FLIGHT',
  'OPTIMISTIC_LOCK_CONFLICT',
  'UNSUPPORTED_MEDIA_TYPE',
  'SERVICE_AREA_UNSUPPORTED',
  'QUOTATION_EXPIRED',
  'CHANGE_ORDER_EXPIRED',
  'BOOKING_NOT_ELIGIBLE_FOR_REVIEW',
  'RATE_LIMIT_EXCEEDED',
  'DEPENDENCY_UNAVAILABLE',
  'INTERNAL_ERROR',
]);

export type ErrorCode = z.infer<typeof ErrorCodeSchema>;

export const ResponseMetaSchema = z.object({
  requestId: z.string(),
});

export const PaginationMetaSchema = z.object({
  page: z.number().int().min(1),
  limit: z.number().int().min(1).max(100),
  total: z.number().int().min(0),
  totalPages: z.number().int().min(0),
});

export function createSuccessResponseSchema<TData extends z.ZodTypeAny>(dataSchema: TData) {
  return z.object({
    success: z.literal(true),
    message: z.string(),
    data: dataSchema,
    meta: ResponseMetaSchema.extend({
      pagination: PaginationMetaSchema.optional(),
    }),
  });
}

export const ApiErrorResponseSchema = z.object({
  success: z.literal(false),
  error: z.object({
    code: ErrorCodeSchema,
    message: z.string(),
    details: z.unknown().optional(),
  }),
  meta: ResponseMetaSchema,
});

export type ApiErrorResponse = z.infer<typeof ApiErrorResponseSchema>;

export const HealthLiveDataSchema = z.object({
  status: z.literal('ok'),
  service: z.string(),
  timestamp: z.string(),
});

export const HealthReadyDataSchema = z.object({
  status: z.enum(['ready', 'degraded']),
  checks: z.object({
    postgres: z.enum(['up', 'down']),
    valkey: z.enum(['up', 'down']),
  }),
  timestamp: z.string(),
});

export const HealthLiveResponseSchema = createSuccessResponseSchema(HealthLiveDataSchema);
export const HealthReadyResponseSchema = createSuccessResponseSchema(HealthReadyDataSchema);

export const DomainEventEnvelopeSchema = z.object({
  eventId: z.string().uuid(),
  eventName: z.string().min(1),
  eventVersion: z.number().int().positive(),
  aggregateType: z.string().min(1),
  aggregateId: z.string().uuid(),
  occurredAt: z.string().datetime(),
  actorId: z.string().uuid().nullable(),
  correlationId: z.string().uuid(),
  causationId: z.string().uuid().nullable(),
  payload: z.record(z.string(), z.unknown()),
});

export type DomainEventEnvelope = z.infer<typeof DomainEventEnvelopeSchema>;
