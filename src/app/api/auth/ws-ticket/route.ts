import { NextResponse } from 'next/server';
import {
  getCookieJar,
  readSessionTokens,
  refreshSessionCookies,
} from '@/lib/auth-cookies';

/**
 * One-shot access token for WebSocket handshake (held in memory only by the client).
 * Prefer refreshing first when access is missing/expired.
 */
export async function GET() {
  const jar = await getCookieJar();
  let { access, refresh } = readSessionTokens(jar);

  if (!access && refresh) {
    const tokens = await refreshSessionCookies(jar);
    access = tokens?.access;
  }

  if (!access) {
    return NextResponse.json({ detail: 'Not authenticated.' }, { status: 401 });
  }

  return NextResponse.json({ access });
}
