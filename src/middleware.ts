import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import {
  AUTH_COOKIE_ACCESS,
  AUTH_COOKIE_REFRESH,
  AUTH_COOKIE_ROLE,
  isAdminRole,
  isExpertRole,
} from '@/lib/auth-session';

function redirectToSignIn(request: NextRequest) {
  const url = request.nextUrl.clone();
  url.pathname = '/signin';
  const next = `${request.nextUrl.pathname}${request.nextUrl.search}`;
  url.search = '';
  url.searchParams.set('next', next);
  return NextResponse.redirect(url);
}

function redirectToAccount(request: NextRequest) {
  const url = request.nextUrl.clone();
  url.pathname = '/account';
  url.search = '';
  return NextResponse.redirect(url);
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const access = request.cookies.get(AUTH_COOKIE_ACCESS)?.value;
  const refresh = request.cookies.get(AUTH_COOKIE_REFRESH)?.value;
  const role = request.cookies.get(AUTH_COOKIE_ROLE)?.value;
  // Refresh cookie alone is enough to enter; AuthContext/BFF refresh access.
  const isAuthed = Boolean(access || refresh);

  const needsAuth =
    pathname.startsWith('/account') ||
    pathname.startsWith('/checkout') ||
    pathname.startsWith('/admin') ||
    pathname.startsWith('/expert');

  if (needsAuth && !isAuthed) {
    return redirectToSignIn(request);
  }

  // Role cookie may be briefly missing while access is refreshing; only
  // hard-block when we know the role and it is insufficient.
  if (pathname.startsWith('/admin') && role && !isAdminRole(role)) {
    return isAuthed ? redirectToAccount(request) : redirectToSignIn(request);
  }

  if (pathname.startsWith('/expert') && role && !isExpertRole(role)) {
    return isAuthed ? redirectToAccount(request) : redirectToSignIn(request);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/account',
    '/account/:path*',
    '/checkout',
    '/checkout/:path*',
    '/admin',
    '/admin/:path*',
    '/expert',
    '/expert/:path*',
  ],
};
