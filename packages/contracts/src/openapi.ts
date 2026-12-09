import { OpenAPIRegistry, OpenApiGeneratorV31 } from '@asteasolutions/zod-to-openapi';
import { z } from 'zod';
import {
  ApiErrorResponseSchema,
  HealthLiveResponseSchema,
  HealthReadyResponseSchema,
} from './schemas.js';
import {
  AssignRoleRequestSchema,
  AuthMeResponseSchema,
  AuthSessionsResponseSchema,
  AuthTokenResponseSchema,
  ConfirmPhoneOtpRequestSchema,
  ForgotPasswordRequestSchema,
  LoginRequestSchema,
  MessageAckResponseSchema,
  RegisterRequestSchema,
  RegisterResponseSchema,
  ResetPasswordRequestSchema,
  SendPhoneOtpRequestSchema,
  UpdateUserStatusRequestSchema,
  VerifyEmailRequestSchema,
} from './iam.js';
import {
  AcceptInvitationRequestSchema,
  AdminKycQueueResponseSchema,
  AdminUsersListResponseSchema,
  CreateAddressRequestSchema,
  CreateOrganizationInvitationRequestSchema,
  CreateOrganizationRequestSchema,
  CustomerProfileResponseSchema,
  InvitationPreviewResponseSchema,
  KycDecisionRequestSchema,
  OrganizationDocumentResponseSchema,
  OrganizationInvitationResponseSchema,
  OrganizationResponseSchema,
  OrganizationsListResponseSchema,
  OrganizationStaffResponseSchema,
  PincodeSchema,
  ReplaceTechnicianServiceAreasRequestSchema,
  ReplaceTechnicianSkillsRequestSchema,
  TechnicianDocumentResponseSchema,
  TechnicianProfileResponseSchema,
  UpdateAddressRequestSchema,
  UpdateCustomerProfileRequestSchema,
  UpdateOrganizationRequestSchema,
  UpdateProviderServiceAreasRequestSchema,
  UpdateTechnicianProfileRequestSchema,
  UserAddressResponseSchema,
  UserAddressesListResponseSchema,
} from './profiles-orgs-kyc.js';
import {
  CreateServiceCategoryRequestSchema,
  CreateServiceRequestSchema,
  PinCoverageResponseSchema,
  ProviderServiceResponseSchema,
  ProviderServicesListResponseSchema,
  PublicTechnicianProfileResponseSchema,
  PublicTechniciansListResponseSchema,
  ServiceCategoriesListResponseSchema,
  ServiceCategoryResponseSchema,
  ServiceResponseSchema,
  ServicesListResponseSchema,
  UpdateServiceCategoryRequestSchema,
  UpdateServiceRequestSchema,
  UpsertProviderServiceRequestSchema,
} from './catalogue.js';
import {
  AvailabilityExceptionResponseSchema,
  CreateAvailabilityExceptionRequestSchema,
  IstDateSchema,
  ReplaceWorkingScheduleRequestSchema,
  TechnicianAvailabilityResponseSchema,
  TechnicianScheduleStateResponseSchema,
} from './scheduling.js';
import {
  CancelRepairRequestSchema,
  CreateRepairRequestSchema,
  DeclineOpportunityRequestSchema,
  RepairRequestAttachmentResponseSchema,
  RepairRequestResponseSchema,
  RepairRequestsListResponseSchema,
  TechnicianOpportunitiesListResponseSchema,
  TechnicianOpportunityResponseSchema,
  UpdateRepairRequestSchema,
} from './requests.js';
import {
  ChangeOrderResponseSchema,
  ChangeOrdersListResponseSchema,
  CreateChangeOrderRequestSchema,
  CreateQuotationRequestSchema,
  QuotationResponseSchema,
  QuotationsListResponseSchema,
  RejectQuotationRequestSchema,
  RequestRevisionRequestSchema,
  RespondChangeOrderRequestSchema,
  UpdateQuotationRequestSchema,
} from './quotations.js';
import {
  AssignTechnicianBookingRequestSchema,
  BookingResponseSchema,
  BookingsListResponseSchema,
  BookingWarrantyResponseSchema,
  CancelBookingRequestSchema,
  CreateBookingRequestSchema,
  CreateRescheduleRequestSchema,
  FailServiceRequestSchema,
  ReportNoShowRequestSchema,
  RespondRescheduleRequestSchema,
  ServiceEvidenceResponseSchema,
  StartBookingJobRequestSchema,
  SubmitCompletionRequestSchema,
} from './bookings.js';
import {
  AccountDeletionResponseSchema,
  DataExportJobResponseSchema,
  DataExportJobsListResponseSchema,
  NotificationPreferencesResponseSchema,
  NotificationResponseSchema,
  NotificationsListResponseSchema,
  RequestAccountDeletionSchema,
  UpdateNotificationPreferencesRequestSchema,
} from './notifications.js';
import {
  AddDisputeMessageRequestSchema,
  AddSupportMessageRequestSchema,
  CreateDisputeRequestSchema,
  CreateReportRequestSchema,
  CreateReviewRequestSchema,
  CreateSupportTicketRequestSchema,
  CreateUserBlockRequestSchema,
  DecideReportRequestSchema,
  DisputeEvidenceResponseSchema,
  DisputeResponseSchema,
  DisputesListResponseSchema,
  ModerateReviewRequestSchema,
  RespondReviewRequestSchema,
  ReviewResponseSchema,
  SupportTicketResponseSchema,
  SupportTicketsListResponseSchema,
  TechnicianReviewsResponseSchema,
  TransitionDisputeRequestSchema,
  UpdateReviewRequestSchema,
  UpdateSupportTicketRequestSchema,
  UserBlockResponseSchema,
  UserBlocksListResponseSchema,
  UserReportResponseSchema,
  UserReportsListResponseSchema,
} from './trust.js';
import {
  AdminDashboardResponseSchema,
  AdminOpsQueuesResponseSchema,
  AuditLogsListResponseSchema,
  DecideFraudFlagRequestSchema,
  FraudFlagResponseSchema,
  FraudFlagsListResponseSchema,
  RetryFailedJobRequestSchema,
  SystemPoliciesListResponseSchema,
  SystemPolicyResponseSchema,
  UpdateSystemPolicyRequestSchema,
} from './admin-ops.js';

export interface OpenApiDocument {
  openapi: string;
  info: {
    title: string;
    version: string;
    description?: string;
  };
  servers?: Array<{ url: string; description?: string }>;
  paths?: Record<string, unknown>;
  components?: Record<string, unknown>;
}

