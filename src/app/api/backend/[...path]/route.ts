import { NextRequest, NextResponse } from 'next/server';
import {
  getCookieJar,
  readSessionTokens,
  refreshSessionCookies,
} from '@/lib/auth-cookies';
import { API_BASE_URL } from '@/lib/config';

export const runtime = 'nodejs';

const HOP_BY_HOP = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailers',
  'transfer-encoding',
  'upgrade',
  'host',
  'cookie',
  'content-length',
]);

function buildUpstreamUrl(
  pathParts: string[],
  search: string,
  pathname: string
): string | null {
  if (!pathParts.length) return null;
  if (pathParts.some((p) => p === '..' || p.includes('\\') || p.includes('/'))) {
    return null;
  }
  const joined = pathParts.map(encodeURIComponent).join('/');
  const trailing = pathname.endsWith('/') ? '/' : '';
  // Django API lives under /api; client paths are like /users/profile/
  const base = API_BASE_URL.replace(/\/$/, '');
  return `${base}/${joined}${trailing}${search || ''}`;
}

async function proxyRequest(
  request: NextRequest,
  pathParts: string[]
): Promise<Response> {
  const upstreamUrl = buildUpstreamUrl(
    pathParts,
    request.nextUrl.search,
    request.nextUrl.pathname
  );
  if (!upstreamUrl) {
    return NextResponse.json({ detail: 'Invalid path.' }, { status: 400 });
  }

  const jar = await getCookieJar();
  let { access } = readSessionTokens(jar);

  const headers = new Headers();
  request.headers.forEach((value, key) => {
    if (HOP_BY_HOP.has(key.toLowerCase())) return;
    if (key.toLowerCase() === 'authorization') return;
    headers.set(key, value);
  });

  if (access) {
    headers.set('Authorization', `Bearer ${access}`);
  }

  const method = request.method.toUpperCase();
  const hasBody = !['GET', 'HEAD'].includes(method);
  const body = hasBody ? await request.arrayBuffer() : undefined;

  let upstream = await fetch(upstreamUrl, {
    method,
    headers,
    body: body && body.byteLength > 0 ? body : undefined,
    cache: 'no-store',
    redirect: 'manual',
  });

  if (upstream.status === 401) {
    const refreshed = await refreshSessionCookies(jar);
    if (refreshed?.access) {
      headers.set('Authorization', `Bearer ${refreshed.access}`);
      upstream = await fetch(upstreamUrl, {
        method,
        headers,
        body: body && body.byteLength > 0 ? body : undefined,
        cache: 'no-store',
        redirect: 'manual',
      });
    }
  }

  const responseHeaders = new Headers();
  upstream.headers.forEach((value, key) => {
    const lower = key.toLowerCase();
    if (HOP_BY_HOP.has(lower)) return;
    if (lower === 'set-cookie') return;
    responseHeaders.set(key, value);
  });

  return new NextResponse(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: responseHeaders,
  });
}

type RouteCtx = { params: Promise<{ path: string[] }> };

async function handle(request: NextRequest, ctx: RouteCtx) {
  const { path } = await ctx.params;
  return proxyRequest(request, path || []);
}

export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const PATCH = handle;
export const DELETE = handle;
export const OPTIONS = handle;
