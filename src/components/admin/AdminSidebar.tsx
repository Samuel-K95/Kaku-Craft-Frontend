'use client';

import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  Users,
  Package,
  ShoppingBag,
  FileText,
  Percent,
  LogOut,
  Star,
  MessageSquare,
  Scissors,
  Banknote,
  Store,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { toast } from '@/lib/toast';

const NAV = [
  { href: '/admin/overview', label: 'Overview', icon: LayoutDashboard },
  { href: '/admin/users', label: 'Users', icon: Users },
  { href: '/admin/products', label: 'Products', icon: Package },
  { href: '/admin/orders', label: 'Orders', icon: ShoppingBag },
  { href: '/admin/expert-pay', label: 'Expert Pay', icon: Banknote },
  { href: '/admin/custom-orders', label: 'Custom Orders', icon: Scissors },
  { href: '/admin/reviews', label: 'Reviews', icon: Star },
  { href: '/admin/inbox', label: 'Inbox', icon: MessageSquare },
  { href: '/admin/content', label: 'Content', icon: FileText },
  { href: '/admin/discounts', label: 'Discounts', icon: Percent },
];

export const AdminSidebar: React.FC = () => {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();

  return (
    <aside className="w-full lg:w-72 shrink-0 self-start lg:sticky lg:top-24 lg:h-[calc(100vh-7rem)] lg:max-h-[calc(100vh-7rem)]">
      <div className="bg-[#EFEBE4] p-5 sm:p-6 rounded-[28px] border border-[#D4A373]/20 shadow-sm flex flex-col h-full max-h-[inherit] overflow-hidden">
        {/* Profile — stays put */}
        <div className="flex items-center space-x-4 mb-5 shrink-0">
          <div className="relative w-14 h-14 rounded-full overflow-hidden border-2 border-[#D4A373]/40 shadow-sm shrink-0">
            <Image
              src={user?.avatarUrl || 'https://i.pravatar.cc/150?img=68'}
              alt={user?.fullName || 'Admin'}
              fill
              sizes="56px"
              className="object-cover"
            />
          </div>
          <div className="min-w-0">
            <p className="font-serif text-xl text-[#2C302E] font-bold truncate">
              {user?.fullName || 'Admin'}
            </p>
            <p className="text-[10px] uppercase tracking-widest font-bold text-[#B85D43]">
              {user?.role || 'admin'}
            </p>
          </div>
        </div>

        {/* Nav scrolls inside the fixed sidebar */}
        <nav
          className="space-y-1.5 flex-1 min-h-0 overflow-y-auto overscroll-contain pr-1 -mr-1"
          aria-label="Admin sections"
        >
          {NAV.map((item) => {
            const isActive = pathname === item.href || pathname.startsWith(item.href + '/');
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`w-full flex items-center space-x-3 px-5 py-3 rounded-full text-left transition-all duration-300 ${
                  isActive
                    ? 'bg-[#B85D43] text-white shadow-sm'
                    : 'text-[#2C302E]/70 hover:bg-[#FDFBF7] hover:text-[#2C302E]'
                }`}
              >
                <item.icon className="w-4 h-4 shrink-0" />
                <span className="text-xs uppercase tracking-widest font-bold">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Footer pinned to bottom of the fixed sidebar */}
        <div className="shrink-0 mt-4 pt-4 border-t border-[#2C302E]/10 space-y-1">
          <Link
            href="/"
            className="w-full flex items-center space-x-3 px-5 py-3 rounded-full text-[#2C302E]/55 hover:text-[#2C302E] hover:bg-[#FDFBF7] transition-colors"
          >
            <Store className="w-4 h-4" />
            <span className="text-xs uppercase tracking-widest font-bold">Back to Shop</span>
          </Link>
          <button
            type="button"
            onClick={() => {
              logout();
              toast.info('Come back soon.', 'Signed out');
              router.push('/signin');
            }}
            className="w-full flex items-center space-x-3 px-5 py-3 rounded-full text-[#2C302E]/50 hover:text-[#B85D43] hover:bg-[#FDFBF7] transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span className="text-xs uppercase tracking-widest font-bold">Sign Out</span>
          </button>
        </div>
      </div>
    </aside>
  );
};
