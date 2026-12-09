'use client';

import { useMediaQuery } from '@/hooks/useMediaQuery';

/** True when the user prefers reduced motion (SSR-safe: false until mounted). */
export function usePrefersReducedMotion(): boolean {
  return useMediaQuery('(prefers-reduced-motion: reduce)');
}
