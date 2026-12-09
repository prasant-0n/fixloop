import type { Request, Response } from 'express';
import type { ApiEnv } from '@fixloop/config';
import type {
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
import type { z } from 'zod';
import { UnauthorizedError } from '@fixloop/shared-kernel';
import { getActorContext } from '../../shared/auth/auth.middleware.js';
import { sendSuccess } from '../../shared/http/response.js';
import type { IamService } from './iam.service.js';
import type { RequestMetadata } from './iam.types.js';

export const REFRESH_COOKIE_NAME = 'fixloop_refresh';

export class IamController {
  constructor(
    private readonly iamService: IamService,
    private readonly env: Pick<ApiEnv, 'NODE_ENV' | 'REFRESH_TOKEN_TTL_DAYS'>,
  ) {}

  private extractMeta(req: Request, res: Response): RequestMetadata {
    return {
      requestId: String(res.locals.requestId ?? 'unknown'),
      ipAddress: req.ip,
      userAgent: req.header('user-agent'),
    };
  }

  private setRefreshCookie(res: Response, refreshToken: string): void {
    res.cookie(REFRESH_COOKIE_NAME, refreshToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure: this.env.NODE_ENV === 'production',
      path: '/api/v1/auth',
      maxAge: this.env.REFRESH_TOKEN_TTL_DAYS * 86_400 * 1000,
    });
  }

  private clearRefreshCookie(res: Response): void {
    res.clearCookie(REFRESH_COOKIE_NAME, {
      httpOnly: true,
      sameSite: 'lax',
      secure: this.env.NODE_ENV === 'production',
      path: '/api/v1/auth',
    });
  }

  register = async (req: Request, res: Response): Promise<void> => {
    const body = req.body as z.infer<typeof RegisterRequestSchema>;
    const data = await this.iamService.register(body, this.extractMeta(req, res));
    sendSuccess(
      res,
      201,
      'Account registered. Please verify your email address to activate.',
      data,
    );
  };

  verifyEmail = async (req: Request, res: Response): Promise<void> => {
    const body = req.body as z.infer<typeof VerifyEmailRequestSchema>;
    await this.iamService.verifyEmail(body.token, this.extractMeta(req, res));
    sendSuccess(res, 200, 'Email verified successfully.', { acknowledged: true });
  };

  login = async (req: Request, res: Response): Promise<void> => {
    const body = req.body as z.infer<typeof LoginRequestSchema>;
    const session = await this.iamService.login(body, this.extractMeta(req, res));
    this.setRefreshCookie(res, session.refreshToken);
    sendSuccess(res, 200, 'Signed in successfully.', {
      accessToken: session.accessToken,
      expiresInSeconds: session.expiresInSeconds,
      user: session.user,
    });
  };

  refresh = async (req: Request, res: Response): Promise<void> => {
    const rawRefresh = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
    if (!rawRefresh) {
      throw new UnauthorizedError('UNAUTHENTICATED', 'Refresh token cookie is missing');
    }

    try {
      const session = await this.iamService.refresh(rawRefresh, this.extractMeta(req, res));
      this.setRefreshCookie(res, session.refreshToken);
      sendSuccess(res, 200, 'Session refreshed successfully.', {
        accessToken: session.accessToken,
        expiresInSeconds: session.expiresInSeconds,
        user: session.user,
      });
    } catch (err) {
      this.clearRefreshCookie(res);
      throw err;
    }
  };

  logout = async (req: Request, res: Response): Promise<void> => {
    const rawRefresh = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
    await this.iamService.logout(rawRefresh);
    this.clearRefreshCookie(res);
    sendSuccess(res, 200, 'Logged out successfully.', { acknowledged: true });
  };

  logoutAll = async (req: Request, res: Response): Promise<void> => {
    const actor = getActorContext(res);
    await this.iamService.logoutAll(actor, this.extractMeta(req, res));
    this.clearRefreshCookie(res);
    sendSuccess(res, 200, 'All sessions revoked.', { acknowledged: true });
  };

  forgotPassword = async (req: Request, res: Response): Promise<void> => {
    const body = req.body as z.infer<typeof ForgotPasswordRequestSchema>;
    await this.iamService.forgotPassword(body.email, this.extractMeta(req, res));
    sendSuccess(
      res,
      200,
      'If an account exists for that email, password reset instructions have been sent.',
      { acknowledged: true },
    );
  };

  resetPassword = async (req: Request, res: Response): Promise<void> => {
    const body = req.body as z.infer<typeof ResetPasswordRequestSchema>;
    await this.iamService.resetPassword(body.token, body.newPassword, this.extractMeta(req, res));
    this.clearRefreshCookie(res);
    sendSuccess(res, 200, 'Password has been reset successfully.', { acknowledged: true });
  };

  sendPhoneOtp = async (_req: Request, res: Response): Promise<void> => {
    const actor = getActorContext(res);
    const body = _req.body as z.infer<typeof SendPhoneOtpRequestSchema>;
    await this.iamService.sendPhoneOtp(actor, body.phone);
    sendSuccess(res, 200, 'Verification OTP dispatched.', { acknowledged: true });
  };

  confirmPhoneOtp = async (req: Request, res: Response): Promise<void> => {
    const actor = getActorContext(res);
    const body = req.body as z.infer<typeof ConfirmPhoneOtpRequestSchema>;
    await this.iamService.confirmPhoneOtp(actor, body.phone, body.otp, this.extractMeta(req, res));
    sendSuccess(res, 200, 'Phone number verified successfully.', { acknowledged: true });
  };

  getMe = async (_req: Request, res: Response): Promise<void> => {
    const actor = getActorContext(res);
    const user = await this.iamService.getMe(actor.userId);
    sendSuccess(res, 200, 'Authenticated profile retrieved.', user);
  };

  listSessions = async (_req: Request, res: Response): Promise<void> => {
    const actor = getActorContext(res);
    const sessions = await this.iamService.listSessions(actor);
    sendSuccess(res, 200, 'Active sessions retrieved.', { sessions });
  };

  revokeSession = async (req: Request, res: Response): Promise<void> => {
    const actor = getActorContext(res);
    const sessionId = req.params.sessionId as string;
    await this.iamService.revokeSession(actor, sessionId, this.extractMeta(req, res));
    sendSuccess(res, 200, 'Session revoked.', { acknowledged: true });
  };

  assignRole = async (req: Request, res: Response): Promise<void> => {
    const actor = getActorContext(res);
    const userId = req.params.userId as string;
    const body = req.body as z.infer<typeof AssignRoleRequestSchema>;
    await this.iamService.assignRole(
      actor,
      userId,
      body.roleKey,
      body.reason,
      this.extractMeta(req, res),
    );
    sendSuccess(res, 200, 'Role assigned.', { acknowledged: true });
  };

  updateUserStatus = async (req: Request, res: Response): Promise<void> => {
    const actor = getActorContext(res);
    const userId = req.params.userId as string;
    const body = req.body as z.infer<typeof UpdateUserStatusRequestSchema>;
    await this.iamService.updateUserStatus(
      actor,
      userId,
      body.accountStatus,
      body.reason,
      this.extractMeta(req, res),
    );
    sendSuccess(res, 200, 'User account status updated.', { acknowledged: true });
  };

  listAdminUsers = async (_req: Request, res: Response): Promise<void> => {
    const users = await this.iamService.listUsersForAdmin();
    sendSuccess(res, 200, 'Users retrieved.', { users });
  };
}
