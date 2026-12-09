/** Cookie names shared by the session API route and Next middleware. */
export const AUTH_COOKIE_ACCESS = 'kaku_access';
export const AUTH_COOKIE_REFRESH = 'kaku_refresh';
export const AUTH_COOKIE_ROLE = 'kaku_role';

export const ADMIN_ROLES = new Set(['admin', 'super_admin', 'system_admin']);
export const EXPERT_ROLES = new Set(['expert']);

export function isAdminRole(role?: string | null): boolean {
  if (!role) return false;
  return ADMIN_ROLES.has(role.toLowerCase());
}

export function isExpertRole(role?: string | null): boolean {
  if (!role) return false;
  return EXPERT_ROLES.has(role.toLowerCase()) || isAdminRole(role);
}

/** Wipe legacy JWT keys left over from pre-BFF clients. */
export function wipeLegacyTokenStorage(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem('kaku_access_token');
    window.localStorage.removeItem('kaku_refresh_token');
    window.sessionStorage.removeItem('kaku_impersonator_tokens');
  } catch {
    // ignore
  }
}

export async function clearServerSession(): Promise<void> {
  try {
    await fetch('/api/auth/session', { method: 'DELETE', credentials: 'include' });
  } catch {
    // best-effort
  }
}

export async function probeServerSession(): Promise<{
  authenticated: boolean;
  role?: string;
  hasAccess?: boolean;
  impersonating?: boolean;
}> {
  try {
    const res = await fetch('/api/auth/session', {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
    });
    if (!res.ok) return { authenticated: false };
    return (await res.json()) as {
      authenticated: boolean;
      role?: string;
      hasAccess?: boolean;
      impersonating?: boolean;
    };
  } catch {
    return { authenticated: false };
  }
}
