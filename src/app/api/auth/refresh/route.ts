import { NextResponse } from 'next/server';
import { getCookieJar, refreshSessionCookies } from '@/lib/auth-cookies';

/** Rotate access cookie from httpOnly refresh cookie. No tokens in response body. */
export async function POST() {
  const jar = await getCookieJar();
  const tokens = await refreshSessionCookies(jar);
  if (!tokens) {
    return NextResponse.json({ detail: 'Session expired. Please sign in again.' }, { status: 401 });
  }
  return NextResponse.json({ ok: true, role: tokens.role });
}
