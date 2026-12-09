import { NextResponse } from 'next/server';
import {
  clearImpersonatorCookies,
  clearSessionCookies,
  getCookieJar,
  hasImpersonatorCookies,
  readSessionTokens,
  setSessionCookies,
  verifyAccessToken,
} from '@/lib/auth-cookies';

/**
 * Legacy/manual session establish (still used if needed).
 * Prefer /api/auth/login which never returns tokens to the browser.
 */
export async function POST(request: Request) {
  let body: { access?: string; refresh?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ detail: 'Invalid JSON body.' }, { status: 400 });
  }

  const access = body.access?.trim();
  const refresh = body.refresh?.trim();
  if (!access || !refresh) {
    return NextResponse.json({ detail: 'access and refresh are required.' }, { status: 400 });
  }

  const verified = await verifyAccessToken(access);
  if (!verified) {
    return NextResponse.json({ detail: 'Invalid or expired access token.' }, { status: 401 });
  }

  const jar = await getCookieJar();
  setSessionCookies(jar, { access, refresh, role: verified.role });
  return NextResponse.json({ ok: true, role: verified.role });
}

/** Clear session (+ impersonator) cookies on logout. */
export async function DELETE() {
  const jar = await getCookieJar();
  clearSessionCookies(jar);
  clearImpersonatorCookies(jar);
  return NextResponse.json({ ok: true });
}

/** Lightweight session probe for client hydration (no token leakage). */
export async function GET() {
  const jar = await getCookieJar();
  const { access, refresh, role } = readSessionTokens(jar);
  // Refresh (+ optional role) is enough — client/BFF can mint a fresh access cookie.
  const authenticated = Boolean(access || refresh);
  return NextResponse.json({
    authenticated,
    role: role || undefined,
    hasAccess: Boolean(access),
    impersonating: hasImpersonatorCookies(jar),
  });
}
