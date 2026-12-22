'use client';

import React from 'react';
import Image from 'next/image';
import { LogOut } from 'lucide-react';
import type { AccountTab, AccountTabDef } from '@/components/account/types';
import type { User } from '@/types/auth';

export function AccountShell({
  user,
  tabs,
  activeTab,
  onSelectTab,
  onSignOut,
  children,
}: {
  user: User;
  tabs: AccountTabDef[];
  activeTab: AccountTab;
  onSelectTab: (tab: AccountTab) => void;
  onSignOut: () => void;
  children: React.ReactNode;
}) {
  const firstName = user.fullName.split(' ')[0] || user.fullName;

  return (
    <main className="relative min-h-screen pb-16 pt-8 sm:pt-12 lg:py-16 px-4 sm:px-6 md:px-8 lg:px-12 bg-[#FDFBF7]/70 backdrop-blur-sm text-[#2C302E]">
      <div className="max-w-7xl mx-auto relative z-10">
        {/* Greeting — always visible */}
        <header className="mb-6 sm:mb-8 lg:mb-12 space-y-2 sm:space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-2 sm:space-y-3">
              <div className="inline-flex items-center text-[10px] sm:text-xs uppercase font-bold tracking-[0.3em] text-[#D4A373] bg-[#EFEBE4]/80 backdrop-blur-md px-4 sm:px-5 py-1.5 sm:py-2 rounded-full border border-[#EFEBE4]">
                Client Portal
              </div>
              <h1 className="font-serif text-3xl sm:text-4xl lg:text-5xl text-[#2C302E] leading-none tracking-tight">
                Hello,{' '}
                <span className="italic font-normal text-[#B85D43]">{firstName}.</span>
              </h1>
              <p className="text-sm text-[#2C302E]/70 font-medium max-w-lg hidden sm:block">
                Track orders, wishlist pieces, messages, and your profile.
              </p>
            </div>
            <button
              type="button"
              onClick={onSignOut}
              className="lg:hidden shrink-0 inline-flex items-center gap-1.5 text-[10px] uppercase tracking-widest font-bold text-[#2C302E]/45 hover:text-[#B85D43] transition-colors pt-1"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign out
            </button>
          </div>
        </header>

        {/* Mobile / tablet sticky tab pills */}
        <div className="lg:hidden sticky top-0 z-30 -mx-4 sm:-mx-6 px-4 sm:px-6 py-3 mb-6 bg-[#FDFBF7]/92 backdrop-blur-md border-b border-[#EFEBE4]/80">
          <nav
            className="flex gap-2 overflow-x-auto pb-1 scrollbar-none"
            style={{ scrollbarWidth: 'none' }}
            aria-label="Account sections"
          >
            {tabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onSelectTab(tab.id)}
                  className={`inline-flex items-center gap-2 shrink-0 px-4 py-2.5 rounded-full text-[10px] uppercase tracking-widest font-bold transition-colors ${
                    active
                      ? 'bg-[#B85D43] text-white shadow-sm'
                      : 'bg-[#EFEBE4]/80 text-[#2C302E]/65 border border-[#EFEBE4] hover:bg-[#EFEBE4]'
                  }`}
                >
                  <tab.icon className="w-3.5 h-3.5" />
                  <span className="sm:hidden">{tab.shortLabel}</span>
                  <span className="hidden sm:inline">{tab.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex flex-col lg:flex-row gap-8 lg:gap-10">
          {/* Desktop sidebar */}
          <aside className="hidden lg:block w-72 shrink-0">
            <div className="sticky top-8 space-y-6">
              <div className="bg-[#EFEBE4]/50 p-6 rounded-[28px] border border-[#EFEBE4] backdrop-blur-sm">
                <div className="flex items-center space-x-4 mb-8">
                  <div className="relative w-14 h-14 rounded-full overflow-hidden border-2 border-[#D4A373]/40 shadow-sm bg-[#EFEBE4] shrink-0">
                    {user.avatarUrl ? (
                      <Image src={user.avatarUrl} alt={user.fullName} fill sizes="56px" className="object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center font-serif text-xl text-[#2C302E] font-bold">
                        {user.fullName.charAt(0)}
                      </div>
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="font-serif text-xl text-[#2C302E] font-bold truncate">
                      {user.fullName}
                    </p>
                    <p className="text-[10px] uppercase tracking-widest font-bold text-[#2C302E]/50 truncate">
                      {user.email}
                    </p>
                  </div>
                </div>

                <nav className="space-y-2" aria-label="Account sections">
                  {tabs.map((tab) => {
                    const active = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => onSelectTab(tab.id)}
                        className={`w-full flex items-center space-x-3 px-5 py-3.5 rounded-full text-left transition-all duration-300 ${
                          active
                            ? 'bg-[#B85D43] text-white shadow-sm'
                            : 'text-[#2C302E]/70 hover:bg-[#FDFBF7] hover:text-[#2C302E]'
                        }`}
                      >
                        <tab.icon className="w-4 h-4 shrink-0" />
                        <span className="text-xs uppercase tracking-widest font-bold">
                          {tab.label}
                        </span>
                      </button>
                    );
                  })}
                </nav>

                <div className="mt-8 pt-6 border-t border-[#2C302E]/10">
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="w-full flex items-center space-x-3 px-5 py-3.5 rounded-full text-[#2C302E]/50 hover:text-[#B85D43] hover:bg-[#FDFBF7] transition-colors"
                  >
                    <LogOut className="w-4 h-4" />
                    <span className="text-xs uppercase tracking-widest font-bold">Sign Out</span>
                  </button>
                </div>
              </div>
            </div>
          </aside>

          <section className="flex-1 min-w-0">{children}</section>
        </div>
      </div>
    </main>
  );
}
