'use client';

import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  dismissToast,
  subscribeToasts,
  type ToastRecord,
  type ToastVariant,
} from '@/lib/toast';

const VARIANT_STYLES: Record<
  ToastVariant,
  { icon: typeof CheckCircle2; iconClass: string; bar: string; ring: string }
> = {
  success: {
    icon: CheckCircle2,
    iconClass: 'text-[#52796F]',
    bar: 'bg-[#52796F]',
    ring: 'ring-[#52796F]/15',
  },
  error: {
    icon: AlertCircle,
    iconClass: 'text-[#B85D43]',
    bar: 'bg-[#B85D43]',
    ring: 'ring-[#B85D43]/20',
  },
  info: {
    icon: Info,
    iconClass: 'text-[#D4A373]',
    bar: 'bg-[#D4A373]',
    ring: 'ring-[#D4A373]/25',
  },
};

function ToastCard({ toast: item }: { toast: ToastRecord }) {
  const style = VARIANT_STYLES[item.variant];
  const Icon = style.icon;

  return (
    <div
      role="status"
      aria-live={item.variant === 'error' ? 'assertive' : 'polite'}
      className={cn(
        'pointer-events-auto relative flex w-[min(100vw-2rem,22rem)] gap-3 overflow-hidden rounded-2xl border border-[#EFEBE4] bg-[#FDFBF7]/97 backdrop-blur-md shadow-[0_12px_40px_rgba(44,48,46,0.12)] ring-1',
        style.ring,
        'animate-in fade-in-0 slide-in-from-right-4 duration-300'
      )}
    >
      <div className="flex flex-1 items-start gap-3 py-3.5 pl-3.5 pr-2">
        <div
          className={cn(
            'mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-[#EFEBE4]/80',
            style.iconClass
          )}
        >
          <Icon className="size-4" aria-hidden />
        </div>
        <div className="min-w-0 flex-1 pt-0.5">
          <p className="font-serif text-base font-bold leading-tight text-[#2C302E]">
            {item.title}
          </p>
          {item.description ? (
            <p className="mt-1 text-xs font-medium leading-relaxed text-[#2C302E]/65">
              {item.description}
            </p>
          ) : null}
        </div>
        <button
          type="button"
          onClick={() => dismissToast(item.id)}
          className="shrink-0 rounded-full p-1.5 text-[#2C302E]/40 transition-colors hover:bg-[#EFEBE4] hover:text-[#2C302E]"
          aria-label="Dismiss notification"
        >
          <X className="size-3.5" />
        </button>
      </div>
      <div className={cn('w-1 shrink-0 self-stretch', style.bar)} aria-hidden />
    </div>
  );
}

/** Fixed top-right toast stack — mount once in AppProviders. */
export function Toaster() {
  const [items, setItems] = useState<ToastRecord[]>([]);

  useEffect(() => subscribeToasts(setItems), []);

  if (items.length === 0) return null;

  return (
    <div
      className="pointer-events-none fixed top-4 right-4 z-[120] flex flex-col gap-2.5 sm:top-6 sm:right-6"
      aria-label="Notifications"
    >
      {items.map((item) => (
        <ToastCard key={item.id} toast={item} />
      ))}
    </div>
  );
}
