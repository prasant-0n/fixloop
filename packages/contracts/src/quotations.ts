import { z } from 'zod';
import { MoneyStringSchema } from './catalogue.js';
import { createSuccessResponseSchema } from './schemas.js';

export const QuotationStatusSchema = z.enum([
  'DRAFT',
  'SUBMITTED',
  'ACCEPTED',
  'REJECTED',
  'EXPIRED',
  'SUPERSEDED',
]);
export type QuotationStatus = z.infer<typeof QuotationStatusSchema>;

export const QuotationItemTypeSchema = z.enum(['VISIT_FEE', 'LABOUR', 'PART', 'DIAGNOSTIC']);
export type QuotationItemType = z.infer<typeof QuotationItemTypeSchema>;

export const ChangeOrderStatusSchema = z.enum(['PROPOSED', 'APPROVED', 'REJECTED', 'EXPIRED']);
export type ChangeOrderStatus = z.infer<typeof ChangeOrderStatusSchema>;

export const ChangeOrderItemTypeSchema = z.enum(['LABOUR', 'PART']);
export type ChangeOrderItemType = z.infer<typeof ChangeOrderItemTypeSchema>;

export const QuantityStringSchema = z
  .string()
  .trim()
  .regex(
    /^(?!0+(\.0{1,2})?$)\d+(\.\d{1,2})?$/,
    'Quantity must be a positive decimal (up to 2 decimals)',
  );

export const QuotationLineItemInputSchema = z.object({
  itemType: QuotationItemTypeSchema,
  description: z.string().trim().min(3).max(240),
  quantity: QuantityStringSchema.default('1.00'),
  unitPriceInr: MoneyStringSchema,
});
export type QuotationLineItemInput = z.infer<typeof QuotationLineItemInputSchema>;

export const CreateQuotationRequestSchema = z.object({
  parentQuotationId: z.string().uuid().optional(),
  items: z.array(QuotationLineItemInputSchema).min(1).max(30),
  discountInr: MoneyStringSchema.default('0.00'),
  taxInr: MoneyStringSchema.default('0.00'),
  warrantyDays: z.number().int().min(0).max(365).default(30),
  warrantyTerms: z
    .string()
    .trim()
    .min(5)
    .max(400)
    .default('Standard workmanship warranty covering quoted labour and replaced parts'),
  scopeNotes: z.string().trim().min(8).max(2000),
  validHours: z.number().int().min(1).max(168).default(24),
  validUntil: z.string().datetime().optional(),
  proposedStartAt: z.string().datetime().optional(),
  proposedEndAt: z.string().datetime().optional(),
  submitImmediately: z.boolean().default(true),
});
export type CreateQuotationInput = z.infer<typeof CreateQuotationRequestSchema>;

export const UpdateQuotationRequestSchema = z.object({
  items: z.array(QuotationLineItemInputSchema).min(1).max(30).optional(),
  discountInr: MoneyStringSchema.optional(),
  taxInr: MoneyStringSchema.optional(),
  warrantyDays: z.number().int().min(0).max(365).optional(),
  warrantyTerms: z.string().trim().min(5).max(400).optional(),
  scopeNotes: z.string().trim().min(8).max(2000).optional(),
  validUntil: z.string().datetime().optional(),
});
export type UpdateQuotationInput = z.infer<typeof UpdateQuotationRequestSchema>;

export const RejectQuotationRequestSchema = z.object({
  reason: z.string().trim().min(3).max(300).optional(),
});
export type RejectQuotationInput = z.infer<typeof RejectQuotationRequestSchema>;

export const RequestRevisionRequestSchema = z.object({
  note: z.string().trim().min(5).max(400),
});
export type RequestRevisionInput = z.infer<typeof RequestRevisionRequestSchema>;

export const ChangeOrderLineItemInputSchema = z.object({
  itemType: ChangeOrderItemTypeSchema,
  description: z.string().trim().min(3).max(240),
  quantity: QuantityStringSchema.default('1.00'),
  unitPriceInr: MoneyStringSchema,
});
export type ChangeOrderLineItemInput = z.infer<typeof ChangeOrderLineItemInputSchema>;

