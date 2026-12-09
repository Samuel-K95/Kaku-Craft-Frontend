import { NextResponse } from 'next/server';
import {
  clearImpersonatorCookies,
  djangoJson,
  getCookieJar,
  setSessionCookies,
} from '@/lib/auth-cookies';
import type { BackendUserPayload } from '@/types/auth';

/** Sign up then sign in; set httpOnly cookies; return user only. */
export async function POST(request: Request) {
  let body: { email?: string; full_name?: string; password?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ detail: 'Invalid JSON body.' }, { status: 400 });
  }

  const email = body.email?.trim();
  const fullName = body.full_name?.trim();
  const password = body.password;
  if (!email || !fullName || !password) {
    return NextResponse.json(
      { detail: 'full_name, email, and password are required.' },
      { status: 400 }
    );
  }

  const signup = await djangoJson('/users/auth/signup/', {
    method: 'POST',
    body: JSON.stringify({
      email,
      full_name: fullName,
      password,
    }),
  });
  const signupData = await signup.json().catch(() => ({}));
  if (!signup.ok) {
    return NextResponse.json(signupData, { status: signup.status });
  }

  const signin = await djangoJson('/users/auth/signin/', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
  const data = await signin.json().catch(() => ({}));
  if (!signin.ok) {
    return NextResponse.json(data, { status: signin.status });
  }

  const access = typeof data.access === 'string' ? data.access : '';
  const refresh = typeof data.refresh === 'string' ? data.refresh : '';
  const user = data.user as BackendUserPayload | undefined;
  if (!access || !refresh || !user?.role) {
    return NextResponse.json(
      { detail: 'Malformed login response after signup.' },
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
