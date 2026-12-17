'use client';

import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { PAGE_SIZE_OPTIONS, PageSize } from '@/types/products';

interface PaginationProps {
  page: number;
  totalPages: number;
  count: number;
  pageSize: PageSize;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: PageSize) => void;
  /** Dims the control while the next page is loading. */
  busy?: boolean;
  itemLabel?: string;
  className?: string;
}

/** 1 … 4 5 [6] 7 8 … 12 — current page ±1, always first and last. */
function pageWindow(page: number, totalPages: number): (number | 'gap')[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const pages = new Set([1, totalPages, page - 1, page, page + 1]);
  if (page <= 3) [2, 3, 4].forEach((p) => pages.add(p));
  if (page >= totalPages - 2) [totalPages - 3, totalPages - 2, totalPages - 1].forEach((p) => pages.add(p));
  const sorted = [...pages].filter((p) => p >= 1 && p <= totalPages).sort((a, b) => a - b);
  const out: (number | 'gap')[] = [];
  sorted.forEach((p, i) => {
    if (i > 0 && p - sorted[i - 1] > 1) out.push('gap');
    out.push(p);
  });
  return out;
}

export const Pagination: React.FC<PaginationProps> = ({
  page,
  totalPages,
  count,
  pageSize,
  onPageChange,
  onPageSizeChange,
  busy = false,
  itemLabel = 'items',
  className = '',
}) => {
  const first = count === 0 ? 0 : (page - 1) * pageSize + 1;
  const last = Math.min(page * pageSize, count);
  const canPrev = page > 1;
  const canNext = page < totalPages;

  const navButton =
    'inline-flex items-center gap-1 h-9 px-3 rounded-full text-[10px] uppercase tracking-widest font-bold border border-[#2C302E]/15 text-[#2C302E] hover:bg-[#EFEBE4] disabled:opacity-35 disabled:hover:bg-transparent transition-colors';

  return (
    <nav
      aria-label="Pagination"
      className={`flex flex-col sm:flex-row items-center justify-between gap-4 transition-opacity ${
        busy ? 'opacity-60' : ''
      } ${className}`}
    >
      <div className="flex items-center gap-3 text-[11px] font-medium text-[#2C302E]/60">
        <span>
          {count === 0 ? (
            `No ${itemLabel}`
          ) : (
            <>
              Showing <strong className="text-[#2C302E]">{first}–{last}</strong> of{' '}
              <strong className="text-[#2C302E]">{count}</strong> {itemLabel}
            </>
          )}
        </span>
        <label className="flex items-center gap-1.5">
          <span className="sr-only sm:not-sr-only">Per page</span>
          <Select
            value={String(pageSize)}
            onValueChange={(v) => onPageSizeChange(Number(v) as PageSize)}
          >
            <SelectTrigger variant="pill" aria-label="Items per page" className="h-8 py-1.5 px-3">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PAGE_SIZE_OPTIONS.map((size) => (
                <SelectItem key={size} value={String(size)}>
                  {size}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </label>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onPageChange(page - 1)}
            disabled={!canPrev || busy}
            className={navButton}
            aria-label="Previous page"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Prev</span>
          </button>

          <div className="hidden sm:flex items-center gap-1">
            {pageWindow(page, totalPages).map((p, i) =>
              p === 'gap' ? (
                <span key={`gap-${i}`} className="px-1 text-xs text-[#2C302E]/40">
                  …
                </span>
              ) : (
                <button
                  key={p}
                  type="button"
                  onClick={() => onPageChange(p)}
                  disabled={busy}
                  aria-current={p === page ? 'page' : undefined}
                  className={`h-9 min-w-9 px-2 rounded-full text-[11px] font-bold transition-colors ${
                    p === page
                      ? 'bg-[#2C302E] text-white'
                      : 'text-[#2C302E]/70 hover:bg-[#EFEBE4]'
                  }`}
                >
                  {p}
                </button>
              )
            )}
          </div>
          <span className="sm:hidden text-[11px] font-bold text-[#2C302E]/70 px-2">
            {page} / {totalPages}
          </span>

          <button
            type="button"
            onClick={() => onPageChange(page + 1)}
            disabled={!canNext || busy}
            className={navButton}
            aria-label="Next page"
          >
            <span className="hidden sm:inline">Next</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </nav>
  );
};