export const CreateChangeOrderRequestSchema = z.object({
  bookingId: z.string().uuid().optional(),
  title: z.string().trim().min(5).max(180),
  justification: z.string().trim().min(10).max(1000),
  items: z.array(ChangeOrderLineItemInputSchema).min(1).max(20),
  taxInr: MoneyStringSchema.default('0.00'),
  validHours: z.number().int().min(1).max(72).default(12),
  expiresAt: z.string().datetime().optional(),
});
export type CreateChangeOrderInput = z.infer<typeof CreateChangeOrderRequestSchema>;

export const RespondChangeOrderRequestSchema = z.object({
  decision: z.enum(['APPROVED', 'REJECTED']),
  note: z.string().trim().max(300).optional(),
});
export type RespondChangeOrderInput = z.infer<typeof RespondChangeOrderRequestSchema>;

export const QuotationLineItemDtoSchema = z.object({
  id: z.string().uuid(),
  itemType: QuotationItemTypeSchema,
  description: z.string(),
  quantity: z.string(),
  unitPriceInr: z.string(),
  lineTotalInr: z.string(),
  sortOrder: z.number().int(),
});
export type QuotationLineItemDto = z.infer<typeof QuotationLineItemDtoSchema>;

export const QuotationDtoSchema = z.object({
  id: z.string().uuid(),
  code: z.string(),
  repairRequestId: z.string().uuid(),
  requestCode: z.string(),
  technicianId: z.string().uuid().nullable(),
  technicianCode: z.string().nullable(),
  technicianName: z.string().nullable(),
  organizationId: z.string().uuid().nullable(),
  organizationName: z.string().nullable(),
  createdByUserId: z.string().uuid(),
  parentQuotationId: z.string().uuid().nullable(),
  version: z.number().int(),
  status: QuotationStatusSchema,
  currency: z.literal('INR'),
  visitFeeInr: z.string(),
  labourSubtotalInr: z.string(),
  partsSubtotalInr: z.string(),
  discountInr: z.string(),
  taxInr: z.string(),
  totalInr: z.string(),
  warrantyDays: z.number().int(),
  warrantyTerms: z.string(),
  scopeNotes: z.string(),
  revisionNote: z.string().nullable(),
  decisionReason: z.string().nullable(),
  proposedStartAt: z.string().nullable(),
  proposedEndAt: z.string().nullable(),
  validUntil: z.string(),
  acceptedSnapshot: z.record(z.string(), z.unknown()).nullable(),
  items: z.array(QuotationLineItemDtoSchema),
  submittedAt: z.string().nullable(),
  acceptedAt: z.string().nullable(),
  rejectedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type QuotationDto = z.infer<typeof QuotationDtoSchema>;

export const ChangeOrderItemDtoSchema = z.object({
  id: z.string().uuid(),
  itemType: ChangeOrderItemTypeSchema,
  description: z.string(),
  quantity: z.string(),
  unitPriceInr: z.string(),
  lineTotalInr: z.string(),
  sortOrder: z.number().int(),
});
export type ChangeOrderItemDto = z.infer<typeof ChangeOrderItemDtoSchema>;

export const ChangeOrderDtoSchema = z.object({
  id: z.string().uuid(),
  code: z.string(),
  quotationId: z.string().uuid(),
  quotationCode: z.string(),
  bookingId: z.string().uuid().nullable(),
  repairRequestId: z.string().uuid(),
  proposedByUserId: z.string().uuid(),
  status: ChangeOrderStatusSchema,
  reasonCode: z.string(),
  title: z.string(),
  justification: z.string(),
  currency: z.literal('INR'),
  additionalSubtotalInr: z.string(),
  additionalTaxInr: z.string(),
  additionalTotalInr: z.string(),
  items: z.array(ChangeOrderItemDtoSchema),
  expiresAt: z.string(),
  decisionNote: z.string().nullable(),
  respondedAt: z.string().nullable(),
  createdAt: z.string(),
});
export type ChangeOrderDto = z.infer<typeof ChangeOrderDtoSchema>;

export const QuotationResponseSchema = createSuccessResponseSchema(QuotationDtoSchema);
export const QuotationsListResponseSchema = createSuccessResponseSchema(
  z.object({ quotations: z.array(QuotationDtoSchema) }),
);
export const ChangeOrderResponseSchema = createSuccessResponseSchema(ChangeOrderDtoSchema);
export const ChangeOrdersListResponseSchema = createSuccessResponseSchema(
  z.object({
    changeOrders: z.array(ChangeOrderDtoSchema),
    approvedAdditionalTotalInr: z.string(),
  }),
);
