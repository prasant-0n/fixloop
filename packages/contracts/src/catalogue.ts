import { z } from 'zod';
import { PincodeSchema } from './profiles-orgs-kyc.js';
import { createSuccessResponseSchema } from './schemas.js';

export const MoneyStringSchema = z
  .string()
  .trim()
  .regex(/^(0|[1-9]\d*)(\.\d{1,2})?$/, 'Enter a valid non-negative INR decimal amount');

export const PricingModelSchema = z.enum(['FIXED', 'QUOTE', 'QUOTE_OR_FIXED']);
export type PricingModel = z.infer<typeof PricingModelSchema>;

export const ProviderPricingTypeSchema = z.enum(['FIXED', 'QUOTED']);
export type ProviderPricingType = z.infer<typeof ProviderPricingTypeSchema>;

export const ServiceCategoryDtoSchema = z.object({
  id: z.string().uuid(),
  code: z.string(),
  slug: z.string(),
  name: z.string(),
  description: z.string(),
  sortOrder: z.number().int(),
  isActive: z.boolean(),
  minVisitFeeInr: z.string().nullable(),
  medianSlaMinutes: z.number().int().nullable(),
  serviceCount: z.number().int(),
});
export type ServiceCategoryDto = z.infer<typeof ServiceCategoryDtoSchema>;

export const ServiceDtoSchema = z.object({
  id: z.string().uuid(),
  categoryId: z.string().uuid(),
  categorySlug: z.string(),
  categoryName: z.string(),
  code: z.string(),
  slug: z.string(),
  name: z.string(),
  description: z.string(),
  pricingModel: PricingModelSchema,
  currency: z.literal('INR'),
  defaultVisitFee: z.string(),
  minEstimateInr: z.string(),
  maxEstimateInr: z.string(),
  medianSlaMinutes: z.number().int(),
  defaultWarrantyDays: z.number().int(),
  requiredSkills: z.array(
    z.object({
      skillKey: z.string(),
      skillName: z.string(),
    }),
  ),
  isActive: z.boolean(),
});
export type ServiceDto = z.infer<typeof ServiceDtoSchema>;

export const CreateServiceCategoryRequestSchema = z.object({
  code: z.string().trim().min(2).max(24).toUpperCase(),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(80)
    .regex(/^[a-z0-9-]+$/),
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().min(4).max(500),
  sortOrder: z.number().int().min(0).max(999).default(0),
});
export type CreateServiceCategoryRequest = z.infer<typeof CreateServiceCategoryRequestSchema>;

export const UpdateServiceCategoryRequestSchema =
  CreateServiceCategoryRequestSchema.partial().extend({
    isActive: z.boolean().optional(),
  });
export type UpdateServiceCategoryRequest = z.infer<typeof UpdateServiceCategoryRequestSchema>;

export const CreateServiceRequestSchema = z.object({
  categoryId: z.string().uuid(),
  code: z.string().trim().min(2).max(24).toUpperCase(),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(100)
    .regex(/^[a-z0-9-]+$/),
  name: z.string().trim().min(2).max(160),
  description: z.string().trim().min(4).max(1000),
  pricingModel: PricingModelSchema.default('QUOTE_OR_FIXED'),
  defaultVisitFee: MoneyStringSchema,
  minEstimateInr: MoneyStringSchema,
  maxEstimateInr: MoneyStringSchema,
  medianSlaMinutes: z.number().int().min(15).max(480).default(60),
  defaultWarrantyDays: z.number().int().min(0).max(365).default(30),
  skillKey: z
    .string()
    .trim()
    .min(2)
    .max(80)
    .regex(/^[a-z0-9-]+$/),
  skillName: z.string().trim().min(2).max(120),
});
export type CreateServiceRequest = z.infer<typeof CreateServiceRequestSchema>;

export const UpdateServiceRequestSchema = CreateServiceRequestSchema.partial().extend({
  isActive: z.boolean().optional(),
});
export type UpdateServiceRequest = z.infer<typeof UpdateServiceRequestSchema>;

