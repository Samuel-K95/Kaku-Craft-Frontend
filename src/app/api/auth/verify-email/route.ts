import { NextResponse } from 'next/server';
import { djangoJson } from '@/lib/auth-cookies';

export async function POST(request: Request) {
  let body: { token?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ detail: 'Invalid JSON body.' }, { status: 400 });
  }
  const token = body.token?.trim();
  if (!token) {
    return NextResponse.json({ detail: 'token is required.' }, { status: 400 });
  }
  const upstream = await djangoJson('/users/auth/verify-email/', {
    method: 'POST',
    body: JSON.stringify({ token }),
  });
  const data = await upstream.json().catch(() => ({}));
  return NextResponse.json(data, { status: upstream.status });
}
