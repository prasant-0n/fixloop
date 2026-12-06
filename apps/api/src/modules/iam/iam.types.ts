import type { AuthUserDto } from '@fixloop/contracts';

export interface RequestMetadata {
  requestId: string;
  ipAddress?: string;
  userAgent?: string;
}

export interface AuthSessionResult {
  accessToken: string;
  refreshToken: string;
  expiresInSeconds: number;
  user: AuthUserDto;
}

export interface UserSummary {
  id: string;
  email: string;
  fullName: string;
  accountStatus: string;
  roles: string[];
}
