import { z } from 'zod';
import { extendZodWithOpenApi } from '@asteasolutions/zod-to-openapi';
import { createSuccessResponseSchema } from './schemas.js';

extendZodWithOpenApi(z);

export const AccountStatusSchema = z.enum([
  'PENDING_EMAIL_VERIFICATION',
  'ACTIVE',
  'SUSPENDED',
  'DEACTIVATED',
  'DELETION_PENDING',
  'ANONYMIZED',
]);

export type AccountStatus = z.infer<typeof AccountStatusSchema>;

export const RoleKeySchema = z.enum([
  'CUSTOMER',
  'TECHNICIAN',
  'PROVIDER_MANAGER',
  'MODERATOR',
  'SUPPORT_AGENT',
  'ADMIN',
  'SUPER_ADMIN',
]);

export type RoleKey = z.infer<typeof RoleKeySchema>;

export const SelfRegisterRoleSchema = z.enum(['CUSTOMER', 'TECHNICIAN', 'PROVIDER_MANAGER']);
export type SelfRegisterRole = z.infer<typeof SelfRegisterRoleSchema>;

export const IndianPhoneSchema = z
  .string()
  .trim()
  .regex(/^(\+91)?[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number')
  .transform((val) => (val.startsWith('+91') ? val : `+91${val}`));

export const PasswordSchema = z
  .string()
  .min(10, 'Password must be at least 10 characters')
  .max(128, 'Password cannot exceed 128 characters')
  .regex(/[A-Z]/, 'Password must include at least one uppercase letter')
  .regex(/[a-z]/, 'Password must include at least one lowercase letter')
  .regex(/[0-9]/, 'Password must include at least one digit');

export const RegisterRequestSchema = z
  .object({
    email: z.string().trim().toLowerCase().email('Enter a valid email address').max(255),
    password: PasswordSchema,
    fullName: z.string().trim().min(2, 'Name must be at least 2 characters').max(120),
    phone: IndianPhoneSchema.optional(),
    role: SelfRegisterRoleSchema.default('CUSTOMER'),
    acceptedPrivacyNotice: z.literal(true, {
      message: 'You must accept the Privacy Notice',
    }),
    acceptedTerms: z.literal(true, {
      message: 'You must accept the Terms of Service',
    }),
  })
  .strict();

export type RegisterRequest = z.infer<typeof RegisterRequestSchema>;

export const LoginRequestSchema = z
  .object({
    email: z.string().trim().toLowerCase().email('Enter a valid email address').max(255),
    password: z.string().min(1, 'Password is required').max(128),
  })
  .strict();

export type LoginRequest = z.infer<typeof LoginRequestSchema>;

export const VerifyEmailRequestSchema = z
  .object({
    token: z.string().trim().min(16, 'Invalid verification token').max(256),
  })
  .strict();

export const SendPhoneOtpRequestSchema = z
  .object({
    phone: IndianPhoneSchema,
  })
  .strict();

export const ConfirmPhoneOtpRequestSchema = z
  .object({
    phone: IndianPhoneSchema,
    otp: z
      .string()
      .trim()
      .regex(/^\d{6}$/, 'OTP must be a 6-digit code'),
  })
  .strict();

export const ForgotPasswordRequestSchema = z
  .object({
    email: z.string().trim().toLowerCase().email('Enter a valid email address').max(255),
  })
  .strict();

export const ResetPasswordRequestSchema = z
  .object({
    token: z.string().trim().min(16, 'Invalid reset token').max(256),
    newPassword: PasswordSchema,
  })
  .strict();

export const AssignRoleRequestSchema = z
  .object({
    roleKey: RoleKeySchema,
    reason: z.string().trim().min(10, 'Audit reason must be at least 10 characters').max(500),
  })
  .strict();

export const UpdateUserStatusRequestSchema = z
  .object({
    accountStatus: z.enum(['ACTIVE', 'SUSPENDED', 'DEACTIVATED']),
    reason: z.string().trim().min(10, 'Audit reason must be at least 10 characters').max(500),
  })
  .strict();

export const AuthUserDtoSchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  fullName: z.string(),
  phone: z.string().nullable(),
  accountStatus: AccountStatusSchema,
  emailVerified: z.boolean(),
  phoneVerified: z.boolean(),
  roles: z.array(RoleKeySchema),
  permissions: z.array(z.string()),
});

export type AuthUserDto = z.infer<typeof AuthUserDtoSchema>;

export const AuthTokenPayloadDataSchema = z.object({
  accessToken: z.string(),
  expiresInSeconds: z.number().int().positive(),
  user: AuthUserDtoSchema,
});

export type AuthTokenPayloadData = z.infer<typeof AuthTokenPayloadDataSchema>;

export const RegisterResponseDataSchema = z.object({
  userId: z.string().uuid(),
  email: z.string().email(),
  accountStatus: AccountStatusSchema,
  verificationRequired: z.boolean(),
});

export const AuthSessionDtoSchema = z.object({
  id: z.string().uuid(),
  userAgent: z.string().nullable(),
  createdAt: z.string(),
  expiresAt: z.string(),
  current: z.boolean(),
});

export type AuthSessionDto = z.infer<typeof AuthSessionDtoSchema>;

export const MessageAckDataSchema = z.object({
  acknowledged: z.boolean(),
});

export const RegisterResponseSchema = createSuccessResponseSchema(RegisterResponseDataSchema);
export const AuthTokenResponseSchema = createSuccessResponseSchema(AuthTokenPayloadDataSchema);
export const AuthMeResponseSchema = createSuccessResponseSchema(AuthUserDtoSchema);
export const AuthSessionsResponseSchema = createSuccessResponseSchema(
  z.object({
    sessions: z.array(AuthSessionDtoSchema),
  }),
);
export const MessageAckResponseSchema = createSuccessResponseSchema(MessageAckDataSchema);
