import { NextResponse } from 'next/server';
import { djangoJson } from '@/lib/auth-cookies';

export async function POST(request: Request) {
  let body: { email?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ detail: 'Invalid JSON body.' }, { status: 400 });
  }
  const email = body.email?.trim();
  if (!email) {
    return NextResponse.json({ detail: 'email is required.' }, { status: 400 });
  }
  const upstream = await djangoJson('/users/auth/resend-verification/', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
  const data = await upstream.json().catch(() => ({}));
  return NextResponse.json(data, { status: upstream.status });
}
