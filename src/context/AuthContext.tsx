'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { User, BackendUserPayload } from '@/types/auth';
import {
  ApiError,
  api,
  clearStoredTokens,
  mapBackendUser,
  normalizeError,
} from '@/lib/api';
import { probeServerSession, wipeLegacyTokenStorage } from '@/lib/auth-session';

export type AuthUser = User;

interface AuthContextValue {
  user: AuthUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  isImpersonating: boolean;
  login: (
    email: string,
    password: string
  ) => Promise<
    | { ok: true; user: AuthUser }
    | { ok: false; error: string; code?: string }
  >;
  register: (data: {
    fullName: string;
    email: string;
    password: string;
  }) => Promise<
    | { ok: true; needsVerification: true; email: string }
    | { ok: true; user: AuthUser }
    | { ok: false; error: string }
  >;
  logout: () => void;
  refreshProfile: () => Promise<void>;
  impersonate: (
    targetEmail: string
  ) => Promise<{ ok: true; user: AuthUser } | { ok: false; error: string }>;
  stopImpersonating: () => Promise<{ ok: true; user: AuthUser } | { ok: false; error: string }>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isImpersonating, setIsImpersonating] = useState(false);

  const refreshProfile = useCallback(async () => {
    wipeLegacyTokenStorage();
    try {
      const session = await probeServerSession();
      if (!session.authenticated) {
        setUser(null);
        setIsImpersonating(false);
        return;
      }

      // Access may be expired while refresh cookie is valid — mint a fresh one.
      if (!session.hasAccess) {
        const refreshed = await fetch('/api/auth/refresh', {
          method: 'POST',
          credentials: 'include',
        });
        if (!refreshed.ok) {
          setUser(null);
          setIsImpersonating(false);
          clearStoredTokens();
          return;
        }
      }

      const data = await api.get<BackendUserPayload>('/users/profile/');
      setUser(mapBackendUser(data));
      setIsImpersonating(Boolean(session.impersonating));
    } catch (err) {
      const status = err instanceof ApiError ? err.status : 0;
      if (status === 401 || status === 403) {
        setUser(null);
        setIsImpersonating(false);
        clearStoredTokens();
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshProfile();

    const handleLogout = () => {
      setUser(null);
      setIsImpersonating(false);
    };

    window.addEventListener('auth:logout', handleLogout);
    return () => {
      window.removeEventListener('auth:logout', handleLogout);
    };
  }, [refreshProfile]);

  const login = useCallback(async (email: string, password: string) => {
    if (!email.trim() || !password.trim()) {
      return { ok: false as const, error: 'Please enter your email and password.' };
    }

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        user?: BackendUserPayload;
        detail?: string | { detail?: string; code?: string };
        code?: string;
      };
      if (!res.ok || !data.user) {
        const nested =
          data.detail && typeof data.detail === 'object' ? data.detail : null;
        const error =
          typeof data.detail === 'string'
            ? data.detail
            : typeof nested?.detail === 'string'
              ? nested.detail
              : normalizeError(new ApiError('Login failed', res.status, data));
        const code =
          (typeof nested?.code === 'string' && nested.code) ||
          (typeof data.code === 'string' && data.code) ||
          undefined;
        return { ok: false as const, error, code };
      }
      wipeLegacyTokenStorage();
      const loggedInUser = mapBackendUser(data.user);
      setUser(loggedInUser);
      setIsImpersonating(false);
      return { ok: true as const, user: loggedInUser };
    } catch (err) {
      return { ok: false as const, error: normalizeError(err) };
    }
  }, []);

  const register = useCallback(
    async (data: { fullName: string; email: string; password: string }) => {
      const email = data.email.trim();
      const fullName = data.fullName.trim();
      const password = data.password;

      if (!fullName || !email || !password) {
        return { ok: false as const, error: 'Please fill in all fields.' };
      }
      if (password.length < 8) {
        return { ok: false as const, error: 'Password must be at least 8 characters long.' };
      }

      try {
        const res = await fetch('/api/auth/register', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email,
            full_name: fullName,
            password,
          }),
        });
        const payload = (await res.json().catch(() => ({}))) as {
          user?: BackendUserPayload;
          detail?: string;
          email?: string;
          needs_verification?: boolean;
        };
        if (!res.ok) {
          return {
            ok: false as const,
            error:
              typeof payload.detail === 'string'
                ? payload.detail
                : normalizeError(new ApiError('Register failed', res.status, payload)),
          };
        }
        if (payload.needs_verification) {
          return {
            ok: true as const,
            needsVerification: true as const,
            email: payload.email || email,
          };
        }
        if (payload.user) {
          wipeLegacyTokenStorage();
          const loggedInUser = mapBackendUser(payload.user);
          setUser(loggedInUser);
          setIsImpersonating(false);
          return { ok: true as const, user: loggedInUser };
        }
        return {
          ok: false as const,
          error: 'Unexpected response from registration.',
        };
      } catch (err) {
        return { ok: false as const, error: normalizeError(err) };
      }
    },
    []
  );

  const logout = useCallback(() => {
    // Single path: wipe legacy storage, clear httpOnly cookies, notify listeners.
    clearStoredTokens();
    setUser(null);
    setIsImpersonating(false);
  }, []);

  const impersonate = useCallback(async (targetEmail: string) => {
    try {
      const res = await fetch('/api/auth/impersonate', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target_email: targetEmail.trim() }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        user?: BackendUserPayload;
        detail?: string;
      };
      if (!res.ok || !data.user) {
        return {
          ok: false as const,
          error:
            typeof data.detail === 'string'
              ? data.detail
              : normalizeError(new ApiError('Impersonate failed', res.status, data)),
        };
      }
      const targetUser = mapBackendUser(data.user);
      setUser(targetUser);
      setIsImpersonating(true);
      return { ok: true as const, user: targetUser };
    } catch (err) {
      return { ok: false as const, error: normalizeError(err) };
    }
  }, []);

  const stopImpersonating = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/stop-impersonate', {
        method: 'POST',
        credentials: 'include',
      });
      const data = (await res.json().catch(() => ({}))) as {
        user?: BackendUserPayload;
        detail?: string;
      };
      if (!res.ok || !data.user) {
        return {
          ok: false as const,
          error:
            typeof data.detail === 'string'
              ? data.detail
              : normalizeError(new ApiError('Stop impersonate failed', res.status, data)),
        };
      }
      const restored = mapBackendUser(data.user);
      setUser(restored);
      setIsImpersonating(false);
      return { ok: true as const, user: restored };
    } catch (err) {
      return { ok: false as const, error: normalizeError(err) };
    }
  }, []);

  const value = useMemo(
    () => ({
      user,
      isAuthenticated: !!user,
      isLoading,
      isImpersonating,
      login,
      register,
      logout,
      refreshProfile,
      impersonate,
      stopImpersonating,
    }),
    [
      user,
      isLoading,
      isImpersonating,
      login,
      register,
      logout,
      refreshProfile,
      impersonate,
      stopImpersonating,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
