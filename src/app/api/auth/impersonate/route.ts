import { NextResponse } from 'next/server';
import {
  clearImpersonatorCookies,
  djangoJson,
  getCookieJar,
  readSessionTokens,
  setSessionCookies,
  stashImpersonatorCookies,
  verifyAccessToken,
} from '@/lib/auth-cookies';
import type { BackendUserPayload } from '@/types/auth';

/** Stash current session, switch to target user cookies; return user only. */
export async function POST(request: Request) {
  let body: { target_email?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ detail: 'Invalid JSON body.' }, { status: 400 });
  }

  const targetEmail = body.target_email?.trim();
  if (!targetEmail) {
    return NextResponse.json({ detail: 'target_email is required.' }, { status: 400 });
  }

  const jar = await getCookieJar();
  const { access } = readSessionTokens(jar);
  if (!access) {
    return NextResponse.json({ detail: 'You must be signed in to impersonate.' }, { status: 401 });
  }

  const actor = await verifyAccessToken(access);
  if (!actor || actor.role !== 'system_admin') {
    return NextResponse.json(
      { detail: 'You do not have permission to impersonate users.' },
      { status: 403 }
    );
  }

  if (!stashImpersonatorCookies(jar)) {
    return NextResponse.json({ detail: 'Could not stash current session.' }, { status: 400 });
  }

  const upstream = await djangoJson('/users/auth/impersonate/', {
    method: 'POST',
    access,
    body: JSON.stringify({ target_email: targetEmail }),
  });
  const data = await upstream.json().catch(() => ({}));
  if (!upstream.ok) {
    clearImpersonatorCookies(jar);
    return NextResponse.json(data, { status: upstream.status });
  }

  const nextAccess = typeof data.access === 'string' ? data.access : '';
  const nextRefresh = typeof data.refresh === 'string' ? data.refresh : '';
  const user = data.impersonating as BackendUserPayload | undefined;
  if (!nextAccess || !nextRefresh || !user?.role) {
    return NextResponse.json(
      { detail: 'Malformed impersonation response from API.' },
      { status: 502 }
    );
  }

  setSessionCookies(jar, {
    access: nextAccess,
    refresh: nextRefresh,
    role: String(user.role).toLowerCase(),
  });

  return NextResponse.json({
    user,
    role: String(user.role).toLowerCase(),
    impersonator_id: data.impersonator_id,
  });
}
