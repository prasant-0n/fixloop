import { create } from 'zustand';
import type { AuthUserDto } from '@fixloop/contracts';

interface AuthState {
  accessToken: string | null;
  user: AuthUserDto | null;
  setSession: (accessToken: string, user: AuthUserDto) => void;
  clearSession: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  accessToken: null,
  user: null,
  setSession: (accessToken, user) => set({ accessToken, user }),
  clearSession: () => set({ accessToken: null, user: null }),
}));

export function getHomePathForRoles(roles: ReadonlyArray<string>): string {
  if (
    roles.includes('SUPER_ADMIN') ||
    roles.includes('ADMIN') ||
    roles.includes('MODERATOR') ||
    roles.includes('SUPPORT_AGENT')
  ) {
    return '/admin';
  }
  if (roles.includes('PROVIDER_MANAGER')) {
    return '/provider';
  }
  if (roles.includes('TECHNICIAN')) {
    return '/technician';
  }
  return '/customer';
}
