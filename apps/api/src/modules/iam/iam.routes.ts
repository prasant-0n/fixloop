import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import {
  AssignRoleRequestSchema,
  ConfirmPhoneOtpRequestSchema,
  ForgotPasswordRequestSchema,
  LoginRequestSchema,
  RegisterRequestSchema,
  ResetPasswordRequestSchema,
  SendPhoneOtpRequestSchema,
  UpdateUserStatusRequestSchema,
  VerifyEmailRequestSchema,
} from '@fixloop/contracts';
import type { Redis } from 'ioredis';
import { requirePermission } from '../../shared/auth/auth.middleware.js';
import { requireSameOriginOrAjaxHeader } from '../../shared/http/csrf.js';
import { createRateLimiter } from '../../shared/http/rate-limit.js';
import { validateBody, validateParams } from '../../shared/http/validate.js';
import type { IamController } from './iam.controller.js';

export interface IamRouterOptions {
  controller: IamController;
  authenticate: RequestHandler;
  webOrigin: string;
  valkey?: Pick<Redis, 'call' | 'status'>;
  authRateLimitMax?: number;
  authRateLimitPrefix?: string;
}

const sessionIdParamSchema = z.object({ sessionId: z.string().uuid() });
const userIdParamSchema = z.object({ userId: z.string().uuid() });

export function createIamRouters(options: IamRouterOptions): {
  authRouter: Router;
  adminUsersRouter: Router;
} {
  const { controller, authenticate } = options;
  const csrfCheck = requireSameOriginOrAjaxHeader(options.webOrigin);

  const sensitiveAuthLimiter = createRateLimiter({
    windowMs: 15 * 60_000,
    max: options.authRateLimitMax ?? 15,
    prefix: options.authRateLimitPrefix ?? 'rl:auth:',
    valkey: options.valkey,
  });

  const authRouter = Router();
  authRouter.post(
    '/register',
    sensitiveAuthLimiter,
    validateBody(RegisterRequestSchema),
    controller.register,
  );
  authRouter.post(
    '/verify-email',
    sensitiveAuthLimiter,
    validateBody(VerifyEmailRequestSchema),
    controller.verifyEmail,
  );
  authRouter.post(
    '/login',
    sensitiveAuthLimiter,
    validateBody(LoginRequestSchema),
    controller.login,
  );
  authRouter.post('/refresh', csrfCheck, controller.refresh);
  authRouter.post('/logout', csrfCheck, controller.logout);
  authRouter.post('/logout-all', authenticate, controller.logoutAll);
  authRouter.post(
    '/forgot-password',
    sensitiveAuthLimiter,
    validateBody(ForgotPasswordRequestSchema),
    controller.forgotPassword,
  );
  authRouter.post(
    '/reset-password',
    sensitiveAuthLimiter,
    validateBody(ResetPasswordRequestSchema),
    controller.resetPassword,
  );
  authRouter.post(
    '/verify-phone/send',
    authenticate,
    sensitiveAuthLimiter,
    validateBody(SendPhoneOtpRequestSchema),
    controller.sendPhoneOtp,
  );
  authRouter.post(
    '/verify-phone/confirm',
    authenticate,
    sensitiveAuthLimiter,
    validateBody(ConfirmPhoneOtpRequestSchema),
    controller.confirmPhoneOtp,
  );
  authRouter.get('/me', authenticate, controller.getMe);
  authRouter.get('/sessions', authenticate, controller.listSessions);
  authRouter.delete(
    '/sessions/:sessionId',
    authenticate,
    validateParams(sessionIdParamSchema),
    controller.revokeSession,
  );

  const adminUsersRouter = Router();
  adminUsersRouter.get(
    '/',
    authenticate,
    requirePermission('admin:dashboard:read'),
    controller.listAdminUsers,
  );
  adminUsersRouter.post(
    '/:userId/roles',
    authenticate,
    requirePermission('role:assign'),
    validateParams(userIdParamSchema),
    validateBody(AssignRoleRequestSchema),
    controller.assignRole,
  );
  adminUsersRouter.patch(
    '/:userId/status',
    authenticate,
    requirePermission('user:manage:status'),
    validateParams(userIdParamSchema),
    validateBody(UpdateUserStatusRequestSchema),
    controller.updateUserStatus,
  );

  return { authRouter, adminUsersRouter };
}
