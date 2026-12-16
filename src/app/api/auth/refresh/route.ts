import { NextResponse } from 'next/server';
import {
  ACCESS_COOKIE_MAX_AGE,
  REFRESH_COOKIE_MAX_AGE,
  cookieBase,
  getCookieJar,
  refreshSessionCookies,
} from '@/lib/auth-cookies';
import {
  AUTH_COOKIE_ACCESS,
  AUTH_COOKIE_REFRESH,
  AUTH_COOKIE_ROLE,
} from '@/lib/auth-session';

/** Rotate access cookie from httpOnly refresh cookie. No tokens in response body. */
export async function POST() {
  const jar = await getCookieJar();
  const tokens = await refreshSessionCookies(jar);
  if (!tokens) {
    return NextResponse.json({ detail: 'Session expired. Please sign in again.' }, { status: 401 });
  }

  const response = NextResponse.json({ ok: true, role: tokens.role });
  response.cookies.set(AUTH_COOKIE_ACCESS, tokens.access, {
    ...cookieBase,
    maxAge: ACCESS_COOKIE_MAX_AGE,
  });
  response.cookies.set(AUTH_COOKIE_REFRESH, tokens.refresh, {
    ...cookieBase,
    maxAge: REFRESH_COOKIE_MAX_AGE,
  });
  response.cookies.set(AUTH_COOKIE_ROLE, tokens.role, {
    ...cookieBase,
    maxAge: REFRESH_COOKIE_MAX_AGE,
  });
  return response;
}
