import { NextResponse } from 'next/server';
import { djangoJson } from '@/lib/auth-cookies';

export async function POST(request: Request) {
  let body: { email?: string; code?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ detail: 'Invalid JSON body.' }, { status: 400 });
  }
  const email = body.email?.trim();
  const code = body.code?.trim();
  if (!email || !code) {
    return NextResponse.json({ detail: 'email and code are required.' }, { status: 400 });
  }
  const upstream = await djangoJson('/users/auth/verify-email/', {
    method: 'POST',
    body: JSON.stringify({ email, code }),
  });
  const data = await upstream.json().catch(() => ({}));
  return NextResponse.json(data, { status: upstream.status });
}
