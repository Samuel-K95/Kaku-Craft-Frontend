import { NextResponse } from 'next/server';
import { djangoJson } from '@/lib/auth-cookies';

/** Public signup — creates an unverified account; does not set session cookies. */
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
  return NextResponse.json(signupData, { status: signup.status });
}
