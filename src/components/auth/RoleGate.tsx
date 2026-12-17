'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { LoadingState } from '@/components/ui/LoadingSpinner';
import { useAuth } from '@/context/AuthContext';
import { canAccessExpertDesk, isAdminUser, RoleLike } from '@/lib/roles';

type GateMode = 'admin' | 'expert';

function allowed(mode: GateMode, user: RoleLike): boolean {
  if (mode === 'admin') return isAdminUser(user);
  return canAccessExpertDesk(user);
}

export const RoleGate: React.FC<{ mode: GateMode; children: React.ReactNode }> = ({
  mode,
  children,
}) => {
  const { user, isAuthenticated, isLoading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (isLoading) return;
    if (!isAuthenticated) {
      const next = `${window.location.pathname}${window.location.search}`;
      router.replace(`/signin?next=${encodeURIComponent(next)}`);
      return;
    }
    if (!allowed(mode, user)) {
      router.replace('/account');
    }
  }, [isLoading, isAuthenticated, user, mode, router]);

  if (isLoading) {
    return (
      <main className="min-h-[60vh] flex items-center justify-center bg-[#FDFBF7]/70 text-[#2C302E]">
        <LoadingState label="Checking access" />
      </main>
    );
  }

  if (!isAuthenticated || !allowed(mode, user)) {
    return null;
  }

  return <>{children}</>;
};
