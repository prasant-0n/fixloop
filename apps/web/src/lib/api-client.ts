import type { AuthTokenPayloadData } from '@fixloop/contracts';
import { useAuthStore } from '@/stores/auth-store';

export class ApiClientError extends Error {
  public readonly code: string;
  public readonly status: number;
  public readonly details?: unknown;

  constructor(code: string, message: string, status: number, details?: unknown) {
    super(message);
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

let inFlightRefresh: Promise<string | null> | null = null;

async function attemptTokenRefresh(): Promise<string | null> {
  if (inFlightRefresh) {
    return inFlightRefresh;
  }

  inFlightRefresh = (async () => {
    try {
      const response = await fetch('/api/v1/auth/refresh', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'X-Requested-With': 'FixLoopWeb',
        },
      });
      if (!response.ok) {
        useAuthStore.getState().clearSession();
        return null;
      }
      const json = (await response.json()) as {
        success: boolean;
        data: AuthTokenPayloadData;
      };
      useAuthStore.getState().setSession(json.data.accessToken, json.data.user);
      return json.data.accessToken;
    } catch {
      useAuthStore.getState().clearSession();
      return null;
    } finally {
      inFlightRefresh = null;
    }
  })();

  return inFlightRefresh;
}

export async function refreshSessionIfPossible(): Promise<AuthTokenPayloadData | null> {
  const token = await attemptTokenRefresh();
  const user = useAuthStore.getState().user;
  if (!token || !user) return null;
  return { accessToken: token, expiresInSeconds: 900, user };
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit & { skipAuthRefresh?: boolean } = {},
): Promise<T> {
  const { skipAuthRefresh = false, ...fetchInit } = options;
  const headers = new Headers(fetchInit.headers);
  headers.set('X-Requested-With', 'FixLoopWeb');

  if (fetchInit.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const token = useAuthStore.getState().accessToken;
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const doFetch = (reqHeaders: Headers) =>
    fetch(`/api/v1${path}`, {
      ...fetchInit,
      headers: reqHeaders,
      credentials: 'include',
    });

  let res = await doFetch(headers);

  if (res.status === 401 && !skipAuthRefresh && !path.startsWith('/auth/refresh')) {
    const newToken = await attemptTokenRefresh();
    if (newToken) {
      headers.set('Authorization', `Bearer ${newToken}`);
      res = await doFetch(headers);
    }
  }

  const body = (await res.json()) as {
    success?: boolean;
    data?: T;
    error?: { code?: string; message?: string; details?: unknown };
  };

  if (!res.ok || !body.success) {
    throw new ApiClientError(
      body.error?.code ?? 'API_ERROR',
      body.error?.message ?? 'Request failed',
      res.status,
      body.error?.details,
    );
  }

  return body.data as T;
}