export const ProviderServiceOfferingDtoSchema = z.object({
  id: z.string().uuid(),
  organizationId: z.string().uuid(),
  serviceId: z.string().uuid(),
  serviceCode: z.string(),
  serviceName: z.string(),
  categorySlug: z.string(),
  categoryName: z.string(),
  pricingType: ProviderPricingTypeSchema,
  currency: z.literal('INR'),
  visitFeeInr: z.string(),
  basePriceInr: z.string().nullable(),
  warrantyDays: z.number().int(),
  isActive: z.boolean(),
});
export type ProviderServiceOfferingDto = z.infer<typeof ProviderServiceOfferingDtoSchema>;

export const UpsertProviderServiceRequestSchema = z.object({
  serviceId: z.string().uuid(),
  pricingType: ProviderPricingTypeSchema,
  visitFeeInr: MoneyStringSchema,
  basePriceInr: MoneyStringSchema.optional().nullable(),
  warrantyDays: z.number().int().min(0).max(365).default(30),
  isActive: z.boolean().default(true),
});
export type UpsertProviderServiceRequest = z.infer<typeof UpsertProviderServiceRequestSchema>;

export const PinCoverageSummaryDtoSchema = z.object({
  pincode: PincodeSchema,
  isServiceable: z.boolean(),
  city: z.string().nullable(),
  verifiedTechniciansCount: z.number().int().min(0),
  verifiedOrganizationsCount: z.number().int().min(0),
  availableCategories: z.array(
    z.object({
      slug: z.string(),
      code: z.string(),
      name: z.string(),
      minVisitFeeInr: z.string().nullable(),
      medianSlaMinutes: z.number().int().nullable(),
    }),
  ),
});
export type PinCoverageSummaryDto = z.infer<typeof PinCoverageSummaryDtoSchema>;

export const PublicTechnicianProfileDtoSchema = z.object({
  code: z.string(),
  displayName: z.string(),
  headline: z.string().nullable(),
  yearsExperience: z.number().int().min(0),
  primaryCity: z.string(),
  organizationCode: z.string().nullable(),
  organizationName: z.string().nullable(),
  kycStatus: z.literal('APPROVED'),
  skills: z.array(
    z.object({
      skillKey: z.string(),
      skillName: z.string(),
    }),
  ),
  servicePincodes: z.array(z.string()),
  defaultWarrantyDays: z.number().int(),
  isAvailableForDispatch: z.boolean(),
});
export type PublicTechnicianProfileDto = z.infer<typeof PublicTechnicianProfileDtoSchema>;

// Response envelopes
export const ServiceCategoriesListResponseSchema = createSuccessResponseSchema(
  z.object({ categories: z.array(ServiceCategoryDtoSchema) }),
);
export const ServiceCategoryResponseSchema = createSuccessResponseSchema(ServiceCategoryDtoSchema);
export const ServicesListResponseSchema = createSuccessResponseSchema(
  z.object({ services: z.array(ServiceDtoSchema) }),
);
export const ServiceResponseSchema = createSuccessResponseSchema(ServiceDtoSchema);
export const ProviderServicesListResponseSchema = createSuccessResponseSchema(
  z.object({ offerings: z.array(ProviderServiceOfferingDtoSchema) }),
);
export const ProviderServiceResponseSchema = createSuccessResponseSchema(
  ProviderServiceOfferingDtoSchema,
);
export const PinCoverageResponseSchema = createSuccessResponseSchema(PinCoverageSummaryDtoSchema);
export const PublicTechnicianProfileResponseSchema = createSuccessResponseSchema(
  PublicTechnicianProfileDtoSchema,
);
export const PublicTechniciansListResponseSchema = createSuccessResponseSchema(
  z.object({ technicians: z.array(PublicTechnicianProfileDtoSchema) }),
);
