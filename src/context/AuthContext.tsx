'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  AuthTokens,
  User,
  BackendUserPayload,
  LoginResponse,
  RegisterResponse,
} from '@/types/auth';
import {
  api,
  clearStoredTokens,
  getStoredTokens,
  mapBackendUser,
  normalizeError,
  setStoredTokens,
} from '@/lib/api';
import { clearServerSession, establishServerSession } from '@/lib/auth-session';

export type AuthUser = User;

const IMPERSONATOR_KEY = 'kaku_impersonator_tokens';

interface ImpersonateResponse {
  access: string;
  refresh: string;
  impersonating: BackendUserPayload;
  impersonator_id?: number;
}

interface AuthContextValue {
  user: AuthUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  isImpersonating: boolean;
  login: (
    email: string,
    password: string
  ) => Promise<{ ok: true; user: AuthUser } | { ok: false; error: string }>;
  register: (data: {
    fullName: string;
    email: string;
    password: string;
  }) => Promise<{ ok: true; user?: AuthUser } | { ok: false; error: string }>;
  logout: () => void;
  refreshProfile: () => Promise<void>;
  impersonate: (
    targetEmail: string
  ) => Promise<{ ok: true; user: AuthUser } | { ok: false; error: string }>;
  stopImpersonating: () => Promise<{ ok: true; user: AuthUser } | { ok: false; error: string }>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function readImpersonatorTokens(): AuthTokens | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(IMPERSONATOR_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthTokens;
    if (!parsed?.access || !parsed?.refresh) return null;
    return parsed;
  } catch {
    return null;
  }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isImpersonating, setIsImpersonating] = useState(false);

  const refreshProfile = useCallback(async () => {
    const tokens = getStoredTokens();
    if (!tokens?.access) {
      setUser(null);
      setIsImpersonating(false);
      setIsLoading(false);
      return;
    }
    try {
      const data = await api.get<BackendUserPayload>('/users/profile/');
      setUser(mapBackendUser(data));
      setIsImpersonating(Boolean(readImpersonatorTokens()));
      const fresh = getStoredTokens() || tokens;
      await establishServerSession(fresh);
    } catch {
      setUser(null);
      setIsImpersonating(false);
      clearStoredTokens();
      await clearServerSession();
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshProfile();

    const handleLogout = () => {
      setUser(null);
      setIsImpersonating(false);
      if (typeof window !== 'undefined') {
        sessionStorage.removeItem(IMPERSONATOR_KEY);
      }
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
      const data = await api.post<LoginResponse>(
        '/users/auth/signin/',
        { email: email.trim(), password },
        { requiresAuth: false }
      );

      if (typeof window !== 'undefined') {
        sessionStorage.removeItem(IMPERSONATOR_KEY);
      }
      setStoredTokens({ access: data.access, refresh: data.refresh });
      const session = await establishServerSession({
        access: data.access,
        refresh: data.refresh,
      });
      if (!session.ok) {
        clearStoredTokens();
        return { ok: false as const, error: session.error };
      }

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
        await api.post<RegisterResponse>(
          '/users/auth/signup/',
          {
            email,
            full_name: fullName,
            password,
          },
          { requiresAuth: false }
        );

        return await login(email, password);
      } catch (err) {
        return { ok: false as const, error: normalizeError(err) };
      }
    },
    [login]
  );

  const logout = useCallback(() => {
    if (typeof window !== 'undefined') {
      sessionStorage.removeItem(IMPERSONATOR_KEY);
    }
    void clearServerSession();
    clearStoredTokens();
    setUser(null);
    setIsImpersonating(false);
  }, []);

  const impersonate = useCallback(async (targetEmail: string) => {
    const current = getStoredTokens();
    if (!current) {
      return { ok: false as const, error: 'You must be signed in to impersonate.' };
    }
    try {
      const data = await api.post<ImpersonateResponse>('/users/auth/impersonate/', {
        target_email: targetEmail.trim(),
      });
      if (typeof window !== 'undefined') {
        sessionStorage.setItem(IMPERSONATOR_KEY, JSON.stringify(current));
      }
      setStoredTokens({ access: data.access, refresh: data.refresh });
      const session = await establishServerSession({
        access: data.access,
        refresh: data.refresh,
      });
      if (!session.ok) {
        setStoredTokens(current);
        await establishServerSession(current);
        sessionStorage.removeItem(IMPERSONATOR_KEY);
        return { ok: false as const, error: session.error };
      }
      const targetUser = mapBackendUser(data.impersonating);
      setUser(targetUser);
      setIsImpersonating(true);
      return { ok: true as const, user: targetUser };
    } catch (err) {
      return { ok: false as const, error: normalizeError(err) };
    }
  }, []);

  const stopImpersonating = useCallback(async () => {
    const original = readImpersonatorTokens();
    if (!original) {
      return { ok: false as const, error: 'No impersonation session to restore.' };
    }
    try {
      setStoredTokens(original);
      const session = await establishServerSession(original);
      if (!session.ok) {
        return { ok: false as const, error: session.error };
      }
      const data = await api.get<BackendUserPayload>('/users/profile/');
      const restored = mapBackendUser(data);
      setUser(restored);
      setIsImpersonating(false);
      sessionStorage.removeItem(IMPERSONATOR_KEY);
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
