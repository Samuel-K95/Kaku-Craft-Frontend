'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';

export function ImpersonationBanner() {
  const { isImpersonating, user, stopImpersonating } = useAuth();
  const router = useRouter();
  if (!isImpersonating) return null;

  return (
    <div className="sticky top-0 z-[60] w-full border-b border-[#52796F]/30 bg-[#52796F] text-white px-4 py-3">
      <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p className="text-xs font-medium">
          Viewing as <span className="font-bold">{user?.fullName || user?.email}</span>. System
          admin session is paused.
        </p>
        <button
          type="button"
          onClick={async () => {
            const result = await stopImpersonating();
            if (result.ok) router.push('/admin/users');
          }}
          className="px-4 py-2 rounded-full bg-white text-[#2C302E] text-[10px] uppercase tracking-widest font-bold"
        >
          Exit impersonation
        </button>
      </div>
    </div>
  );
}
