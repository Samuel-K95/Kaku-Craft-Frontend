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

/** @deprecated Tokens are httpOnly cookies only — always returns null. */
export function getStoredTokens(): null {
  return null;
}

/** @deprecated No-op; use /api/auth/login which sets cookies server-side. */
export function setStoredTokens(_tokens: { access: string; refresh: string }): void {
  wipeLegacyTokenStorage();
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
      if (!response.ok) {
        clearStoredTokens();
        return false;
      }
      return true;
    } catch {
      clearStoredTokens();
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
  const path = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  return `${BFF_BASE}${path}`;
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
    let errBody: unknown;
    try {
      errBody = await response.json();
    } catch {
      errBody = await response.text();
    }
    throw new ApiError(response.statusText || 'Request failed', response.status, errBody);
  }

  if (response.status === 204) {
    return {} as T;
  }

  return response.json() as Promise<T>;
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
