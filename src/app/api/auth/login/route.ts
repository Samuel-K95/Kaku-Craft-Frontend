import { NextResponse } from 'next/server';
import {
  clearImpersonatorCookies,
  djangoJson,
  getCookieJar,
  setSessionCookies,
} from '@/lib/auth-cookies';
import type { BackendUserPayload } from '@/types/auth';

/** Sign in via Django; set httpOnly cookies; return user only (no tokens). */
export async function POST(request: Request) {
  let body: { email?: string; password?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ detail: 'Invalid JSON body.' }, { status: 400 });
  }

  const email = body.email?.trim();
  const password = body.password;
  if (!email || !password) {
    return NextResponse.json(
      { detail: 'Email and password are required.' },
      { status: 400 }
    );
  }

  const upstream = await djangoJson('/users/auth/signin/', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });

  const data = await upstream.json().catch(() => ({}));
  if (!upstream.ok) {
    return NextResponse.json(data, { status: upstream.status });
  }

  const access = typeof data.access === 'string' ? data.access : '';
  const refresh = typeof data.refresh === 'string' ? data.refresh : '';
  const user = data.user as BackendUserPayload | undefined;
  if (!access || !refresh || !user?.role) {
    return NextResponse.json(
      { detail: 'Malformed login response from API.' },
      { status: 502 }
    );
  }

  const jar = await getCookieJar();
  clearImpersonatorCookies(jar);
  setSessionCookies(jar, {
    access,
    refresh,
    role: String(user.role).toLowerCase(),
  });

  return NextResponse.json({
    user,
    role: String(user.role).toLowerCase(),
  });
}
