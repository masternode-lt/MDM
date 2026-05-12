import axios, { AxiosError, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios';
import { getAccessToken, useAuthStore } from '@/stores/auth.store';

// All API traffic goes through the same origin and is proxied by Caddy to the
// backend container. Keep base URL relative so dev / prod / preview all work.
export const apiClient = axios.create({
  baseURL: '/api',
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
  timeout: 30_000,
});

// Cross-cutting helpers for one-off uses (downloads, raw blobs).
export const rawClient = axios.create({
  baseURL: '/api',
  withCredentials: true,
  timeout: 60_000,
});

const CSRF_COOKIE_NAME = 'csrf-token';
const CSRF_HEADER_NAME = 'X-CSRF-Token';

function readCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

function attachAuth(config: InternalAxiosRequestConfig): InternalAxiosRequestConfig {
  const token = getAccessToken();
  if (token) {
    config.headers.set('Authorization', `Bearer ${token}`);
  }
  // Double-submit CSRF token (ADR-019). Only attach for unsafe methods.
  const method = (config.method ?? 'get').toLowerCase();
  if (['post', 'put', 'patch', 'delete'].includes(method)) {
    const csrf = readCookie(CSRF_COOKIE_NAME);
    if (csrf) config.headers.set(CSRF_HEADER_NAME, csrf);
  }
  return config;
}

apiClient.interceptors.request.use(attachAuth);
rawClient.interceptors.request.use(attachAuth);

// Single-flight refresh: if multiple in-flight requests hit a 401 at the same
// time, only one refresh is attempted; the others wait on the resulting promise.
let refreshInFlight: Promise<string | null> | null = null;

async function refreshAccessToken(): Promise<string | null> {
  if (!refreshInFlight) {
    refreshInFlight = axios
      .post<{ accessToken: string }>('/api/auth/refresh', null, { withCredentials: true })
      .then((res) => {
        const token = res.data.accessToken;
        useAuthStore.getState().setAccessToken(token);
        return token;
      })
      .catch(() => {
        useAuthStore.getState().clear();
        return null;
      })
      .finally(() => {
        refreshInFlight = null;
      });
  }
  return refreshInFlight;
}

async function handle401<T>(
  error: AxiosError,
  retry: (cfg: InternalAxiosRequestConfig) => Promise<AxiosResponse<T>>,
): Promise<AxiosResponse<T>> {
  const original = error.config as (InternalAxiosRequestConfig & { _retry?: boolean }) | undefined;
  if (!original || original._retry) throw error;
  // Don't try to refresh the refresh endpoint or login itself.
  if (original.url?.includes('/auth/refresh') || original.url?.includes('/auth/login')) {
    throw error;
  }
  original._retry = true;
  const token = await refreshAccessToken();
  if (!token) {
    // Force the SPA back to the login screen.
    if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/login')) {
      window.location.assign('/login?expired=1');
    }
    throw error;
  }
  original.headers = original.headers ?? {};
  (original.headers as Record<string, string>).Authorization = `Bearer ${token}`;
  return retry(original);
}

apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    if (error.response?.status === 401) {
      return handle401(error, (cfg) => apiClient.request(cfg));
    }
    throw error;
  },
);

rawClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    if (error.response?.status === 401) {
      return handle401(error, (cfg) => rawClient.request(cfg));
    }
    throw error;
  },
);

// Helper for components that need to surface a human-readable message.
export function describeAxiosError(error: unknown, fallback = 'errors.unknown'): string {
  if (axios.isAxiosError(error)) {
    const status = error.response?.status;
    const data = error.response?.data as { message?: string; code?: string } | undefined;
    if (data?.message) return data.message;
    if (status === 401) return 'errors.unauthorized';
    if (status === 403) return 'errors.forbidden';
    if (status === 404) return 'errors.notFound';
    if (status === 422) return 'errors.validation';
    if (status && status >= 500) return 'errors.serverError';
    if (error.code === 'ERR_NETWORK') return 'errors.network';
  }
  return fallback;
}
