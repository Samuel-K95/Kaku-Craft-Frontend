'use client';

import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Banknote, Scissors } from 'lucide-react';
import { RoleGate } from '@/components/auth/RoleGate';
import { useAuth } from '@/context/AuthContext';
import { cn } from '@/lib/utils';

const EXPERT_NAV = [
  { href: '/expert', label: 'Work Queue', icon: Scissors, exact: true },
  { href: '/expert/earnings', label: 'Earnings', icon: Banknote, exact: false },
];

function ExpertShell({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth();
  const pathname = usePathname();

  return (
    <main className="relative min-h-screen py-16 px-4 md:px-8 lg:px-12 bg-[#FDFBF7]/70 backdrop-blur-sm text-[#2C302E]">
      <div className="max-w-7xl mx-auto relative z-10">
        <div className="mb-8 flex flex-col sm:flex-row sm:items-end justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 text-[10px] uppercase font-bold tracking-[0.3em] text-[#52796F] bg-[#EFEBE4]/80 px-5 py-2 rounded-full border border-[#EFEBE4]">
              <Scissors className="w-3.5 h-3.5" />
              Expert Desk
            </div>
            <h1 className="font-serif text-4xl sm:text-5xl text-[#2C302E]">
              {pathname.startsWith('/expert/earnings') ? (
                <>
                  Your <span className="italic font-normal text-[#B85D43]">Earnings.</span>
                </>
              ) : (
                <>
                  Your <span className="italic font-normal text-[#B85D43]">Work Queue.</span>
                </>
              )}
            </h1>
            <p className="text-sm font-medium text-[#2C302E]/60 max-w-lg">
              {pathname.startsWith('/expert/earnings')
                ? 'Track what you are owed and what has already been paid for finished pieces.'
                : 'Start making, set how many days you need, and mark pieces finished when ready.'}
            </p>
          </div>

          <div className="flex items-center gap-4 bg-[#EFEBE4]/50 border border-[#EFEBE4] rounded-[24px] px-5 py-4">
            <div className="relative w-12 h-12 rounded-full overflow-hidden border-2 border-[#D4A373]/40 shrink-0 bg-[#EFEBE4]">
              {user?.avatarUrl ? (
                <Image
                  src={user.avatarUrl}
                  alt={user?.fullName || 'Expert'}
                  fill
                  sizes="48px"
                  className="object-cover"
                />
              ) : (
                <div className="absolute inset-0 flex items-center justify-center font-serif text-lg font-bold text-[#52796F]">
                  {(user?.fullName || 'E').charAt(0).toUpperCase()}
                </div>
              )}
            </div>
            <div>
              <p className="font-serif text-lg font-bold">{user?.fullName || 'Expert'}</p>
              <p className="text-[10px] uppercase tracking-widest font-bold text-[#52796F]">
                {user?.role ? String(user.role).replace(/_/g, ' ') : 'Expert'}
              </p>
            </div>
            <div className="ml-2 flex flex-col gap-1">
              <Link
                href="/"
                className="text-[10px] uppercase tracking-widest font-bold text-[#2C302E]/50 hover:text-[#B85D43]"
              >
                Shop
              </Link>
              <button
                type="button"
                onClick={() => logout()}
                className="text-left text-[10px] uppercase tracking-widest font-bold text-[#2C302E]/50 hover:text-[#B85D43]"
              >
                Sign out
              </button>
            </div>
          </div>
        </div>

        <div className="inline-flex items-center gap-1.5 p-1.5 rounded-full bg-[#EFEBE4]/85 border border-[#EFEBE4] mb-8">
          {EXPERT_NAV.map((item) => {
            const active = item.exact
              ? pathname === item.href
              : pathname === item.href || pathname.startsWith(item.href + '/');
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'inline-flex items-center gap-2 px-4 py-2 rounded-full text-[10px] uppercase tracking-widest font-bold transition-colors',
                  active
                    ? 'bg-[#B85D43] text-white shadow-sm'
                    : 'text-[#2C302E]/70 hover:bg-[#FDFBF7]'
                )}
              >
                <item.icon className="size-3.5" />
                {item.label}
              </Link>
            );
          })}
        </div>

        {children}
      </div>
    </main>
  );
}

export default function ExpertLayout({ children }: { children: React.ReactNode }) {
  return (
    <RoleGate mode="expert">
      <ExpertShell>{children}</ExpertShell>
    </RoleGate>
  );
}
