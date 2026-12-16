import { NextRequest, NextResponse } from 'next/server';
import {
  ACCESS_COOKIE_MAX_AGE,
  REFRESH_COOKIE_MAX_AGE,
  cookieBase,
  getCookieJar,
  readSessionTokens,
  refreshSessionCookies,
} from '@/lib/auth-cookies';
import {
  AUTH_COOKIE_ACCESS,
  AUTH_COOKIE_REFRESH,
  AUTH_COOKIE_ROLE,
} from '@/lib/auth-session';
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

function buildUpstreamUrl(pathParts: string[], search: string): string | null {
  const parts = pathParts.filter((p) => p.length > 0);
  if (!parts.length) return null;
  if (parts.some((p) => p === '..' || p.includes('\\') || p.includes('/'))) {
    return null;
  }
  const joined = parts.map(encodeURIComponent).join('/');
  // Always trailing-slash Django routes. Next's catch-all strips the slash from
  // the incoming pathname, and POST without a slash raises APPEND_SLASH 500.
  const base = API_BASE_URL.replace(/\/$/, '');
  return `${base}/${joined}/${search || ''}`;
}

function attachSessionCookies(
  response: NextResponse,
  tokens: { access: string; refresh: string; role: string }
) {
  // Explicit Set-Cookie on the proxied response — cookies().set() alone is
  // unreliable when returning a manually constructed NextResponse body stream.
  response.cookies.set(AUTH_COOKIE_ACCESS, tokens.access, {
    ...cookieBase,
    maxAge: ACCESS_COOKIE_MAX_AGE,
  });
  response.cookies.set(AUTH_COOKIE_REFRESH, tokens.refresh, {
    ...cookieBase,
    maxAge: REFRESH_COOKIE_MAX_AGE,
  });
  response.cookies.set(AUTH_COOKIE_ROLE, tokens.role, {
    ...cookieBase,
    maxAge: REFRESH_COOKIE_MAX_AGE,
  });
}

async function proxyRequest(
  request: NextRequest,
  pathParts: string[]
): Promise<Response> {
  const upstreamUrl = buildUpstreamUrl(pathParts, request.nextUrl.search);
  if (!upstreamUrl) {
    return NextResponse.json({ detail: 'Invalid path.' }, { status: 400 });
  }

  const jar = await getCookieJar();
  let { access, refresh } = readSessionTokens(jar);
  let rotated: { access: string; refresh: string; role: string } | null = null;

  // Access cookie gone / expired while refresh still valid — mint before calling Django.
  if (!access && refresh) {
    rotated = await refreshSessionCookies(jar);
    if (rotated?.access) {
      access = rotated.access;
      refresh = rotated.refresh;
    }
  }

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

  const upstreamInit: RequestInit = {
    method,
    headers,
    body: body && body.byteLength > 0 ? body : undefined,
    cache: 'no-store',
    // Follow redirects (e.g. Django APPEND_SLASH). Manual redirects would send
    // the browser to the Django origin and break same-origin BFF fetches.
    redirect: 'follow',
  };

  let upstream: Response;
  try {
    upstream = await fetch(upstreamUrl, upstreamInit);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Upstream unreachable';
    return NextResponse.json(
      { detail: `Backend unavailable: ${message}` },
      { status: 502 }
    );
  }

  if (upstream.status === 401 && refresh) {
    rotated = await refreshSessionCookies(jar);
    if (rotated?.access) {
      headers.set('Authorization', `Bearer ${rotated.access}`);
      try {
        upstream = await fetch(upstreamUrl, {
          ...upstreamInit,
          headers,
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Upstream unreachable';
        return NextResponse.json(
          { detail: `Backend unavailable after refresh: ${message}` },
          { status: 502 }
        );
      }
    }
  }

  const responseHeaders = new Headers();
  upstream.headers.forEach((value, key) => {
    const lower = key.toLowerCase();
    if (HOP_BY_HOP.has(lower)) return;
    if (lower === 'set-cookie') return;
    if (lower === 'location') return;
    responseHeaders.set(key, value);
  });

  const response = new NextResponse(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: responseHeaders,
  });

  if (rotated) {
    attachSessionCookies(response, rotated);
  }

  return response;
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
