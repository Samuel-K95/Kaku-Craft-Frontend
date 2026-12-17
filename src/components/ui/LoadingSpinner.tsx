import React from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

const SIZES = {
  sm: 'size-4',
  md: 'size-6',
  lg: 'size-8',
} as const;

/** Terracotta circle spinner — the one loading look for the whole site. */
export function LoadingSpinner({
  size = 'md',
  className,
}: {
  size?: keyof typeof SIZES;
  className?: string;
}) {
  return <Loader2 className={cn('animate-spin text-[#B85D43]', SIZES[size], className)} aria-hidden />;
}

/** Centered block for page / section / table empty-row loads. */
export function LoadingState({
  label = 'Loading',
  size = 'lg',
  className,
}: {
  /** Screen-reader label only; the UI is just the circle. */
  label?: string;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={label}
      className={cn('flex items-center justify-center py-16', className)}
    >
      <LoadingSpinner size={size} />
      <span className="sr-only">{label}</span>
    </div>
  );
}
