import { NextResponse } from 'next/server';
import { AUTH_COOKIE_ACCESS } from '@/lib/auth-session';
import {
  getCookieJar,
  restoreImpersonatorCookies,
  verifyAccessToken,
} from '@/lib/auth-cookies';

/** Restore stashed impersonator session cookies after impersonation. */
export async function POST() {
  const jar = await getCookieJar();
  if (!restoreImpersonatorCookies(jar)) {
    return NextResponse.json(
      { detail: 'No impersonation session to restore.' },
      { status: 400 }
    );
  }

  const restoredAccess = jar.get(AUTH_COOKIE_ACCESS)?.value;
  if (!restoredAccess) {
    return NextResponse.json({ detail: 'Failed to restore session.' }, { status: 500 });
  }

  const verified = await verifyAccessToken(restoredAccess);
  if (!verified?.user) {
    return NextResponse.json({ detail: 'Restored session is invalid.' }, { status: 401 });
  }

  return NextResponse.json({
    user: verified.user,
    role: verified.role,
  });
}
