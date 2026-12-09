import { cookies } from 'next/headers';
import {
  AUTH_COOKIE_ACCESS,
  AUTH_COOKIE_REFRESH,
  AUTH_COOKIE_ROLE,
} from '@/lib/auth-session';
import { API_BASE_URL } from '@/lib/config';

/** Match Backend SIMPLE_JWT lifetimes. */
export const ACCESS_COOKIE_MAX_AGE = 60 * 60; // 1 hour
export const REFRESH_COOKIE_MAX_AGE = 60 * 60 * 24; // 1 day

export const AUTH_COOKIE_IMP_ACCESS = 'kaku_imp_access';
export const AUTH_COOKIE_IMP_REFRESH = 'kaku_imp_refresh';
export const AUTH_COOKIE_IMP_ROLE = 'kaku_imp_role';

export const cookieBase = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  path: '/',
};

type CookieJar = Awaited<ReturnType<typeof cookies>>;

export async function getCookieJar(): Promise<CookieJar> {
  return cookies();
}

export function readSessionTokens(jar: CookieJar): {
  access?: string;
  refresh?: string;
  role?: string;
} {
  return {
    access: jar.get(AUTH_COOKIE_ACCESS)?.value,
    refresh: jar.get(AUTH_COOKIE_REFRESH)?.value,
    role: jar.get(AUTH_COOKIE_ROLE)?.value,
  };
}

export function setSessionCookies(
  jar: CookieJar,
  tokens: { access: string; refresh: string; role: string }
): void {
  jar.set(AUTH_COOKIE_ACCESS, tokens.access, {
    ...cookieBase,
    maxAge: ACCESS_COOKIE_MAX_AGE,
  });
  jar.set(AUTH_COOKIE_REFRESH, tokens.refresh, {
    ...cookieBase,
    maxAge: REFRESH_COOKIE_MAX_AGE,
  });
  jar.set(AUTH_COOKIE_ROLE, tokens.role, {
    ...cookieBase,
    maxAge: REFRESH_COOKIE_MAX_AGE,
  });
}

export function clearSessionCookies(jar: CookieJar): void {
  jar.set(AUTH_COOKIE_ACCESS, '', { ...cookieBase, maxAge: 0 });
  jar.set(AUTH_COOKIE_REFRESH, '', { ...cookieBase, maxAge: 0 });
  jar.set(AUTH_COOKIE_ROLE, '', { ...cookieBase, maxAge: 0 });
}

export function stashImpersonatorCookies(jar: CookieJar): boolean {
  const { access, refresh, role } = readSessionTokens(jar);
  if (!access || !refresh || !role) return false;
  jar.set(AUTH_COOKIE_IMP_ACCESS, access, {
    ...cookieBase,
    maxAge: REFRESH_COOKIE_MAX_AGE,
  });
  jar.set(AUTH_COOKIE_IMP_REFRESH, refresh, {
    ...cookieBase,
    maxAge: REFRESH_COOKIE_MAX_AGE,
  });
  jar.set(AUTH_COOKIE_IMP_ROLE, role, {
    ...cookieBase,
    maxAge: REFRESH_COOKIE_MAX_AGE,
  });
  return true;
}

export function clearImpersonatorCookies(jar: CookieJar): void {
  jar.set(AUTH_COOKIE_IMP_ACCESS, '', { ...cookieBase, maxAge: 0 });
  jar.set(AUTH_COOKIE_IMP_REFRESH, '', { ...cookieBase, maxAge: 0 });
  jar.set(AUTH_COOKIE_IMP_ROLE, '', { ...cookieBase, maxAge: 0 });
}

export function restoreImpersonatorCookies(jar: CookieJar): boolean {
  const access = jar.get(AUTH_COOKIE_IMP_ACCESS)?.value;
  const refresh = jar.get(AUTH_COOKIE_IMP_REFRESH)?.value;
  const role = jar.get(AUTH_COOKIE_IMP_ROLE)?.value;
  if (!access || !refresh || !role) return false;
  setSessionCookies(jar, { access, refresh, role });
  clearImpersonatorCookies(jar);
  return true;
}

export function hasImpersonatorCookies(jar: CookieJar): boolean {
  return Boolean(
    jar.get(AUTH_COOKIE_IMP_ACCESS)?.value && jar.get(AUTH_COOKIE_IMP_REFRESH)?.value
  );
}

export async function verifyAccessToken(
  access: string
): Promise<{ role: string; user?: Record<string, unknown> } | null> {
  try {
    const res = await fetch(`${API_BASE_URL}/users/profile/`, {
      headers: { Authorization: `Bearer ${access}` },
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { role?: string } & Record<string, unknown>;
    if (!data.role) return null;
    return { role: String(data.role).toLowerCase(), user: data };
  } catch {
    return null;
  }
}

/** Refresh access (and optionally refresh) using the refresh cookie. Updates jar. */
export async function refreshSessionCookies(
  jar: CookieJar
): Promise<{ access: string; refresh: string; role: string } | null> {
  const refresh = jar.get(AUTH_COOKIE_REFRESH)?.value;
  const role = jar.get(AUTH_COOKIE_ROLE)?.value;
  if (!refresh) return null;

  try {
    const res = await fetch(`${API_BASE_URL}/users/auth/refresh/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh }),
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { access?: string; refresh?: string };
    if (!data.access) return null;

    const nextRefresh = data.refresh || refresh;
    let nextRole = role || '';
    if (!nextRole) {
      const verified = await verifyAccessToken(data.access);
      if (!verified) return null;
      nextRole = verified.role;
    }

    const tokens = { access: data.access, refresh: nextRefresh, role: nextRole };
    setSessionCookies(jar, tokens);
    return tokens;
  } catch {
    return null;
  }
}

export async function djangoJson(
  path: string,
  init: RequestInit & { access?: string } = {}
): Promise<Response> {
  const { access, headers: initHeaders, ...rest } = init;
  const headers = new Headers(initHeaders);
  if (access) headers.set('Authorization', `Bearer ${access}`);
  if (!headers.has('Content-Type') && rest.body && !(rest.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  const url = path.startsWith('http') ? path : `${API_BASE_URL}${path}`;
  return fetch(url, { ...rest, headers, cache: 'no-store' });
}
