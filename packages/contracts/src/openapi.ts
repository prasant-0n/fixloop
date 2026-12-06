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
