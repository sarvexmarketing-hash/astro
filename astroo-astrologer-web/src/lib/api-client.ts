import { getApiBaseUrl } from './api-config';

export class ApiError extends Error {
  constructor(public status: number, message: string, public data?: any) {
    super(message);
    this.name = 'ApiError';
  }
}

export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  const local = localStorage.getItem('astro_astrologer_token');
  if (local) return local;
  const match = document.cookie.match(/(^|;)\s*astro_astrologer_token\s*=\s*([^;]+)/);
  return match ? decodeURIComponent(match[2]) : null;
}

export function getRefreshToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('astro_astrologer_refresh_token');
}

export function setToken(token: string, refreshToken?: string): void {
  if (typeof window !== 'undefined') {
    localStorage.setItem('astro_astrologer_token', token);
    document.cookie = `astro_astrologer_token=${token}; path=/; max-age=2592000; SameSite=Lax`;
    if (refreshToken) {
      localStorage.setItem('astro_astrologer_refresh_token', refreshToken);
    }
  }
}

export function clearToken(): void {
  if (typeof window !== 'undefined') {
    localStorage.removeItem('astro_astrologer_token');
    localStorage.removeItem('astro_astrologer_refresh_token');
    document.cookie = `astro_astrologer_token=; path=/; max-age=0; SameSite=Lax`;
  }
}

let refreshPromise: Promise<string | null> | null = null;

async function tryRefreshAccessToken(): Promise<string | null> {
  const refresh = getRefreshToken();
  if (!refresh) return null;
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    try {
      const base = getApiBaseUrl();
      const res = await fetch(`${base}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: refresh }),
      });
      if (!res.ok) {
        clearToken();
        return null;
      }
      const json = await res.json().catch(() => ({}));
      const nextAccess = json?.data?.accessToken;
      const nextRefresh = json?.data?.refreshToken;
      if (nextAccess) {
        setToken(nextAccess, nextRefresh || refresh);
        return nextAccess;
      }
      clearToken();
      return null;
    } catch {
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

async function request<T = any>(endpoint: string, options: RequestInit = {}, isRetry = false): Promise<T> {
  const token = getToken();
  const headers = new Headers(options.headers || {});

  if (!headers.has('Content-Type') && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }

  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const base = getApiBaseUrl();
  const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  const url = endpoint.startsWith('http') ? endpoint : `${base}${cleanEndpoint}`;

  const response = await fetch(url, {
    ...options,
    headers,
  });

  if (response.status === 401 && !isRetry && !cleanEndpoint.includes('/auth/login') && !cleanEndpoint.includes('/auth/refresh')) {
    const refreshed = await tryRefreshAccessToken();
    if (refreshed) {
      return request<T>(endpoint, options, true);
    }
  }

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const errorMsg = data.error || data.message || `Request failed with status ${response.status}`;
    throw new ApiError(response.status, errorMsg, data);
  }

  return data;
}

export const api = {
  get: <T = any>(endpoint: string, options?: RequestInit) => request<T>(endpoint, { ...options, method: 'GET' }),
  post: <T = any>(endpoint: string, body?: any, options?: RequestInit) =>
    request<T>(endpoint, {
      ...options,
      method: 'POST',
      body: body instanceof FormData ? body : JSON.stringify(body),
    }),
  put: <T = any>(endpoint: string, body?: any, options?: RequestInit) =>
    request<T>(endpoint, {
      ...options,
      method: 'PUT',
      body: body instanceof FormData ? body : JSON.stringify(body),
    }),
  delete: <T = any>(endpoint: string, options?: RequestInit) => request<T>(endpoint, { ...options, method: 'DELETE' }),
};
