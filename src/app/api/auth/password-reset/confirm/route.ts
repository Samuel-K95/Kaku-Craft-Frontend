import { NextResponse } from 'next/server';
import { djangoJson } from '@/lib/auth-cookies';

export async function POST(request: Request) {
  let body: { token?: string; new_password?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ detail: 'Invalid JSON body.' }, { status: 400 });
  }
  const token = body.token?.trim();
  const newPassword = body.new_password;
  if (!token || !newPassword) {
    return NextResponse.json(
      { detail: 'token and new_password are required.' },
      { status: 400 }
    );
  }
  const upstream = await djangoJson('/users/auth/password-reset/confirm/', {
    method: 'POST',
    body: JSON.stringify({ token, new_password: newPassword }),
  });
  const data = await upstream.json().catch(() => ({}));
  return NextResponse.json(data, { status: upstream.status });
}
