'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import { Navigation } from '@/components/layout/Navigation';
import { Footer } from '@/components/layout/Footer';
import { FaqAssistantWidget } from '@/components/cms/FaqAssistantWidget';
import { ImpersonationBanner } from '@/components/auth/ImpersonationBanner';
import { FloatingYarnThreads } from '@/components/ui/FloatingYarnThreads';
import { CustomCursor } from '@/components/ui/CustomCursor';

function isMarketingStorefront(pathname: string): boolean {
  return (
    pathname === '/' ||
    pathname.startsWith('/shop') ||
    pathname.startsWith('/about') ||
    pathname.startsWith('/contact')
  );
}

export function AppLayoutShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  // Top navigation and footer are exclusively for customer/public storefront pages.
  // Hidden on Auth (/signin, /register), Admin (/admin/*), and Expert (/expert/*) workspaces.
  const isCustomerPage =
    !pathname.startsWith('/signin') &&
    !pathname.startsWith('/register') &&
    !pathname.startsWith('/admin') &&
    !pathname.startsWith('/expert');

  const isAuthPage = pathname === '/signin' || pathname === '/register';
  const showAmbientMotion = isMarketingStorefront(pathname);

  return (
    <>
      {/* Ambient motion only on marketing pages — not account/admin/expert. */}
      {showAmbientMotion && (
        <>
          <FloatingYarnThreads />
          <CustomCursor />
        </>
      )}

      {/* Global so exit-impersonation works on shop, account, expert, and admin. */}
      {!isAuthPage && <ImpersonationBanner />}
      {isCustomerPage && <Navigation />}
      <div
        className={`relative z-10 ${
          isAuthPage ? 'min-h-screen flex flex-col justify-center' : 'flex-1'
        }`}
      >
        {children}
      </div>
      {isCustomerPage && <Footer />}
      {isCustomerPage && !isAuthPage && <FaqAssistantWidget />}
    </>
  );
}
