import { MockUser } from '@/types';
import { User } from '@/types/auth';
import { isAdminRole, isExpertRole } from '@/lib/auth-session';

export type RoleLike = MockUser | User | null | undefined;

export function isAdminUser(user?: RoleLike): boolean {
  if (!user) return false;
  return isAdminRole(String(user.role));
}

/** True only for the expert role (admins are separate — OR with isAdminUser for desk access). */
export function isExpertUser(user?: RoleLike): boolean {
  if (!user) return false;
  return String(user.role).toLowerCase() === 'expert';
}

/** Expert desk access: experts and admins (matches middleware). */
export function canAccessExpertDesk(user?: RoleLike): boolean {
  if (!user) return false;
  return isExpertRole(String(user.role));
}
