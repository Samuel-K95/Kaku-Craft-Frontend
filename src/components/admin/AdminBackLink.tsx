import React from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

export const AdminBackLink: React.FC<{ href: string; children: React.ReactNode }> = ({
  href,
  children,
}) => (
  <Link
    href={href}
    className="inline-flex items-center gap-1.5 mb-6 text-[10px] uppercase tracking-widest font-bold text-[#2C302E]/60 hover:text-[#B85D43] transition-colors group"
  >
    <ArrowLeft className="w-3.5 h-3.5 transition-transform group-hover:-translate-x-1" />
    {children}
  </Link>
);
