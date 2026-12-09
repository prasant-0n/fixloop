import { z } from 'zod';
import { AuthUserDtoSchema, IndianPhoneSchema } from './iam.js';
import { createSuccessResponseSchema } from './schemas.js';

export const PincodeSchema = z
  .string()
  .trim()
  .regex(/^[1-9][0-9]{5}$/, 'Enter a valid 6-digit Indian PIN code');

export const GstinSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/, 'Enter a valid 15-character GSTIN');

export const PanSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{5}[0-9]{4}[A-Z]$/, 'Enter a valid 10-character PAN');

export const KycStatusSchema = z.enum([
  'DRAFT',
  'PENDING',
  'APPROVED',
  'RESUBMIT_REQUIRED',
  'REJECTED',
]);
export type KycStatus = z.infer<typeof KycStatusSchema>;

export const DocumentStatusSchema = z.enum([
  'PENDING',
  'APPROVED',
  'RESUBMIT_REQUIRED',
  'REJECTED',
]);
export type DocumentStatus = z.infer<typeof DocumentStatusSchema>;

export const TechDocumentTypeSchema = z.enum(['GOVT_ID', 'TRADE_CERT', 'BANK_PROOF']);
export type TechDocumentType = z.infer<typeof TechDocumentTypeSchema>;

export const OrgDocumentTypeSchema = z.enum([
  'GST_CERTIFICATE',
  'TRADE_LICENSE',
  'CANCELLED_CHEQUE',
  'INSURANCE_POLICY',
]);
export type OrgDocumentType = z.infer<typeof OrgDocumentTypeSchema>;

export const OrgMemberRoleSchema = z.enum(['OWNER', 'MANAGER', 'TECHNICIAN']);
export type OrgMemberRole = z.infer<typeof OrgMemberRoleSchema>;

export const InvitationStatusSchema = z.enum(['PENDING', 'ACCEPTED', 'REVOKED', 'EXPIRED']);
export type InvitationStatus = z.infer<typeof InvitationStatusSchema>;

export const KycDecisionSchema = z.enum(['APPROVED', 'RESUBMIT_REQUIRED', 'REJECTED']);
export type KycDecision = z.infer<typeof KycDecisionSchema>;

// Customer Profile & Addresses
export const CustomerProfileDtoSchema = z.object({
  userId: z.string().uuid(),
  email: z.string().email(),
  phone: z.string().nullable(),
  fullName: z.string(),
  preferredLanguage: z.string(),
  updatedAt: z.string(),
});
export type CustomerProfileDto = z.infer<typeof CustomerProfileDtoSchema>;

export const UpdateCustomerProfileRequestSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  preferredLanguage: z.enum(['en-IN', 'hi-IN', 'kn-IN']).default('en-IN'),
});
export type UpdateCustomerProfileRequest = z.infer<typeof UpdateCustomerProfileRequestSchema>;