export function buildOpenApiDocument(): OpenApiDocument {
  const registry = new OpenAPIRegistry();

  registry.registerComponent('securitySchemes', 'bearerAuth', {
    type: 'http',
    scheme: 'bearer',
    bearerFormat: 'JWT',
  });

  // Health
  registry.registerPath({
    method: 'get',
    path: '/api/v1/health/live',
    tags: ['Health'],
    summary: 'Liveness probe',
    responses: {
      200: {
        description: 'Service process is alive',
        content: { 'application/json': { schema: HealthLiveResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/v1/health/ready',
    tags: ['Health'],
    summary: 'Readiness probe checking PostgreSQL and Valkey',
    responses: {
      200: {
        description: 'All core dependencies are healthy',
        content: { 'application/json': { schema: HealthReadyResponseSchema } },
      },
      503: {
        description: 'One or more required dependencies are unavailable',
        content: { 'application/json': { schema: ApiErrorResponseSchema } },
      },
    },
  });

  // Auth & IAM
  registry.registerPath({
    method: 'post',
    path: '/api/v1/auth/register',
    tags: ['Auth'],
    summary: 'Register a customer, technician, or provider manager account',
    request: {
      body: { content: { 'application/json': { schema: RegisterRequestSchema } } },
    },
    responses: {
      201: {
        description: 'Account created pending email verification',
        content: { 'application/json': { schema: RegisterResponseSchema } },
      },
      400: {
        description: 'Validation error',
        content: { 'application/json': { schema: ApiErrorResponseSchema } },
      },
      409: {
        description: 'Email or phone already registered',
        content: { 'application/json': { schema: ApiErrorResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/v1/auth/verify-email',
    tags: ['Auth'],
    summary: 'Verify email address using single-use verification token',
    request: {
      body: { content: { 'application/json': { schema: VerifyEmailRequestSchema } } },
    },
    responses: {
      200: {
        description: 'Email verified',
        content: { 'application/json': { schema: MessageAckResponseSchema } },
      },
      400: {
        description: 'Invalid or expired token',
        content: { 'application/json': { schema: ApiErrorResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/v1/auth/login',
    tags: ['Auth'],
    summary: 'Authenticate and obtain short-lived access token + rotating HttpOnly refresh cookie',
    request: {
      body: { content: { 'application/json': { schema: LoginRequestSchema } } },
    },
    responses: {
      200: {
        description: 'Authenticated',
        content: { 'application/json': { schema: AuthTokenResponseSchema } },
      },
      401: {
        description: 'Invalid credentials',
        content: { 'application/json': { schema: ApiErrorResponseSchema } },
      },
      429: {
        description: 'Rate limit exceeded',
        content: { 'application/json': { schema: ApiErrorResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/v1/auth/refresh',
    tags: ['Auth'],
    summary: 'Rotate HttpOnly refresh cookie and issue a fresh access token',
    responses: {
      200: {
        description: 'Session rotated',
        content: { 'application/json': { schema: AuthTokenResponseSchema } },
      },
      401: {
        description: 'Invalid, expired, or reused refresh token',
        content: { 'application/json': { schema: ApiErrorResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/v1/auth/logout',
    tags: ['Auth'],
    summary: 'Revoke current session and clear refresh cookie',
    responses: {
      200: {
        description: 'Logged out',
        content: { 'application/json': { schema: MessageAckResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/v1/auth/logout-all',
    tags: ['Auth'],
    summary: 'Revoke all sessions for the authenticated user',
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: 'All sessions revoked',
        content: { 'application/json': { schema: MessageAckResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/v1/auth/forgot-password',
    tags: ['Auth'],
    summary: 'Request password reset link (uniform response prevents account enumeration)',
    request: {
      body: { content: { 'application/json': { schema: ForgotPasswordRequestSchema } } },
    },
    responses: {
      200: {
        description: 'Reset instructions dispatched if account exists',
        content: { 'application/json': { schema: MessageAckResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/v1/auth/reset-password',
    tags: ['Auth'],
    summary: 'Reset password using single-use reset token and revoke all sessions',
    request: {
      body: { content: { 'application/json': { schema: ResetPasswordRequestSchema } } },
    },
    responses: {
      200: {
        description: 'Password updated',
        content: { 'application/json': { schema: MessageAckResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/v1/auth/verify-phone/send',
    tags: ['Auth'],
    summary: 'Send phone verification OTP using configured SMS adapter (dev logger in MVP)',
    security: [{ bearerAuth: [] }],
    request: {
      body: { content: { 'application/json': { schema: SendPhoneOtpRequestSchema } } },
    },
    responses: {
      200: {
        description: 'OTP dispatched',
        content: { 'application/json': { schema: MessageAckResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/v1/auth/verify-phone/confirm',
    tags: ['Auth'],
    summary: 'Confirm phone verification OTP',
    security: [{ bearerAuth: [] }],
    request: {
      body: { content: { 'application/json': { schema: ConfirmPhoneOtpRequestSchema } } },
    },
    responses: {
      200: {
        description: 'Phone verified',
        content: { 'application/json': { schema: MessageAckResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/v1/auth/me',
    tags: ['Auth'],
    summary: 'Get authenticated user profile, roles, and permissions',
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: 'Authenticated user',
        content: { 'application/json': { schema: AuthMeResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/v1/auth/sessions',
    tags: ['Auth'],
    summary: 'List active sessions for authenticated user',
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: 'Active sessions list',
        content: { 'application/json': { schema: AuthSessionsResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'delete',
    path: '/api/v1/auth/sessions/{sessionId}',
    tags: ['Auth'],
    summary: 'Revoke a specific session owned by the authenticated user',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({ sessionId: z.string().uuid() }),
    },
    responses: {
      200: {
        description: 'Session revoked',
        content: { 'application/json': { schema: MessageAckResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/v1/admin/users/{userId}/roles',
    tags: ['Admin IAM'],
    summary: 'Assign a role to a user (audited; privileged roles require SUPER_ADMIN)',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({ userId: z.string().uuid() }),
      body: { content: { 'application/json': { schema: AssignRoleRequestSchema } } },
    },
    responses: {
      200: {
        description: 'Role assigned',
        content: { 'application/json': { schema: MessageAckResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'patch',
    path: '/api/v1/admin/users/{userId}/status',
    tags: ['Admin IAM'],
    summary: 'Update user account status with mandatory audit reason',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({ userId: z.string().uuid() }),
      body: { content: { 'application/json': { schema: UpdateUserStatusRequestSchema } } },
    },
    responses: {
      200: {
        description: 'Account status updated',
        content: { 'application/json': { schema: MessageAckResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/v1/admin/users',
    tags: ['Admin IAM'],
    summary: 'List platform users with role assignments',
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: 'Users list',
        content: { 'application/json': { schema: AdminUsersListResponseSchema } },
      },
    },
  });

  // Customer Profile & Addresses
  registry.registerPath({
    method: 'get',
    path: '/api/v1/customer/profile',
    tags: ['Customer'],
    summary: 'Get authenticated customer profile',
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: 'Customer profile',
        content: { 'application/json': { schema: CustomerProfileResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'patch',
    path: '/api/v1/customer/profile',
    tags: ['Customer'],
    summary: 'Update authenticated customer profile',
    security: [{ bearerAuth: [] }],
    request: {
      body: { content: { 'application/json': { schema: UpdateCustomerProfileRequestSchema } } },
    },
    responses: {
      200: {
        description: 'Updated profile',
        content: { 'application/json': { schema: CustomerProfileResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/v1/customer/addresses',
    tags: ['Customer'],
    summary: 'List saved service addresses owned by the customer',
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: 'Customer addresses',
        content: { 'application/json': { schema: UserAddressesListResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/v1/customer/addresses',
    tags: ['Customer'],
    summary: 'Create a new saved service address',
    security: [{ bearerAuth: [] }],
    request: {
      body: { content: { 'application/json': { schema: CreateAddressRequestSchema } } },
    },
    responses: {
      201: {
        description: 'Address created',
        content: { 'application/json': { schema: UserAddressResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'patch',
    path: '/api/v1/customer/addresses/{addressId}',
    tags: ['Customer'],
    summary: 'Update a customer-owned service address',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({ addressId: z.string().uuid() }),
      body: { content: { 'application/json': { schema: UpdateAddressRequestSchema } } },
    },
    responses: {
      200: {
        description: 'Address updated',
        content: { 'application/json': { schema: UserAddressResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'delete',
    path: '/api/v1/customer/addresses/{addressId}',
    tags: ['Customer'],
    summary: 'Delete a customer-owned service address',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({ addressId: z.string().uuid() }),
    },
    responses: {
      200: {
        description: 'Address deleted',
        content: { 'application/json': { schema: MessageAckResponseSchema } },
      },
    },
  });

  // Organizations & Invitations
  registry.registerPath({
    method: 'post',
    path: '/api/v1/organizations',
    tags: ['Organizations'],
    summary: 'Create a provider organization and assign creator as OWNER',
    security: [{ bearerAuth: [] }],
    request: {
      body: { content: { 'application/json': { schema: CreateOrganizationRequestSchema } } },
    },
    responses: {
      201: {
        description: 'Organization created',
        content: { 'application/json': { schema: OrganizationResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/v1/organizations/mine',
    tags: ['Organizations'],
    summary: 'List organizations where the actor holds an active membership',
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: 'Actor organizations',
        content: { 'application/json': { schema: OrganizationsListResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/v1/organizations/{orgId}',
    tags: ['Organizations'],
    summary: 'Get organization profile and documents (strict org tenant scoping)',
    security: [{ bearerAuth: [] }],
    request: { params: z.object({ orgId: z.string().uuid() }) },
    responses: {
      200: {
        description: 'Organization details',
        content: { 'application/json': { schema: OrganizationResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'patch',
    path: '/api/v1/organizations/{orgId}',
    tags: ['Organizations'],
    summary: 'Update organization details (re-opens KYC if GSTIN/legalName changed)',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({ orgId: z.string().uuid() }),
      body: { content: { 'application/json': { schema: UpdateOrganizationRequestSchema } } },
    },
    responses: {
      200: {
        description: 'Organization updated',
        content: { 'application/json': { schema: OrganizationResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'put',
    path: '/api/v1/organizations/{orgId}/service-areas',
    tags: ['Organizations'],
    summary: 'Replace serviceable 6-digit PIN areas for an organization',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({ orgId: z.string().uuid() }),
      body: {
        content: { 'application/json': { schema: UpdateProviderServiceAreasRequestSchema } },
      },
    },
    responses: {
      200: {
        description: 'Service areas updated',
        content: { 'application/json': { schema: OrganizationResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/v1/organizations/{orgId}/staff',
    tags: ['Organizations'],
    summary: 'List organization active staff and pending invitations',
    security: [{ bearerAuth: [] }],
    request: { params: z.object({ orgId: z.string().uuid() }) },
    responses: {
      200: {
        description: 'Staff and invitations',
        content: { 'application/json': { schema: OrganizationStaffResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/v1/organizations/{orgId}/invitations',
    tags: ['Organizations'],
    summary: 'Create a single-use hashed invitation and dispatch email',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({ orgId: z.string().uuid() }),
      body: {
        content: { 'application/json': { schema: CreateOrganizationInvitationRequestSchema } },
      },
    },
    responses: {
      201: {
        description: 'Invitation dispatched',
        content: { 'application/json': { schema: OrganizationInvitationResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'delete',
    path: '/api/v1/organizations/{orgId}/invitations/{invitationId}',
    tags: ['Organizations'],
    summary: 'Revoke a pending organization staff invitation',
    security: [{ bearerAuth: [] }],
    request: { params: z.object({ orgId: z.string().uuid(), invitationId: z.string().uuid() }) },
    responses: {
      200: {
        description: 'Invitation revoked',
        content: { 'application/json': { schema: MessageAckResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/v1/organizations/invitations/preview/{token}',
    tags: ['Organizations'],
    summary: 'Preview organization invitation metadata by token',
    request: { params: z.object({ token: z.string().min(16) }) },
    responses: {
      200: {
        description: 'Invitation metadata',
        content: { 'application/json': { schema: InvitationPreviewResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/v1/organizations/invitations/accept',
    tags: ['Organizations'],
    summary: 'Accept a pending single-use organization invitation',
    security: [{ bearerAuth: [] }],
    request: {
      body: { content: { 'application/json': { schema: AcceptInvitationRequestSchema } } },
    },
    responses: {
      200: {
        description: 'Invitation accepted',
        content: { 'application/json': { schema: OrganizationResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/v1/organizations/{orgId}/documents',
    tags: ['Organizations'],
    summary: 'Upload organization KYC verification document (magic-byte validated)',
    security: [{ bearerAuth: [] }],
    request: { params: z.object({ orgId: z.string().uuid() }) },
    responses: {
      201: {
        description: 'Document uploaded',
        content: { 'application/json': { schema: OrganizationDocumentResponseSchema } },
      },
    },
  });

  // Technicians & KYC
  registry.registerPath({
    method: 'get',
    path: '/api/v1/technicians/me',
    tags: ['Technicians'],
    summary: 'Get authenticated technician profile, skills, areas, and KYC documents',
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: 'Technician profile',
        content: { 'application/json': { schema: TechnicianProfileResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'patch',
    path: '/api/v1/technicians/me',
    tags: ['Technicians'],
    summary: 'Create or update authenticated technician profile',
    security: [{ bearerAuth: [] }],
    request: {
      body: { content: { 'application/json': { schema: UpdateTechnicianProfileRequestSchema } } },
    },
    responses: {
      200: {
        description: 'Updated technician profile',
        content: { 'application/json': { schema: TechnicianProfileResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'put',
    path: '/api/v1/technicians/me/skills',
    tags: ['Technicians'],
    summary: 'Replace technician trade skills',
    security: [{ bearerAuth: [] }],
    request: {
      body: { content: { 'application/json': { schema: ReplaceTechnicianSkillsRequestSchema } } },
    },
    responses: {
      200: {
        description: 'Updated technician profile with skills',
        content: { 'application/json': { schema: TechnicianProfileResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'put',
    path: '/api/v1/technicians/me/service-areas',
    tags: ['Technicians'],
    summary: 'Replace technician serviceable 6-digit PIN areas',
    security: [{ bearerAuth: [] }],
    request: {
      body: {
        content: { 'application/json': { schema: ReplaceTechnicianServiceAreasRequestSchema } },
      },
    },
    responses: {
      200: {
        description: 'Updated technician profile with service areas',
        content: { 'application/json': { schema: TechnicianProfileResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/v1/technicians/me/documents',
    tags: ['Technicians'],
    summary: 'Upload technician KYC document (magic-byte validated)',
    security: [{ bearerAuth: [] }],
    responses: {
      201: {
        description: 'Technician document uploaded',
        content: { 'application/json': { schema: TechnicianDocumentResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/v1/technicians/{technicianId}/private',
    tags: ['Technicians'],
    summary: 'Get technician private KYC dossier (strict self or verifier access only)',
    security: [{ bearerAuth: [] }],
    request: { params: z.object({ technicianId: z.string().uuid() }) },
    responses: {
      200: {
        description: 'Private technician dossier',
        content: { 'application/json': { schema: TechnicianProfileResponseSchema } },
      },
    },
  });

  // Private File Download
  registry.registerPath({
    method: 'get',
    path: '/api/v1/files/{fileId}',
    tags: ['Files'],
    summary: 'Download a private verification document (strict owner/org/verifier authorization)',
    security: [{ bearerAuth: [] }],
    request: { params: z.object({ fileId: z.string().uuid() }) },
    responses: {
      200: { description: 'Binary file attachment stream' },
      403: {
        description: 'Forbidden download attempt',
        content: { 'application/json': { schema: ApiErrorResponseSchema } },
      },
    },
  });

  // Admin KYC Queue & Decisions
  registry.registerPath({
    method: 'get',
    path: '/api/v1/admin/verification/queue',
    tags: ['Admin KYC'],
    summary: 'List technician and organization KYC submissions for review',
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: 'KYC review queue',
        content: { 'application/json': { schema: AdminKycQueueResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/v1/admin/verification/technicians/{technicianId}/decision',
    tags: ['Admin KYC'],
    summary: 'Approve, request resubmission, or reject a technician KYC dossier',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({ technicianId: z.string().uuid() }),
      body: { content: { 'application/json': { schema: KycDecisionRequestSchema } } },
    },
    responses: {
      200: {
        description: 'Decision recorded',
        content: { 'application/json': { schema: TechnicianProfileResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/v1/admin/verification/organizations/{orgId}/decision',
    tags: ['Admin KYC'],
    summary: 'Approve, request resubmission, or reject an organization KYC dossier',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({ orgId: z.string().uuid() }),
      body: { content: { 'application/json': { schema: KycDecisionRequestSchema } } },
    },
    responses: {
      200: {
        description: 'Organization decision recorded',
        content: { 'application/json': { schema: OrganizationResponseSchema } },
      },
    },
  });

  // Catalogue, Coverage & Public Discovery
  registry.registerPath({
    method: 'get',
    path: '/api/v1/service-categories',
    tags: ['Catalogue'],
    summary: 'List active service categories (Valkey cached)',
    responses: {
      200: {
        description: 'Service categories',
        content: { 'application/json': { schema: ServiceCategoriesListResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/v1/services',
    tags: ['Catalogue'],
    summary: 'List active repair services with INR baseline ranges (Valkey cached)',
    request: {
      query: z.object({
        categorySlug: z.string().optional(),
      }),
    },
    responses: {
      200: {
        description: 'Services list',
        content: { 'application/json': { schema: ServicesListResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/v1/services/{serviceId}',
    tags: ['Catalogue'],
    summary: 'Get service specification by UUID or slug',
    request: { params: z.object({ serviceId: z.string() }) },
    responses: {
      200: {
        description: 'Service details',
        content: { 'application/json': { schema: ServiceResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/v1/coverage/{pincode}',
    tags: ['Public Discovery'],
    summary: 'Validate 6-digit Indian PIN code coverage and active trade categories',
    request: { params: z.object({ pincode: PincodeSchema }) },
    responses: {
      200: {
        description: 'PIN coverage summary',
        content: { 'application/json': { schema: PinCoverageResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/v1/public/technicians',
    tags: ['Public Discovery'],
    summary: 'List KYC-approved public technician profiles (zero PII)',
    request: {
      query: z.object({
        pincode: PincodeSchema.optional(),
      }),
    },
    responses: {
      200: {
        description: 'Approved public technician profiles',
        content: { 'application/json': { schema: PublicTechniciansListResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/v1/public/technicians/{codeOrId}',
    tags: ['Public Discovery'],
    summary: 'Get a KYC-approved technician public summary with zero PII',
    request: { params: z.object({ codeOrId: z.string() }) },
    responses: {
      200: {
        description: 'Approved public technician summary',
        content: { 'application/json': { schema: PublicTechnicianProfileResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/v1/admin/service-categories',
    tags: ['Admin Catalogue'],
    summary: 'Create a service category and invalidate catalogue cache',
    security: [{ bearerAuth: [] }],
    request: {
      body: { content: { 'application/json': { schema: CreateServiceCategoryRequestSchema } } },
    },
    responses: {
      201: {
        description: 'Category created',
        content: { 'application/json': { schema: ServiceCategoryResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'patch',
    path: '/api/v1/admin/service-categories/{categoryId}',
    tags: ['Admin Catalogue'],
    summary: 'Update a service category',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({ categoryId: z.string().uuid() }),
      body: { content: { 'application/json': { schema: UpdateServiceCategoryRequestSchema } } },
    },
    responses: {
      200: {
        description: 'Category updated',
        content: { 'application/json': { schema: ServiceCategoryResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/v1/admin/services',
    tags: ['Admin Catalogue'],
    summary: 'Create a service offering rule in the catalogue',
    security: [{ bearerAuth: [] }],
    request: {
      body: { content: { 'application/json': { schema: CreateServiceRequestSchema } } },
    },
    responses: {
      201: {
        description: 'Service created',
        content: { 'application/json': { schema: ServiceResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'patch',
    path: '/api/v1/admin/services/{serviceId}',
    tags: ['Admin Catalogue'],
    summary: 'Update a service in the catalogue',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({ serviceId: z.string().uuid() }),
      body: { content: { 'application/json': { schema: UpdateServiceRequestSchema } } },
    },
    responses: {
      200: {
        description: 'Service updated',
        content: { 'application/json': { schema: ServiceResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/v1/organizations/{orgId}/services',
    tags: ['Organizations'],
    summary: 'List organization service offerings and INR pricing',
    security: [{ bearerAuth: [] }],
    request: { params: z.object({ orgId: z.string().uuid() }) },
    responses: {
      200: {
        description: 'Provider offerings',
        content: { 'application/json': { schema: ProviderServicesListResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'put',
    path: '/api/v1/organizations/{orgId}/services',
    tags: ['Organizations'],
    summary: 'Upsert organization service offering with server-side decimal validation',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({ orgId: z.string().uuid() }),
      body: { content: { 'application/json': { schema: UpsertProviderServiceRequestSchema } } },
    },
    responses: {
      200: {
        description: 'Provider offering saved',
        content: { 'application/json': { schema: ProviderServiceResponseSchema } },
      },
    },
  });

  // Availability & Scheduling
  registry.registerPath({
    method: 'get',
    path: '/api/v1/technicians/me/schedule',
    tags: ['Scheduling'],
    summary: 'Get authenticated technician weekly IST schedule and availability exceptions',
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: 'Technician schedule and exceptions',
        content: { 'application/json': { schema: TechnicianScheduleStateResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'put',
    path: '/api/v1/technicians/me/working-schedule',
    tags: ['Scheduling'],
    summary: 'Replace authenticated technician weekly IST working hours and breaks',
    security: [{ bearerAuth: [] }],
    request: {
      body: { content: { 'application/json': { schema: ReplaceWorkingScheduleRequestSchema } } },
    },
    responses: {
      200: {
        description: 'Updated technician schedule state',
        content: { 'application/json': { schema: TechnicianScheduleStateResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/v1/technicians/me/availability-exceptions',
    tags: ['Scheduling'],
    summary: 'Create a holiday, partial block, or custom-hours override in Asia/Kolkata IST',
    security: [{ bearerAuth: [] }],
    request: {
      body: {
        content: { 'application/json': { schema: CreateAvailabilityExceptionRequestSchema } },
      },
    },
    responses: {
      201: {
        description: 'Availability exception created',
        content: { 'application/json': { schema: AvailabilityExceptionResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'delete',
    path: '/api/v1/technicians/me/availability-exceptions/{exceptionId}',
    tags: ['Scheduling'],
    summary: 'Delete an availability exception owned by the authenticated technician',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({ exceptionId: z.string().uuid() }),
    },
    responses: {
      200: {
        description: 'Exception removed',
        content: { 'application/json': { schema: MessageAckResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/v1/technicians/{technicianId}/availability',
    tags: ['Scheduling'],
    summary: 'Compute live Asia/Kolkata IST available booking slots for a verified technician',
    request: {
      params: z.object({ technicianId: z.string() }),
      query: z.object({
        from: IstDateSchema.optional(),
        to: IstDateSchema.optional(),
        slotMinutes: z.string().optional(),
      }),
    },
    responses: {
      200: {
        description: 'Computed available IST slots',
        content: { 'application/json': { schema: TechnicianAvailabilityResponseSchema } },
      },
    },
  });

  // Repair Requests & Deterministic Matching
  registry.registerPath({
    method: 'post',
    path: '/api/v1/repair-requests',
    tags: ['Repair Requests'],
    summary: 'Create a customer repair request (optionally submitting for matching)',
    security: [{ bearerAuth: [] }],
    request: {
      body: { content: { 'application/json': { schema: CreateRepairRequestSchema } } },
    },
    responses: {
      201: {
        description: 'Repair request created',
        content: { 'application/json': { schema: RepairRequestResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/v1/repair-requests',
    tags: ['Repair Requests'],
    summary: 'List repair requests owned by the authenticated customer',
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: 'Owned repair requests',
        content: { 'application/json': { schema: RepairRequestsListResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/v1/repair-requests/{requestId}',
    tags: ['Repair Requests'],
    summary: 'Get a customer-owned repair request by ID',
    security: [{ bearerAuth: [] }],
    request: { params: z.object({ requestId: z.string().uuid() }) },
    responses: {
      200: {
        description: 'Repair request details',
        content: { 'application/json': { schema: RepairRequestResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'patch',
    path: '/api/v1/repair-requests/{requestId}',
    tags: ['Repair Requests'],
    summary: 'Update a DRAFT repair request with optimistic version check',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({ requestId: z.string().uuid() }),
      body: { content: { 'application/json': { schema: UpdateRepairRequestSchema } } },
    },
    responses: {
      200: {
        description: 'Updated repair request',
        content: { 'application/json': { schema: RepairRequestResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/v1/repair-requests/{requestId}/photos',
    tags: ['Repair Requests'],
    summary: 'Attach an EXIF-stripped diagnostic photo (PNG/JPEG/WebP)',
    security: [{ bearerAuth: [] }],
    request: { params: z.object({ requestId: z.string().uuid() }) },
    responses: {
      201: {
        description: 'Diagnostic photo attached',
        content: { 'application/json': { schema: RepairRequestAttachmentResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/v1/repair-requests/{requestId}/submit',
    tags: ['Repair Requests'],
    summary: 'Submit draft repair request and trigger deterministic matching',
    security: [{ bearerAuth: [] }],
    request: { params: z.object({ requestId: z.string().uuid() }) },
    responses: {
      200: {
        description: 'Request submitted and matched',
        content: { 'application/json': { schema: RepairRequestResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/v1/repair-requests/{requestId}/cancel',
    tags: ['Repair Requests'],
    summary: 'Cancel an open repair request',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({ requestId: z.string().uuid() }),
      body: { content: { 'application/json': { schema: CancelRepairRequestSchema } } },
    },
    responses: {
      200: {
        description: 'Repair request cancelled',
        content: { 'application/json': { schema: RepairRequestResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/v1/technicians/me/opportunities',
    tags: ['Technicians'],
    summary: 'List matched repair opportunities with masked residential street addresses',
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: 'Masked opportunities inbox',
        content: { 'application/json': { schema: TechnicianOpportunitiesListResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/v1/technicians/me/opportunities/{candidateId}/decline',
    tags: ['Technicians'],
    summary: 'Decline an offered repair opportunity with a structured reason code',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({ candidateId: z.string().uuid() }),
      body: { content: { 'application/json': { schema: DeclineOpportunityRequestSchema } } },
    },
    responses: {
      200: {
        description: 'Opportunity declined',
        content: { 'application/json': { schema: TechnicianOpportunityResponseSchema } },
      },
    },
  });

  // Phase 7 Quotations & Change Orders
  registry.registerPath({
    method: 'post',
    path: '/api/v1/repair-requests/{requestId}/quotes',
    tags: ['Quotations'],
    summary: 'Create a quotation (draft or submitted) for an offered repair request',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({ requestId: z.string().uuid() }),
      body: { content: { 'application/json': { schema: CreateQuotationRequestSchema } } },
    },
    responses: {
      201: {
        description: 'Quotation created with server-computed INR decimal totals',
        content: { 'application/json': { schema: QuotationResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/v1/repair-requests/{requestId}/quotations',
    tags: ['Quotations'],
    summary: 'List quotations for a repair request scoped by customer owner or quoting party',
    security: [{ bearerAuth: [] }],
    request: { params: z.object({ requestId: z.string().uuid() }) },
    responses: {
      200: {
        description: 'Quotations comparison list',
        content: { 'application/json': { schema: QuotationsListResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/v1/technicians/me/quotations',
    tags: ['Quotations'],
    summary: 'List quotations authored by the authenticated technician',
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: 'Technician quotations list',
        content: { 'application/json': { schema: QuotationsListResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/v1/quotations/{quotationId}',
    tags: ['Quotations'],
    summary: 'Get a single quotation detail',
    security: [{ bearerAuth: [] }],
    request: { params: z.object({ quotationId: z.string().uuid() }) },
    responses: {
      200: {
        description: 'Quotation detail',
        content: { 'application/json': { schema: QuotationResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'patch',
    path: '/api/v1/quotations/{quotationId}',
    tags: ['Quotations'],
    summary: 'Update a DRAFT quotation (blocked on submitted or accepted quotations)',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({ quotationId: z.string().uuid() }),
      body: { content: { 'application/json': { schema: UpdateQuotationRequestSchema } } },
    },
    responses: {
      200: {
        description: 'Updated draft quotation',
        content: { 'application/json': { schema: QuotationResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/v1/quotations/{quotationId}/submit',
    tags: ['Quotations'],
    summary: 'Submit a DRAFT quotation to the customer',
    security: [{ bearerAuth: [] }],
    request: { params: z.object({ quotationId: z.string().uuid() }) },
    responses: {
      200: {
        description: 'Quotation submitted',
        content: { 'application/json': { schema: QuotationResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/v1/quotations/{quotationId}/accept',
    tags: ['Quotations'],
    summary: 'Accept a submitted quotation atomically with Idempotency-Key and immutable snapshot',
    security: [{ bearerAuth: [] }],
    request: { params: z.object({ quotationId: z.string().uuid() }) },
    responses: {
      200: {
        description: 'Quotation accepted and immutable snapshot frozen',
        content: { 'application/json': { schema: QuotationResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/v1/quotations/{quotationId}/reject',
    tags: ['Quotations'],
    summary: 'Reject a submitted quotation',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({ quotationId: z.string().uuid() }),
      body: { content: { 'application/json': { schema: RejectQuotationRequestSchema } } },
    },
    responses: {
      200: {
        description: 'Quotation rejected',
        content: { 'application/json': { schema: QuotationResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/v1/quotations/{quotationId}/request-revision',
    tags: ['Quotations'],
    summary: 'Request a customer revision on a submitted quotation',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({ quotationId: z.string().uuid() }),
      body: { content: { 'application/json': { schema: RequestRevisionRequestSchema } } },
    },
    responses: {
      200: {
        description: 'Quotation marked superseded for revision',
        content: { 'application/json': { schema: QuotationResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/v1/quotations/{quotationId}/change-orders',
    tags: ['Change Orders'],
    summary: 'Propose an itemized post-acceptance change order for explicit customer approval',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({ quotationId: z.string().uuid() }),
      body: { content: { 'application/json': { schema: CreateChangeOrderRequestSchema } } },
    },
    responses: {
      201: {
        description: 'Change order proposed',
        content: { 'application/json': { schema: ChangeOrderResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/v1/quotations/{quotationId}/change-orders',
    tags: ['Change Orders'],
    summary: 'List change orders linked to an accepted quotation',
    security: [{ bearerAuth: [] }],
    request: { params: z.object({ quotationId: z.string().uuid() }) },
    responses: {
      200: {
        description: 'Change orders and approved additional INR total',
        content: { 'application/json': { schema: ChangeOrdersListResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/v1/change-orders/{changeOrderId}/respond',
    tags: ['Change Orders'],
    summary: 'Approve or reject a proposed change order (customer owner only)',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({ changeOrderId: z.string().uuid() }),
      body: { content: { 'application/json': { schema: RespondChangeOrderRequestSchema } } },
    },
    responses: {
      200: {
        description: 'Change order decision recorded',
        content: { 'application/json': { schema: ChangeOrderResponseSchema } },
      },
    },
  });

  // Phase 8 Bookings & Job Execution
  registry.registerPath({
    method: 'post',
    path: '/api/v1/bookings',
    tags: ['Bookings'],
    summary: 'Create a unified booking (Quote-Led or Fixed-Price) with Idempotency-Key',
    security: [{ bearerAuth: [] }],
    request: {
      body: { content: { 'application/json': { schema: CreateBookingRequestSchema } } },
    },
    responses: {
      201: {
        description: 'Booking created',
        content: { 'application/json': { schema: BookingResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/v1/bookings',
    tags: ['Bookings'],
    summary: 'List bookings visible to the authenticated actor',
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: 'Scoped bookings list',
        content: { 'application/json': { schema: BookingsListResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/v1/bookings/{bookingId}',
    tags: ['Bookings'],
    summary: 'Get a single booking dossier with events, evidence, change orders, and warranty',
    security: [{ bearerAuth: [] }],
    request: { params: z.object({ bookingId: z.string().uuid() }) },
    responses: {
      200: {
        description: 'Booking dossier',
        content: { 'application/json': { schema: BookingResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/v1/bookings/{bookingId}/accept',
    tags: ['Bookings'],
    summary: 'Atomically accept an unassigned PENDING_ACCEPTANCE booking (btree_gist locked)',
    security: [{ bearerAuth: [] }],
    request: { params: z.object({ bookingId: z.string().uuid() }) },
    responses: {
      200: {
        description: 'Booking confirmed for technician',
        content: { 'application/json': { schema: BookingResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/v1/bookings/{bookingId}/assign-technician',
    tags: ['Bookings'],
    summary: 'Provider manager assigns an eligible staff technician atomically',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({ bookingId: z.string().uuid() }),
      body: {
        content: { 'application/json': { schema: AssignTechnicianBookingRequestSchema } },
      },
    },
    responses: {
      200: {
        description: 'Technician assigned and booking confirmed',
        content: { 'application/json': { schema: BookingResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/v1/bookings/{bookingId}/reschedule-requests',
    tags: ['Bookings'],
    summary: 'Propose a mutual reschedule slot in Asia/Kolkata',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({ bookingId: z.string().uuid() }),
      body: { content: { 'application/json': { schema: CreateRescheduleRequestSchema } } },
    },
    responses: {
      201: {
        description: 'Reschedule request created',
        content: { 'application/json': { schema: BookingResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/v1/reschedule-requests/{rescheduleId}/respond',
    tags: ['Bookings'],
    summary: 'Approve or reject a reschedule request with atomic btree_gist slot re-lock',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({ rescheduleId: z.string().uuid() }),
      body: { content: { 'application/json': { schema: RespondRescheduleRequestSchema } } },
    },
    responses: {
      200: {
        description: 'Reschedule decision recorded',
        content: { 'application/json': { schema: BookingResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/v1/bookings/{bookingId}/cancel',
    tags: ['Bookings'],
    summary: 'Cancel a booking (blocked on COMPLETED jobs)',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({ bookingId: z.string().uuid() }),
      body: { content: { 'application/json': { schema: CancelBookingRequestSchema } } },
    },
    responses: {
      200: {
        description: 'Booking cancelled',
        content: { 'application/json': { schema: BookingResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/v1/bookings/{bookingId}/start',
    tags: ['Bookings'],
    summary: 'Verify 4-digit customer check-in OTP and start job execution',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({ bookingId: z.string().uuid() }),
      body: { content: { 'application/json': { schema: StartBookingJobRequestSchema } } },
    },
    responses: {
      200: {
        description: 'Job execution started',
        content: { 'application/json': { schema: BookingResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/v1/bookings/{bookingId}/evidence',
    tags: ['Bookings'],
    summary: 'Upload BEFORE/DURING/AFTER EXIF-stripped service evidence photo',
    security: [{ bearerAuth: [] }],
    request: { params: z.object({ bookingId: z.string().uuid() }) },
    responses: {
      201: {
        description: 'Evidence recorded',
        content: { 'application/json': { schema: ServiceEvidenceResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/v1/bookings/{bookingId}/submit-completion',
    tags: ['Bookings'],
    summary: 'Submit job completion (requires AFTER evidence photo)',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({ bookingId: z.string().uuid() }),
      body: { content: { 'application/json': { schema: SubmitCompletionRequestSchema } } },
    },
    responses: {
      200: {
        description: 'Completion submitted for customer sign-off',
        content: { 'application/json': { schema: BookingResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/v1/bookings/{bookingId}/confirm-completion',
    tags: ['Bookings'],
    summary: 'Customer confirms job completion and freezes booking warranty snapshot',
    security: [{ bearerAuth: [] }],
    request: { params: z.object({ bookingId: z.string().uuid() }) },
    responses: {
      200: {
        description: 'Job completed and warranty snapshot issued',
        content: { 'application/json': { schema: BookingResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/v1/bookings/{bookingId}/no-show',
    tags: ['Bookings'],
    summary: 'Record verified technician or customer no-show',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({ bookingId: z.string().uuid() }),
      body: { content: { 'application/json': { schema: ReportNoShowRequestSchema } } },
    },
    responses: {
      200: {
        description: 'No-show recorded',
        content: { 'application/json': { schema: BookingResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/v1/bookings/{bookingId}/fail-service',
    tags: ['Bookings'],
    summary: 'Mark an in-progress booking as FAILED_SERVICE with reason code',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({ bookingId: z.string().uuid() }),
      body: { content: { 'application/json': { schema: FailServiceRequestSchema } } },
    },
    responses: {
      200: {
        description: 'Booking closed as FAILED_SERVICE',
        content: { 'application/json': { schema: BookingResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/v1/bookings/{bookingId}/warranty',
    tags: ['Bookings'],
    summary: 'Read immutable warranty snapshot issued for a completed booking',
    security: [{ bearerAuth: [] }],
    request: { params: z.object({ bookingId: z.string().uuid() }) },
    responses: {
      200: {
        description: 'Warranty snapshot terms',
        content: { 'application/json': { schema: BookingWarrantyResponseSchema } },
      },
    },
  });

  // Phase 9 Notifications & Privacy
  registry.registerPath({
    method: 'get',
    path: '/api/v1/notifications',
    tags: ['Notifications'],
    summary: 'List authenticated user notifications with keyset cursor pagination',
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: 'Keyset paginated notifications feed',
        content: { 'application/json': { schema: NotificationsListResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'patch',
    path: '/api/v1/notifications/{notificationId}/read',
    tags: ['Notifications'],
    summary: 'Mark a notification as read',
    security: [{ bearerAuth: [] }],
    request: { params: z.object({ notificationId: z.string().uuid() }) },
    responses: {
      200: {
        description: 'Notification marked read',
        content: { 'application/json': { schema: NotificationResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/v1/notifications/read-all',
    tags: ['Notifications'],
    summary: 'Mark all unread notifications as read',
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: 'All notifications marked read',
        content: { 'application/json': { schema: MessageAckResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/v1/users/me/notification-preferences',
    tags: ['Notifications'],
    summary: 'Get authenticated user notification preferences',
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: 'Notification preferences',
        content: { 'application/json': { schema: NotificationPreferencesResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'patch',
    path: '/api/v1/users/me/notification-preferences',
    tags: ['Notifications'],
    summary: 'Update authenticated user notification preferences',
    security: [{ bearerAuth: [] }],
    request: {
      body: {
        content: { 'application/json': { schema: UpdateNotificationPreferencesRequestSchema } },
      },
    },
    responses: {
      200: {
        description: 'Updated notification preferences',
        content: { 'application/json': { schema: NotificationPreferencesResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/v1/users/me/data-export-requests',
    tags: ['Privacy'],
    summary: 'Request DPDPA personal data archive export',
    security: [{ bearerAuth: [] }],
    responses: {
      201: {
        description: 'Data export archive generated',
        content: { 'application/json': { schema: DataExportJobResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/v1/users/me/data-export-requests',
    tags: ['Privacy'],
    summary: 'List authenticated user DPDPA data export jobs',
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: 'Data export jobs list',
        content: { 'application/json': { schema: DataExportJobsListResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/v1/users/me/data-export-requests/{jobId}',
    tags: ['Privacy'],
    summary: 'Get a single DPDPA data export job status',
    security: [{ bearerAuth: [] }],
    request: { params: z.object({ jobId: z.string().uuid() }) },
    responses: {
      200: {
        description: 'Data export job detail',
        content: { 'application/json': { schema: DataExportJobResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/v1/users/me/deletion-requests',
    tags: ['Privacy'],
    summary: 'Request DPDPA account deletion (blocks active bookings, revokes sessions)',
    security: [{ bearerAuth: [] }],
    request: {
      body: { content: { 'application/json': { schema: RequestAccountDeletionSchema } } },
    },
    responses: {
      200: {
        description: 'Account scheduled for anonymization and sessions revoked',
        content: { 'application/json': { schema: AccountDeletionResponseSchema } },
      },
    },
  });

  // ── Phase 10: Reviews, Disputes, Support & Trust Safety ──

  registry.registerPath({
    method: 'post',
    path: '/api/v1/bookings/{bookingId}/reviews',
    tags: ['Reviews'],
    summary: 'Submit post-completion review for a COMPLETED booking',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({ bookingId: z.string().uuid() }),
      body: { content: { 'application/json': { schema: CreateReviewRequestSchema } } },
    },
    responses: {
      201: {
        description: 'Review published',
        content: { 'application/json': { schema: ReviewResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/v1/bookings/{bookingId}/review',
    tags: ['Reviews'],
    summary: 'Get review attached to a booking (participant or staff)',
    security: [{ bearerAuth: [] }],
    request: { params: z.object({ bookingId: z.string().uuid() }) },
    responses: {
      200: {
        description: 'Booking review',
        content: { 'application/json': { schema: ReviewResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'patch',
    path: '/api/v1/reviews/{reviewId}',
    tags: ['Reviews'],
    summary: 'Edit own review within active edit window',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({ reviewId: z.string().uuid() }),
      body: { content: { 'application/json': { schema: UpdateReviewRequestSchema } } },
    },
    responses: {
      200: {
        description: 'Updated review',
        content: { 'application/json': { schema: ReviewResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/v1/reviews/{reviewId}/response',
    tags: ['Reviews'],
    summary: 'Technician or organization manager reply to a customer review',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({ reviewId: z.string().uuid() }),
      body: { content: { 'application/json': { schema: RespondReviewRequestSchema } } },
    },
    responses: {
      200: {
        description: 'Review response recorded',
        content: { 'application/json': { schema: ReviewResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/v1/public/technicians/{technicianId}/reviews',
    tags: ['Reviews'],
    summary: 'List published reviews and average rating for an approved technician',
    request: { params: z.object({ technicianId: z.string() }) },
    responses: {
      200: {
        description: 'Public reviews and rating aggregate',
        content: { 'application/json': { schema: TechnicianReviewsResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/v1/reviews/{reviewId}/reports',
    tags: ['Trust & Safety'],
    summary: 'Report a review for moderation',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({ reviewId: z.string().uuid() }),
      body: { content: { 'application/json': { schema: CreateReportRequestSchema } } },
    },
    responses: {
      201: {
        description: 'Review report opened',
        content: { 'application/json': { schema: UserReportResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/v1/admin/reviews/{reviewId}/moderate',
    tags: ['Admin Moderation'],
    summary: 'Moderate review visibility with mandatory audit reason',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({ reviewId: z.string().uuid() }),
      body: { content: { 'application/json': { schema: ModerateReviewRequestSchema } } },
    },
    responses: {
      200: {
        description: 'Review moderation status updated',
        content: { 'application/json': { schema: ReviewResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/v1/bookings/{bookingId}/disputes',
    tags: ['Disputes'],
    summary: 'Open an independent dispute on a booking',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({ bookingId: z.string().uuid() }),
      body: { content: { 'application/json': { schema: CreateDisputeRequestSchema } } },
    },
    responses: {
      201: {
        description: 'Dispute created',
        content: { 'application/json': { schema: DisputeResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/v1/disputes',
    tags: ['Disputes'],
    summary: 'List disputes accessible to the authenticated actor',
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: 'Disputes list',
        content: { 'application/json': { schema: DisputesListResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/v1/disputes/{disputeId}',
    tags: ['Disputes'],
    summary: 'Get dispute details (internal staff notes stripped from non-staff actors)',
    security: [{ bearerAuth: [] }],
    request: { params: z.object({ disputeId: z.string().uuid() }) },
    responses: {
      200: {
        description: 'Dispute detail',
        content: { 'application/json': { schema: DisputeResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/v1/disputes/{disputeId}/evidence',
    tags: ['Disputes'],
    summary: 'Attach evidence file or statement to a dispute',
    security: [{ bearerAuth: [] }],
    request: { params: z.object({ disputeId: z.string().uuid() }) },
    responses: {
      201: {
        description: 'Dispute evidence recorded',
        content: { 'application/json': { schema: DisputeEvidenceResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/v1/disputes/{disputeId}/messages',
    tags: ['Disputes'],
    summary: 'Post a public message or internal staff note on a dispute',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({ disputeId: z.string().uuid() }),
      body: { content: { 'application/json': { schema: AddDisputeMessageRequestSchema } } },
    },
    responses: {
      200: {
        description: 'Updated dispute with new timeline entry',
        content: { 'application/json': { schema: DisputeResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/v1/admin/disputes',
    tags: ['Admin Moderation'],
    summary: 'List all platform disputes for staff resolution desk',
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: 'All disputes list',
        content: { 'application/json': { schema: DisputesListResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/v1/admin/disputes/{disputeId}/transition',
    tags: ['Admin Moderation'],
    summary: 'Assign, escalate, or transition dispute status independently of booking',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({ disputeId: z.string().uuid() }),
      body: { content: { 'application/json': { schema: TransitionDisputeRequestSchema } } },
    },
    responses: {
      200: {
        description: 'Dispute transitioned',
        content: { 'application/json': { schema: DisputeResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/v1/support/tickets',
    tags: ['Support'],
    summary: 'Create a customer/provider/technician support ticket',
    security: [{ bearerAuth: [] }],
    request: {
      body: { content: { 'application/json': { schema: CreateSupportTicketRequestSchema } } },
    },
    responses: {
      201: {
        description: 'Support ticket created',
        content: { 'application/json': { schema: SupportTicketResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/v1/support/tickets',
    tags: ['Support'],
    summary: 'List support tickets for authenticated actor (or all for support staff)',
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: 'Support tickets list',
        content: { 'application/json': { schema: SupportTicketsListResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/v1/support/tickets/{ticketId}',
    tags: ['Support'],
    summary: 'Get support ticket detail (internal notes stripped for non-staff)',
    security: [{ bearerAuth: [] }],
    request: { params: z.object({ ticketId: z.string().uuid() }) },
    responses: {
      200: {
        description: 'Support ticket detail',
        content: { 'application/json': { schema: SupportTicketResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/v1/support/tickets/{ticketId}/messages',
    tags: ['Support'],
    summary: 'Add public reply or internal staff note to a support ticket',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({ ticketId: z.string().uuid() }),
      body: { content: { 'application/json': { schema: AddSupportMessageRequestSchema } } },
    },
    responses: {
      200: {
        description: 'Support ticket updated with message',
        content: { 'application/json': { schema: SupportTicketResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/v1/admin/support/tickets',
    tags: ['Admin Moderation'],
    summary: 'List all support tickets with SLA metrics',
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: 'Admin support tickets queue',
        content: { 'application/json': { schema: SupportTicketsListResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'patch',
    path: '/api/v1/admin/support/tickets/{ticketId}',
    tags: ['Admin Moderation'],
    summary: 'Assign agent, escalate, or update status/priority on a support ticket',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({ ticketId: z.string().uuid() }),
      body: { content: { 'application/json': { schema: UpdateSupportTicketRequestSchema } } },
    },
    responses: {
      200: {
        description: 'Updated support ticket',
        content: { 'application/json': { schema: SupportTicketResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/v1/users/{userId}/report',
    tags: ['Trust & Safety'],
    summary: 'Report a user for trust & safety review',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({ userId: z.string().uuid() }),
      body: { content: { 'application/json': { schema: CreateReportRequestSchema } } },
    },
    responses: {
      201: {
        description: 'User report recorded',
        content: { 'application/json': { schema: UserReportResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/v1/users/{userId}/block',
    tags: ['Trust & Safety'],
    summary: 'Block a counterparty user',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({ userId: z.string().uuid() }),
      body: { content: { 'application/json': { schema: CreateUserBlockRequestSchema } } },
    },
    responses: {
      201: {
        description: 'User blocked',
        content: { 'application/json': { schema: UserBlockResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'delete',
    path: '/api/v1/users/{userId}/block',
    tags: ['Trust & Safety'],
    summary: 'Remove active user block',
    security: [{ bearerAuth: [] }],
    request: { params: z.object({ userId: z.string().uuid() }) },
    responses: {
      200: {
        description: 'User unblocked',
        content: { 'application/json': { schema: MessageAckResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/v1/users/me/blocks',
    tags: ['Trust & Safety'],
    summary: 'List active user blocks',
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: 'Active blocks list',
        content: { 'application/json': { schema: UserBlocksListResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/v1/admin/reports',
    tags: ['Admin Moderation'],
    summary: 'List user, review, and message reports',
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: 'Reports queue',
        content: { 'application/json': { schema: UserReportsListResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/v1/admin/reports/{reportId}/decision',
    tags: ['Admin Moderation'],
    summary: 'Resolve or dismiss a trust & safety report',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({ reportId: z.string().uuid() }),
      body: { content: { 'application/json': { schema: DecideReportRequestSchema } } },
    },
    responses: {
      200: {
        description: 'Updated report decision',
        content: { 'application/json': { schema: UserReportResponseSchema } },
      },
    },
  });

  // ── Phase 11: Trust, Safety & Admin Governance ──

  registry.registerPath({
    method: 'get',
    path: '/api/v1/admin/dashboard',
    tags: ['Admin Ops'],
    summary: 'Fetch real-time operational control center KPIs and exception priorities',
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: 'Admin operational dashboard summary',
        content: { 'application/json': { schema: AdminDashboardResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/v1/admin/ops/queues',
    tags: ['Admin Ops'],
    summary: 'List unassigned bookings, overdue execution jobs, no-shows, and DLQ/failed jobs',
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: 'Operational exception queues',
        content: { 'application/json': { schema: AdminOpsQueuesResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/v1/admin/queues/failed-jobs/{eventId}/retry',
    tags: ['Admin Ops'],
    summary: 'Safely re-queue a failed outbox/worker event with mandatory audit reason',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({ eventId: z.string().uuid() }),
      body: { content: { 'application/json': { schema: RetryFailedJobRequestSchema } } },
    },
    responses: {
      200: {
        description: 'Failed job queued for retry',
        content: { 'application/json': { schema: MessageAckResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/v1/admin/policies',
    tags: ['Admin Governance'],
    summary: 'List current system operating policies',
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: 'Current system policies',
        content: { 'application/json': { schema: SystemPoliciesListResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'patch',
    path: '/api/v1/admin/policies/{policyKey}',
    tags: ['Admin Governance'],
    summary: 'Create new versioned system policy revision with mandatory audit reason',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({ policyKey: z.string().min(2).max(80) }),
      body: { content: { 'application/json': { schema: UpdateSystemPolicyRequestSchema } } },
    },
    responses: {
      200: {
        description: 'Policy updated with new version snapshot',
        content: { 'application/json': { schema: SystemPolicyResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/v1/admin/audit-logs',
    tags: ['Admin Governance'],
    summary: 'Query immutable audit logs with cursor pagination and PII masking',
    security: [{ bearerAuth: [] }],
    request: {
      query: z.object({
        cursor: z.string().optional(),
        limit: z.string().optional(),
        entityType: z.string().optional(),
        q: z.string().optional(),
      }),
    },
    responses: {
      200: {
        description: 'Paginated audit log entries',
        content: { 'application/json': { schema: AuditLogsListResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/v1/admin/fraud-flags',
    tags: ['Trust & Safety'],
    summary: 'Run deterministic anti-abuse rules and return open/historical fraud flags',
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: 'Fraud and anomaly flags list',
        content: { 'application/json': { schema: FraudFlagsListResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/api/v1/admin/fraud-flags/{flagId}/decision',
    tags: ['Trust & Safety'],
    summary: 'Resolve or restrict account from a deterministic fraud flag with audit trail',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({ flagId: z.string().uuid() }),
      body: { content: { 'application/json': { schema: DecideFraudFlagRequestSchema } } },
    },
    responses: {
      200: {
        description: 'Updated fraud flag decision',
        content: { 'application/json': { schema: FraudFlagResponseSchema } },
      },
    },
  });

  const generator = new OpenApiGeneratorV31(registry.definitions);
  return generator.generateDocument({
    openapi: '3.1.0',
    info: {
      title: 'FixLoop API',
      version: '1.0.0',
      description: 'Versioned REST API for FixLoop local repair-services marketplace.',
    },
    servers: [{ url: 'http://localhost:4000', description: 'Local development API' }],
  }) as unknown as OpenApiDocument;
}
