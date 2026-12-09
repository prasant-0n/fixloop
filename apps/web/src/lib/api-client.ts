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

  if (fetchInit.body && !(fetchInit.body instanceof FormData) && !headers.has('Content-Type')) {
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

export async function downloadProtectedFile(downloadPath: string, filename: string): Promise<void> {
  const apiUrl = downloadPath.startsWith('/api/v1') ? downloadPath : `/api/v1${downloadPath}`;
  let token = useAuthStore.getState().accessToken;
  if (!token) {
    token = await attemptTokenRefresh();
  }

  let res = await fetch(apiUrl, {
    credentials: 'include',
    headers: {
      'X-Requested-With': 'FixLoopWeb',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });

  if (res.status === 401) {
    const newToken = await attemptTokenRefresh();
    if (newToken) {
      res = await fetch(apiUrl, {
        credentials: 'include',
        headers: {
          'X-Requested-With': 'FixLoopWeb',
          Authorization: `Bearer ${newToken}`,
        },
      });
    }
  }

  if (!res.ok) {
    throw new ApiClientError('FORBIDDEN_RESOURCE', 'Unable to download document', res.status);
  }

  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  try {
    const a = document.createElement('a');
    a.href = objectUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
