import { BackendUserPayload, User } from '@/types/auth';
import { clearServerSession, wipeLegacyTokenStorage } from '@/lib/auth-session';

/** Same-origin BFF — browser never holds JWTs. */
const BFF_BASE = '/api/backend';

export class ApiError extends Error {
  status: number;
  data: unknown;

  constructor(message: string, status: number, data?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

/** Clear httpOnly session and legacy storage; notify listeners. */
export function clearStoredTokens(): void {
  wipeLegacyTokenStorage();
  void clearServerSession();
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('auth:logout'));
  }
}

export function mapBackendUser(payload: BackendUserPayload): User {
  return {
    id: payload.id,
    email: payload.email,
    fullName: payload.full_name,
    role: payload.role,
    avatarUrl: payload.profile_picture,
    dateJoined: payload.date_joined,
    canImpersonate: Boolean(payload.can_impersonate),
  };
}

export function normalizeError(error: unknown): string {
  if (error instanceof ApiError) {
    if (typeof error.data === 'string') {
      return error.data;
    }
    if (error.data && typeof error.data === 'object') {
      const record = error.data as Record<string, unknown>;
      if (typeof record.detail === 'string') {
        return record.detail;
      }
      if (record.detail && typeof record.detail === 'object') {
        const nested = record.detail as Record<string, unknown>;
        if (typeof nested.detail === 'string') return nested.detail;
      }
      if (Array.isArray(record.non_field_errors) && record.non_field_errors.length > 0) {
        return String(record.non_field_errors[0]);
      }
      for (const [field, val] of Object.entries(record)) {
        if (Array.isArray(val) && val.length > 0) {
          return `${field}: ${val[0]}`;
        }
        if (typeof val === 'string') {
          return `${field}: ${val}`;
        }
      }
    }
    return error.message || 'An unexpected server error occurred.';
  }
  if (error instanceof Error) {
    return error.message;
  }
  return 'A network error occurred. Please check your connection.';
}

let refreshPromise: Promise<boolean> | null = null;

async function refreshSession(): Promise<boolean> {
  if (refreshPromise) return refreshPromise;
  refreshPromise = (async () => {
    try {
      const response = await fetch('/api/auth/refresh', {
        method: 'POST',
        credentials: 'include',
      });
      // Only hard-logout when the server says the refresh token is dead.
      // Network blips should not wipe a still-valid session.
      if (response.status === 401 || response.status === 403) {
        clearStoredTokens();
        return false;
      }
      return response.ok;
    } catch {
      return false;
    } finally {
      refreshPromise = null;
    }
  })();
  return refreshPromise;
}

interface RequestConfig extends RequestInit {
  requiresAuth?: boolean;
}

function toBffUrl(endpoint: string): string {
  if (endpoint.startsWith('http')) return endpoint;
  // Do NOT force a trailing slash here — Next.js trailingSlash:false 308-redirects
  // `/api/backend/foo/` → `/api/backend/foo`. The BFF adds the Django slash upstream.
  const path = endpoint.startsWith('/') ? endpoint.replace(/\/+$/, '') : `/${endpoint.replace(/\/+$/, '')}`;
  return `${BFF_BASE}${path}`;
}

async function readBody(response: Response): Promise<unknown> {
  // Read once as text — calling json() then text() throws "body stream already read".
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

async function request<T>(endpoint: string, config: RequestConfig = {}): Promise<T> {
  const { requiresAuth = true, headers: customHeaders, ...rest } = config;
  const url = toBffUrl(endpoint);

  const headers = new Headers(customHeaders);
  const isFormData = rest.body instanceof FormData;
  if (!isFormData && !headers.has('Content-Type') && rest.body !== undefined) {
    headers.set('Content-Type', 'application/json');
  }

  let response = await fetch(url, {
    ...rest,
    headers,
    credentials: 'include',
  });

  if (response.status === 401 && requiresAuth) {
    const ok = await refreshSession();
    if (ok) {
      response = await fetch(url, {
        ...rest,
        headers,
        credentials: 'include',
      });
    }
  }

  if (!response.ok) {
    const errBody = await readBody(response);
    const detail =
      errBody &&
      typeof errBody === 'object' &&
      'detail' in errBody &&
      typeof (errBody as { detail: unknown }).detail === 'string'
        ? (errBody as { detail: string }).detail
        : typeof errBody === 'string' && errBody.startsWith('<!DOCTYPE')
          ? `API route not found (${response.status}). Expected BFF path ${url}.`
          : response.statusText || 'Request failed';
    throw new ApiError(detail, response.status, errBody);
  }

  if (response.status === 204) {
    return {} as T;
  }

  const data = await readBody(response);
  return data as T;
}

export const api = {
  get<T>(endpoint: string, options?: RequestConfig): Promise<T> {
    return request<T>(endpoint, { method: 'GET', ...options });
  },

  post<T>(endpoint: string, body?: unknown, options?: RequestConfig): Promise<T> {
    const isFormData = body instanceof FormData;
    return request<T>(endpoint, {
      method: 'POST',
      body: isFormData ? body : body !== undefined ? JSON.stringify(body) : undefined,
      ...options,
    });
  },

  patch<T>(endpoint: string, body?: unknown, options?: RequestConfig): Promise<T> {
    const isFormData = body instanceof FormData;
    return request<T>(endpoint, {
      method: 'PATCH',
      body: isFormData ? body : body !== undefined ? JSON.stringify(body) : undefined,
      ...options,
    });
  },

  delete<T>(endpoint: string, options?: RequestConfig): Promise<T> {
    return request<T>(endpoint, { method: 'DELETE', ...options });
  },

  upload<T>(endpoint: string, formData: FormData, options?: RequestConfig): Promise<T> {
    return request<T>(endpoint, {
      method: 'POST',
      body: formData,
      ...options,
    });
  },
};