export const UserAddressDtoSchema = z.object({
  id: z.string().uuid(),
  userId: z.string().uuid(),
  label: z.string(),
  streetLine1: z.string(),
  landmark: z.string().nullable(),
  city: z.string(),
  state: z.string(),
  pincode: PincodeSchema,
  isDefault: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type UserAddressDto = z.infer<typeof UserAddressDtoSchema>;

export const CreateAddressRequestSchema = z.object({
  label: z.string().trim().min(2).max(80),
  streetLine1: z.string().trim().min(5).max(200),
  landmark: z.string().trim().max(120).optional().nullable(),
  city: z.string().trim().min(2).max(80).default('Bengaluru'),
  state: z.string().trim().min(2).max(80).default('Karnataka'),
  pincode: PincodeSchema,
  isDefault: z.boolean().default(false),
});
export type CreateAddressRequest = z.infer<typeof CreateAddressRequestSchema>;

export const UpdateAddressRequestSchema = CreateAddressRequestSchema.partial();
export type UpdateAddressRequest = z.infer<typeof UpdateAddressRequestSchema>;

// Private File Metadata
export const FileObjectDtoSchema = z.object({
  id: z.string().uuid(),
  originalFilename: z.string(),
  mimeType: z.string(),
  byteSize: z.number().int().positive(),
  sha256: z.string(),
  accessScope: z.string(),
  downloadPath: z.string(),
  createdAt: z.string(),
});
export type FileObjectDto = z.infer<typeof FileObjectDtoSchema>;

// Organizations, Staff & Invitations
export const OrganizationDocumentDtoSchema = z.object({
  id: z.string().uuid(),
  fileId: z.string().uuid(),
  documentType: OrgDocumentTypeSchema,
  status: DocumentStatusSchema,
  reviewerNote: z.string().nullable(),
  originalFilename: z.string(),
  mimeType: z.string(),
  byteSize: z.number().int().positive(),
  downloadPath: z.string(),
  createdAt: z.string(),
});
export type OrganizationDocumentDto = z.infer<typeof OrganizationDocumentDtoSchema>;

export const OrganizationDtoSchema = z.object({
  id: z.string().uuid(),
  code: z.string(),
  legalName: z.string(),
  tradeName: z.string().nullable(),
  gstin: z.string().nullable(),
  panMasked: z.string().nullable(),
  primaryCity: z.string(),
  supportPhone: z.string().nullable(),
  kycStatus: KycStatusSchema,
  kycReasonCode: z.string().nullable(),
  kycReviewNotes: z.string().nullable(),
  kycReviewedAt: z.string().nullable(),
  servicePincodes: z.array(z.string()),
  documents: z.array(OrganizationDocumentDtoSchema).optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type OrganizationDto = z.infer<typeof OrganizationDtoSchema>;

export const CreateOrganizationRequestSchema = z.object({
  legalName: z.string().trim().min(3).max(160),
  tradeName: z.string().trim().min(2).max(160).optional().nullable(),
  gstin: GstinSchema.optional().nullable(),
  pan: PanSchema.optional().nullable(),
  primaryCity: z.string().trim().min(2).max(80).default('Bengaluru'),
  supportPhone: IndianPhoneSchema.optional().nullable(),
});
export type CreateOrganizationRequest = z.infer<typeof CreateOrganizationRequestSchema>;

export const UpdateOrganizationRequestSchema = CreateOrganizationRequestSchema.partial();
export type UpdateOrganizationRequest = z.infer<typeof UpdateOrganizationRequestSchema>;

export const UpdateProviderServiceAreasRequestSchema = z.object({
  pincodes: z.array(PincodeSchema).min(1).max(100),
  city: z.string().trim().min(2).max(80).default('Bengaluru'),
});
export type UpdateProviderServiceAreasRequest = z.infer<
  typeof UpdateProviderServiceAreasRequestSchema
>;

export const OrganizationMemberDtoSchema = z.object({
  id: z.string().uuid(),
  organizationId: z.string().uuid(),
  userId: z.string().uuid(),
  fullName: z.string(),
  email: z.string().email(),
  phone: z.string().nullable(),
  memberRole: OrgMemberRoleSchema,
  status: z.enum(['ACTIVE', 'REMOVED']),
  technicianCode: z.string().nullable(),
  technicianKycStatus: KycStatusSchema.nullable(),
  servicePincodes: z.array(z.string()),
  joinedAt: z.string(),
});
export type OrganizationMemberDto = z.infer<typeof OrganizationMemberDtoSchema>;

export const OrganizationInvitationDtoSchema = z.object({
  id: z.string().uuid(),
  organizationId: z.string().uuid(),
  email: z.string().email(),
  memberRole: OrgMemberRoleSchema,
  status: InvitationStatusSchema,
  expiresAt: z.string(),
  createdAt: z.string(),
});
export type OrganizationInvitationDto = z.infer<typeof OrganizationInvitationDtoSchema>;

export const CreateOrganizationInvitationRequestSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(255),
  memberRole: z.enum(['MANAGER', 'TECHNICIAN']).default('TECHNICIAN'),
});
export type CreateOrganizationInvitationRequest = z.infer<
  typeof CreateOrganizationInvitationRequestSchema
>;

export const InvitationPreviewDtoSchema = z.object({
  organizationName: z.string(),
  organizationCode: z.string(),
  emailMasked: z.string(),
  memberRole: OrgMemberRoleSchema,
  status: InvitationStatusSchema,
  expiresAt: z.string(),
});
export type InvitationPreviewDto = z.infer<typeof InvitationPreviewDtoSchema>;

export const AcceptInvitationRequestSchema = z.object({
  token: z.string().min(16).max(256),
});
export type AcceptInvitationRequest = z.infer<typeof AcceptInvitationRequestSchema>;

// Technician Profiles, Skills, Service Areas & KYC
export const TechnicianDocumentDtoSchema = z.object({
  id: z.string().uuid(),
  fileId: z.string().uuid(),
  documentType: TechDocumentTypeSchema,
  status: DocumentStatusSchema,
  reviewerNote: z.string().nullable(),
  originalFilename: z.string(),
  mimeType: z.string(),
  byteSize: z.number().int().positive(),
  downloadPath: z.string(),
  createdAt: z.string(),
});
export type TechnicianDocumentDto = z.infer<typeof TechnicianDocumentDtoSchema>;

export const TechnicianVerificationReviewDtoSchema = z.object({
  id: z.string().uuid(),
  decision: KycDecisionSchema,
  reasonCode: z.string().nullable(),
  notes: z.string(),
  createdAt: z.string(),
});
export type TechnicianVerificationReviewDto = z.infer<typeof TechnicianVerificationReviewDtoSchema>;

export const TechnicianSkillDtoSchema = z.object({
  skillKey: z.string(),
  skillName: z.string(),
});
export type TechnicianSkillDto = z.infer<typeof TechnicianSkillDtoSchema>;

export const TechnicianProfileDtoSchema = z.object({
  id: z.string().uuid(),
  userId: z.string().uuid(),
  code: z.string(),
  primaryOrganizationId: z.string().uuid().nullable(),
  displayName: z.string(),
  headline: z.string().nullable(),
  yearsExperience: z.number().int().min(0),
  primaryCity: z.string(),
  panMasked: z.string().nullable(),
  kycStatus: KycStatusSchema,
  kycReasonCode: z.string().nullable(),
  kycReviewNotes: z.string().nullable(),
  kycSubmittedAt: z.string().nullable(),
  kycReviewedAt: z.string().nullable(),
  isAvailableForDispatch: z.boolean(),
  skills: z.array(TechnicianSkillDtoSchema),
  servicePincodes: z.array(z.string()),
  documents: z.array(TechnicianDocumentDtoSchema),
  reviews: z.array(TechnicianVerificationReviewDtoSchema),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type TechnicianProfileDto = z.infer<typeof TechnicianProfileDtoSchema>;

export const UpdateTechnicianProfileRequestSchema = z.object({
  displayName: z.string().trim().min(2).max(120),
  headline: z.string().trim().max(180).optional().nullable(),
  yearsExperience: z.number().int().min(0).max(60).default(1),
  primaryCity: z.string().trim().min(2).max(80).default('Bengaluru'),
  pan: PanSchema.optional().nullable(),
});
export type UpdateTechnicianProfileRequest = z.infer<typeof UpdateTechnicianProfileRequestSchema>;

export const ReplaceTechnicianSkillsRequestSchema = z.object({
  skills: z
    .array(
      z.object({
        skillKey: z
          .string()
          .trim()
          .min(2)
          .max(80)
          .regex(/^[a-z0-9-]+$/),
        skillName: z.string().trim().min(2).max(120),
      }),
    )
    .min(1)
    .max(30),
});
export type ReplaceTechnicianSkillsRequest = z.infer<typeof ReplaceTechnicianSkillsRequestSchema>;

export const ReplaceTechnicianServiceAreasRequestSchema = z.object({
  pincodes: z.array(PincodeSchema).min(1).max(100),
});
export type ReplaceTechnicianServiceAreasRequest = z.infer<
  typeof ReplaceTechnicianServiceAreasRequestSchema
>;

// Admin KYC Queue & Decisions
export const AdminKycQueueItemDtoSchema = z.object({
  entityType: z.enum(['TECHNICIAN', 'ORGANIZATION']),
  entityId: z.string().uuid(),
  code: z.string(),
  entityName: z.string(),
  cityPins: z.string(),
  taxOrIdentityRef: z.string(),
  panMasked: z.string().nullable(),
  kycStatus: KycStatusSchema,
  reasonCode: z.string().nullable(),
  reviewNotes: z.string().nullable(),
  submittedAt: z.string().nullable(),
  documents: z.array(
    z.object({
      id: z.string().uuid(),
      fileId: z.string().uuid(),
      documentType: z.string(),
      status: DocumentStatusSchema,
      originalFilename: z.string(),
      downloadPath: z.string(),
      reviewerNote: z.string().nullable(),
    }),
  ),
});
export type AdminKycQueueItemDto = z.infer<typeof AdminKycQueueItemDtoSchema>;

export const KycDecisionRequestSchema = z.object({
  decision: KycDecisionSchema,
  reasonCode: z.string().trim().min(2).max(64).optional(),
  notes: z.string().trim().min(5, 'Mandatory review note required (min 5 chars)').max(1000),
  documentDecisions: z
    .array(
      z.object({
        documentId: z.string().uuid(),
        status: DocumentStatusSchema,
        reviewerNote: z.string().trim().max(500).optional(),
      }),
    )
    .optional(),
});
export type KycDecisionRequest = z.infer<typeof KycDecisionRequestSchema>;

export const AdminUserRowDtoSchema = AuthUserDtoSchema.extend({
  primaryOrganizationCode: z.string().nullable(),
  technicianCode: z.string().nullable(),
  createdAt: z.string(),
});
export type AdminUserRowDto = z.infer<typeof AdminUserRowDtoSchema>;

// Response Envelopes
export const CustomerProfileResponseSchema = createSuccessResponseSchema(CustomerProfileDtoSchema);
export const UserAddressResponseSchema = createSuccessResponseSchema(UserAddressDtoSchema);
export const UserAddressesListResponseSchema = createSuccessResponseSchema(
  z.object({ addresses: z.array(UserAddressDtoSchema) }),
);

export const OrganizationResponseSchema = createSuccessResponseSchema(OrganizationDtoSchema);
export const OrganizationsListResponseSchema = createSuccessResponseSchema(
  z.object({ organizations: z.array(OrganizationDtoSchema) }),
);
export const OrganizationStaffResponseSchema = createSuccessResponseSchema(
  z.object({
    organization: OrganizationDtoSchema,
    members: z.array(OrganizationMemberDtoSchema),
    invitations: z.array(OrganizationInvitationDtoSchema),
  }),
);
export const OrganizationInvitationResponseSchema = createSuccessResponseSchema(
  OrganizationInvitationDtoSchema,
);
export const InvitationPreviewResponseSchema = createSuccessResponseSchema(
  InvitationPreviewDtoSchema,
);
export const OrganizationDocumentResponseSchema = createSuccessResponseSchema(
  OrganizationDocumentDtoSchema,
);

export const TechnicianProfileResponseSchema = createSuccessResponseSchema(
  TechnicianProfileDtoSchema,
);
export const TechnicianDocumentResponseSchema = createSuccessResponseSchema(
  TechnicianDocumentDtoSchema,
);

export const AdminKycQueueResponseSchema = createSuccessResponseSchema(
  z.object({ items: z.array(AdminKycQueueItemDtoSchema) }),
);
export const AdminUsersListResponseSchema = createSuccessResponseSchema(
  z.object({ users: z.array(AdminUserRowDtoSchema) }),
);
