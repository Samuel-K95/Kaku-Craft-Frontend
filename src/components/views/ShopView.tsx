// ============================================================================
// components/views/ShopView.tsx
// ============================================================================
'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, Search, SlidersHorizontal, X } from 'lucide-react';
import { Product } from '@/types';
import { PageSize } from '@/types/products';
import { ProductCard } from '@/components/ui/ProductCard';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { Pagination } from '@/components/ui/Pagination';
import { AvailabilityFilter } from '@/lib/stock';
import { buildPricePresets, formatEtb } from '@/lib/money';

/** Server-side catalog filters (page resets to 1 whenever these change). */
export interface ShopFilters {
  category: string;
  search: string;
  availability: AvailabilityFilter;
  size: string | null;
  color: string | null;
  minPrice: number | null;
  maxPrice: number | null;
}

interface ShopViewProps {
  products: Product[];
  count: number;
  page: number;
  pageSize: PageSize;
  totalPages: number;
  facets: { priceMin: number; priceMax: number; colors: string[] };
  filters: ShopFilters;
  /** True while a new page / filter result is loading (previous grid stays visible). */
  isUpdating?: boolean;
  categories?: { id: string; label: string }[];
  onFiltersChange: (patch: Partial<ShopFilters>) => void;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: PageSize) => void;
  onAddToCart: (product: Product, size?: string) => void;
  onSelectProduct: (product: Product) => void;
}

const DEFAULT_CATEGORIES: { id: string; label: string }[] = [
  { id: 'all', label: 'All Items' },
  { id: 'cardigans', label: 'Cardigans' },
  { id: 'sweaters', label: 'Sweaters' },
  { id: 'handbags', label: 'Handbags' },
  { id: 'beanies', label: 'Beanies' },
  { id: 'small-dolls', label: 'Small Dolls' },
  { id: 'keychain-dolls', label: 'Keychain Dolls' },
  { id: 'blankets', label: 'Blankets' },
  { id: 'scarves', label: 'Scarves' },
  { id: 'gloves', label: 'Gloves' },
  { id: 'socks', label: 'Socks & Booties' },
  { id: 'baby', label: 'Baby Clothes' },
];

const SIZE_OPTIONS = ['Medium', 'Large', 'XL', 'XXL'] as const;

/** Typing and slider drags settle before hitting the API. */
const INPUT_DEBOUNCE_MS = 300;

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

export const ShopView: React.FC<ShopViewProps> = ({
  products,
  count,
  page,
  pageSize,
  totalPages,
  facets,
  filters,
  isUpdating = false,
  categories,
  onFiltersChange,
  onPageChange,
  onPageSizeChange,
  onAddToCart,
  onSelectProduct,
}) => {
  const categoryList = categories && categories.length > 0 ? categories : DEFAULT_CATEGORIES;
  const [searchDraft, setSearchDraft] = useState(filters.search);
  const [priceDraft, setPriceDraft] = useState<{ min: number; max: number } | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [portalReady, setPortalReady] = useState(false);
  const gridTopRef = useRef<HTMLDivElement>(null);

  const priceBounds = useMemo(
    () => ({ min: facets.priceMin, max: Math.max(facets.priceMax, facets.priceMin) }),
    [facets.priceMin, facets.priceMax]
  );
  const pricePresets = useMemo(() => buildPricePresets(priceBounds), [priceBounds]);

  const committedMin = filters.minPrice ?? priceBounds.min;
  const committedMax = filters.maxPrice ?? priceBounds.max;
  const rangeMin = clamp(priceDraft?.min ?? committedMin, priceBounds.min, priceBounds.max);
  const rangeMax = clamp(priceDraft?.max ?? committedMax, priceBounds.min, priceBounds.max);
  const pricePresetId =
    pricePresets.find((p) => p.min === rangeMin && p.max === rangeMax)?.id ?? 'custom';

  // A bound sitting at the catalog edge means "no limit" on that side.
  const priceFilterFor = useCallback(
    (min: number, max: number) => ({
      minPrice: min > priceBounds.min ? min : null,
      maxPrice: max < priceBounds.max ? max : null,
    }),
    [priceBounds]
  );

  // Search: debounce keystrokes into the server query.
  useEffect(() => {
    if (searchDraft.trim() === filters.search.trim()) return;
    const timer = setTimeout(() => onFiltersChange({ search: searchDraft }), INPUT_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [searchDraft, filters.search, onFiltersChange]);

  // Price slider: commit once dragging settles.
  useEffect(() => {
    if (!priceDraft) return;
    const timer = setTimeout(() => {
      onFiltersChange(priceFilterFor(priceDraft.min, priceDraft.max));
      setPriceDraft(null);
    }, INPUT_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [priceDraft, priceFilterFor, onFiltersChange]);

  const activeFilterCount = [
    filters.size,
    filters.color,
    filters.availability !== 'all',
    filters.minPrice != null || filters.maxPrice != null,
  ].filter(Boolean).length;

  useEffect(() => {
    setPortalReady(true);
  }, []);

  useEffect(() => {
    if (!filtersOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setFiltersOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [filtersOpen]);

  const availabilityLabel =
    filters.availability === 'in_stock'
      ? 'Ready to ship'
      : filters.availability === 'pre_order'
        ? 'Pre-order'
        : null;
  const priceChipLabel =
    filters.minPrice != null || filters.maxPrice != null
      ? `${formatEtb(committedMin)} – ${formatEtb(committedMax)}`
      : null;
  const sizeChipLabel = filters.size
    ? filters.size === 'Medium'
      ? 'M'
      : filters.size === 'Large'
        ? 'L'
        : filters.size
    : null;

  const clearFilters = () => {
    setPriceDraft(null);
    onFiltersChange({
      size: null,
      color: null,
      availability: 'all',
      minPrice: null,
      maxPrice: null,
    });
  };

  const clearSearch = () => {
    setSearchDraft('');
    onFiltersChange({ search: '' });
  };

  const applyPreset = (id: string) => {
    const preset = pricePresets.find((p) => p.id === id);
    if (!preset) return;
    setPriceDraft(null);
    onFiltersChange(priceFilterFor(preset.min, preset.max));
  };

  const handleRangeMinChange = (value: number) => {
    setPriceDraft({ min: Math.min(value, rangeMax), max: rangeMax });
  };

  const handleRangeMaxChange = (value: number) => {
    setPriceDraft({ min: rangeMin, max: Math.max(value, rangeMin) });
  };

  const handleCategoryChange = (catId: string) => {
    setPriceDraft(null);
    onFiltersChange({ category: catId });
  };

  const goToPage = (next: number) => {
    onPageChange(next);
    gridTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const changePageSize = (size: PageSize) => {
    onPageSizeChange(size);
    gridTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const scrollContainerRef = React.useRef<HTMLDivElement>(null);

  const scrollLeft = () => {
    scrollContainerRef.current?.scrollBy({ left: -200, behavior: 'smooth' });
  };

  const scrollRight = () => {
    scrollContainerRef.current?.scrollBy({ left: 200, behavior: 'smooth' });
  };

  const rangeSpan = Math.max(priceBounds.max - priceBounds.min, 1);
  const minPct = ((rangeMin - priceBounds.min) / rangeSpan) * 100;
  const maxPct = ((rangeMax - priceBounds.min) / rangeSpan) * 100;

  return (
    <main className="relative min-h-screen py-10 sm:py-14 md:py-16 px-3 sm:px-4 md:px-8 lg:px-12 bg-[#FDFBF7]/70 backdrop-blur-sm text-[#2C302E] overflow-x-clip">
      <div className="w-full max-w-7xl mx-auto relative z-10">
        <div className="text-center max-w-3xl mx-auto mb-8 sm:mb-12 space-y-3 sm:space-y-4">
          <div className="inline-flex items-center space-x-2 text-[10px] sm:text-xs uppercase font-bold tracking-[0.3em] text-[#D4A373] bg-[#EFEBE4]/80 backdrop-blur-md px-4 sm:px-5 py-2 rounded-full border border-[#EFEBE4]">
            <span>Our Products</span>
          </div>

          <h1 className="font-serif text-3xl sm:text-5xl md:text-6xl text-[#2C302E] leading-[1.05] tracking-tight">
            Our <span className="italic font-normal text-[#B85D43]">Collection.</span>
          </h1>
          <p className="text-xs sm:text-sm text-[#2C302E]/75 leading-relaxed font-sans max-w-xl mx-auto font-medium">
            Each item is unique and handmade with love and care. If a piece is not identical to every other
            item, that difference shows it is authentic.
          </p>
        </div>

        <div className="max-w-md mx-auto mb-8 sm:mb-10 px-1">
          <div className="relative flex items-center">
            <Search className="w-4 h-4 text-[#D4A373] absolute left-4 pointer-events-none" />
            <input
              type="text"
              value={searchDraft}
              onChange={(e) => setSearchDraft(e.target.value)}
              placeholder="Search wool, doll, cardigan, color…"
              className="w-full bg-[#EFEBE4]/70 border border-[#EFEBE4] focus:border-[#B85D43]/40 rounded-full pl-11 pr-10 py-3 text-xs text-[#2C302E] placeholder-[#2C302E]/40 outline-none backdrop-blur-sm transition-all"
            />
            {searchDraft && (
              <button
                type="button"
                onClick={clearSearch}
                className="absolute right-3 p-1 text-[#2C302E]/40 hover:text-[#2C302E] rounded-full"
                title="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          {filters.search && (
            <div className="mt-2.5 text-center flex items-center justify-center gap-2 text-[11px] text-[#2C302E]/60">
              <span>
                Found <strong className="text-[#2C302E]">{count}</strong> result
                {count === 1 ? '' : 's'} for &ldquo;{filters.search}&rdquo;
              </span>
              <span>•</span>
              <button
                type="button"
                onClick={clearSearch}
                className="text-[#B85D43] font-semibold underline underline-offset-2 hover:opacity-80"
              >
                Clear
              </button>
            </div>
          )}
        </div>

        <div className="relative mb-8 sm:mb-12 flex items-center justify-center max-w-5xl mx-auto group">
          <button
            onClick={scrollLeft}
            className="hidden md:flex absolute left-0 z-20 w-8 h-8 rounded-full bg-white shadow-md border border-gray-100 items-center justify-center text-[#2C302E] hover:bg-[#FDFBF7] transition-all opacity-0 md:group-hover:opacity-100 -translate-x-4"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <div className="absolute left-0 top-0 bottom-0 w-8 sm:w-12 bg-gradient-to-r from-[#FDFBF7] to-transparent z-10 pointer-events-none" />

          <div
            ref={scrollContainerRef}
            className="flex overflow-x-auto py-2 px-2 sm:px-4 mx-0 sm:mx-4 snap-x [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none] scroll-smooth w-full"
          >
            <div className="inline-flex items-center space-x-1.5 sm:space-x-2 p-1.5 rounded-full bg-[#EFEBE4]/85 border border-[#EFEBE4] backdrop-blur-lg shadow-sm shrink-0 min-w-max mx-auto">
              {categoryList.map((cat) => {
                const isActive = filters.category === cat.id;
                return (
                  <button
                    key={cat.id}
                    onClick={() => handleCategoryChange(cat.id)}
                    className={`flex-shrink-0 px-3.5 sm:px-6 py-2 sm:py-2.5 rounded-full text-[10px] sm:text-xs uppercase tracking-widest font-bold transition-all duration-500 whitespace-nowrap snap-center ${
                      isActive
                        ? 'bg-[#B85D43] text-white shadow-sm'
                        : 'text-[#2C302E]/70 hover:text-[#2C302E] hover:bg-[#FDFBF7]'
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="absolute right-0 top-0 bottom-0 w-8 sm:w-12 bg-gradient-to-l from-[#FDFBF7] to-transparent z-10 pointer-events-none" />

          <button
            onClick={scrollRight}
            className="hidden md:flex absolute right-0 z-20 w-8 h-8 rounded-full bg-white shadow-md border border-gray-100 items-center justify-center text-[#2C302E] hover:bg-[#FDFBF7] transition-all opacity-0 md:group-hover:opacity-100 translate-x-4"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="lg:hidden mb-5 space-y-2.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setFiltersOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#2C302E] text-white text-[10px] uppercase tracking-[0.16em] font-bold"
              aria-expanded={filtersOpen}
              aria-controls="shop-filter-sheet"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Filters
              {activeFilterCount > 0 && (
                <span className="min-w-5 h-5 px-1.5 rounded-full bg-[#B85D43] text-[10px] leading-5 text-center">
                  {activeFilterCount}
                </span>
              )}
            </button>
            <p className="text-[10px] uppercase tracking-[0.16em] font-bold text-[#2C302E]/45">
              {count} {count === 1 ? 'piece' : 'pieces'}
            </p>
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]" aria-label="Filter breadcrumbs">
            <FilterChip
              label={availabilityLabel || 'Availability'}
              active={Boolean(availabilityLabel)}
              onOpen={() => setFiltersOpen(true)}
              onClear={availabilityLabel ? () => onFiltersChange({ availability: 'all' }) : undefined}
            />
            <FilterChip
              label={priceChipLabel || 'Price'}
              active={Boolean(priceChipLabel)}
              onOpen={() => setFiltersOpen(true)}
              onClear={priceChipLabel ? () => onFiltersChange({ minPrice: null, maxPrice: null }) : undefined}
            />
            <FilterChip
              label={sizeChipLabel ? `Size ${sizeChipLabel}` : 'Size'}
              active={Boolean(sizeChipLabel)}
              onOpen={() => setFiltersOpen(true)}
              onClear={sizeChipLabel ? () => onFiltersChange({ size: null }) : undefined}
            />
            <FilterChip
              label="Color"
              swatch={filters.color || undefined}
              active={Boolean(filters.color)}
              onOpen={() => setFiltersOpen(true)}
              onClear={filters.color ? () => onFiltersChange({ color: null }) : undefined}
            />
            {activeFilterCount > 0 && (
              <button
                type="button"
                onClick={clearFilters}
                className="shrink-0 px-2 py-1 text-[10px] uppercase tracking-[0.14em] font-bold text-[#B85D43]"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        <div ref={gridTopRef} className="scroll-mt-28 flex flex-col lg:flex-row gap-6 sm:gap-10 lg:gap-12">
          <aside className="hidden lg:block w-full lg:w-[280px] flex-shrink-0">
            <ShopFilterPanel
              count={count}
              filters={filters}
              facets={facets}
              activeFilterCount={activeFilterCount}
              priceBounds={priceBounds}
              pricePresets={pricePresets}
              pricePresetId={pricePresetId}
              rangeMin={rangeMin}
              rangeMax={rangeMax}
              minPct={minPct}
              maxPct={maxPct}
              rangeSpan={rangeSpan}
              onFiltersChange={onFiltersChange}
              onClearFilters={clearFilters}
              onApplyPreset={applyPreset}
              onRangeMinChange={handleRangeMinChange}
              onRangeMaxChange={handleRangeMaxChange}
            />
          </aside>

          <div className="flex-1 min-w-0">
            {products.length > 0 ? (
              <>
                <div className="relative" aria-busy={isUpdating}>
                  {isUpdating && (
                    <div className="pointer-events-none absolute inset-0 z-10 flex items-start justify-center pt-16">
                      <LoadingSpinner size="lg" />
                    </div>
                  )}
                  <div
                    className={`grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-6 transition-opacity duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                      isUpdating ? 'opacity-40' : 'opacity-100'
                    }`}
                  >
                    {products.map((product, idx) => (
                      <ProductCard
                        key={product.id}
                        product={product}
                        index={(page - 1) * pageSize + idx}
                        onAddToCart={onAddToCart}
                        onSelectProduct={onSelectProduct}
                      />
                    ))}
                  </div>
                </div>

                <Pagination
                  className="mt-10 pt-6 border-t border-[#E8E2D9]"
                  page={page}
                  totalPages={totalPages}
                  count={count}
                  pageSize={pageSize}
                  onPageChange={goToPage}
                  onPageSizeChange={changePageSize}
                  busy={isUpdating}
                  itemLabel={count === 1 ? 'piece' : 'pieces'}
                />
              </>
            ) : (
              <div
                className={`relative flex flex-col items-center justify-center py-20 text-center border border-dashed border-[#E8E2D9] transition-opacity ${
                  isUpdating ? 'opacity-40' : ''
                }`}
                aria-busy={isUpdating}
              >
                {isUpdating && (
                  <div className="absolute inset-0 flex items-center justify-center">
                    <LoadingSpinner size="lg" />
                  </div>
                )}
                <p className="font-serif text-2xl text-[#2C302E]">No items match these filters.</p>
                <p className="text-sm font-medium text-[#2C302E]/60 mt-2">
                  Try widening the price range or clearing size and color.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchDraft('');
                    setPriceDraft(null);
                    onFiltersChange({
                      category: 'all',
                      search: '',
                      size: null,
                      color: null,
                      availability: 'all',
                      minPrice: null,
                      maxPrice: null,
                    });
                  }}
                  className="mt-6 px-6 py-2.5 bg-[#B85D43] text-white font-bold text-xs uppercase tracking-widest"
                >
                  Clear filters
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="mt-16 sm:mt-28 py-8 sm:py-12 border-t border-[#EFEBE4] text-center space-y-2 px-2">
          <p className="font-serif text-xl sm:text-2xl text-[#2C302E]">
            Looking for a custom design or specific size?
          </p>
          <p className="text-xs text-[#2C302E]/60 uppercase tracking-widest font-mono font-medium">
            Handmade on demand in Addis Ababa • Prices in ETB
          </p>
        </div>
      </div>

      {portalReady &&
        filtersOpen &&
        createPortal(
          <div className="lg:hidden fixed inset-0 z-[90]">
            <button
              type="button"
              className="absolute inset-0 bg-[#2C302E]/40 backdrop-blur-sm"
              aria-label="Close filters"
              onClick={() => setFiltersOpen(false)}
            />
            <div
              id="shop-filter-sheet"
              role="dialog"
              aria-modal="true"
              aria-label="Shop filters"
              className="absolute inset-x-0 bottom-0 max-h-[88vh] overflow-y-auto rounded-t-[28px] bg-[#FDFBF7] shadow-2xl"
            >
              <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-4 border-b border-[#E8E2D9] bg-[#FDFBF7]">
                <p className="font-serif text-xl text-[#2C302E]">Filters</p>
                <button
                  type="button"
                  onClick={() => setFiltersOpen(false)}
                  className="p-2 rounded-full text-[#2C302E]/60 hover:text-[#2C302E]"
                  aria-label="Close filters"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ShopFilterPanel
                count={count}
                filters={filters}
                facets={facets}
                activeFilterCount={activeFilterCount}
                priceBounds={priceBounds}
                pricePresets={pricePresets}
                pricePresetId={pricePresetId}
                rangeMin={rangeMin}
                rangeMax={rangeMax}
                minPct={minPct}
                maxPct={maxPct}
                rangeSpan={rangeSpan}
                onFiltersChange={onFiltersChange}
                onClearFilters={clearFilters}
                onApplyPreset={applyPreset}
                onRangeMinChange={handleRangeMinChange}
                onRangeMaxChange={handleRangeMaxChange}
                hideHeader
              />
              <div className="sticky bottom-0 px-5 py-4 border-t border-[#E8E2D9] bg-[#FDFBF7]">
                <button
                  type="button"
                  onClick={() => setFiltersOpen(false)}
                  className="w-full py-3.5 rounded-full bg-[#2C302E] text-white text-[10px] uppercase tracking-[0.16em] font-bold"
                >
                  Show {count} {count === 1 ? 'piece' : 'pieces'}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </main>
  );
};

function FilterChip({
  label,
  swatch,
  active = false,
  onOpen,
  onClear,
}: {
  label: string;
  swatch?: string;
  active?: boolean;
  onOpen: () => void;
  onClear?: () => void;
}) {
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full border overflow-hidden ${
        active
          ? 'border-[#B85D43] bg-[#B85D43]/10'
          : 'border-[#E8E2D9] bg-[#FDFBF7]'
      }`}
    >
      <button
        type="button"
        onClick={onOpen}
        className={`inline-flex items-center gap-1.5 py-1.5 text-[10px] uppercase tracking-[0.12em] font-bold ${
          onClear ? 'pl-2.5 pr-1.5' : 'px-2.5'
        } ${active ? 'text-[#B85D43]' : 'text-[#2C302E]'}`}
      >
        {swatch && (
          <span
            className="w-3 h-3 rounded-full border border-black/10"
            style={{ backgroundColor: swatch }}
            aria-hidden
          />
        )}
        {label}
      </button>
      {onClear && (
        <button
          type="button"
          onClick={onClear}
          className="pr-2 py-1.5 text-[#2C302E]/45 hover:text-[#2C302E]"
          aria-label={`Remove ${label} filter`}
        >
          <X className="w-3 h-3" />
        </button>
      )}
    </span>
  );
}

function ShopFilterPanel({
  count,
  filters,
  facets,
  activeFilterCount,
  priceBounds,
  pricePresets,
  pricePresetId,
  rangeMin,
  rangeMax,
  minPct,
  maxPct,
  rangeSpan,
  onFiltersChange,
  onClearFilters,
  onApplyPreset,
  onRangeMinChange,
  onRangeMaxChange,
  hideHeader = false,
}: {
  count: number;
  filters: ShopFilters;
  facets: { priceMin: number; priceMax: number; colors: string[] };
  activeFilterCount: number;
  priceBounds: { min: number; max: number };
  pricePresets: { id: string; label: string; min: number; max: number }[];
  pricePresetId: string;
  rangeMin: number;
  rangeMax: number;
  minPct: number;
  maxPct: number;
  rangeSpan: number;
  onFiltersChange: (patch: Partial<ShopFilters>) => void;
  onClearFilters: () => void;
  onApplyPreset: (id: string) => void;
  onRangeMinChange: (value: number) => void;
  onRangeMaxChange: (value: number) => void;
  hideHeader?: boolean;
}) {
  return (
    <div
      className={
        hideHeader
          ? 'bg-[#FDFBF7]'
          : 'lg:sticky lg:top-24 lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto overscroll-contain border border-[#E8E2D9] bg-[#FDFBF7]/90 backdrop-blur-md rounded-2xl lg:rounded-none overflow-hidden'
      }
    >
      {!hideHeader && (
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[#E8E2D9]">
          <div className="flex items-center gap-2.5 min-w-0">
            <SlidersHorizontal className="w-4 h-4 text-[#B85D43] shrink-0" />
            <div className="min-w-0">
              <p className="font-serif text-xl leading-none text-[#2C302E]">Refine</p>
              <p className="text-[10px] uppercase tracking-[0.18em] font-bold text-[#2C302E]/45 mt-1">
                {count} {count === 1 ? 'piece' : 'pieces'}
              </p>
            </div>
          </div>
          {activeFilterCount > 0 && (
            <button
              type="button"
              onClick={onClearFilters}
              className="text-[10px] uppercase font-bold tracking-[0.14em] text-[#B85D43] hover:underline shrink-0"
            >
              Reset ({activeFilterCount})
            </button>
          )}
        </div>
      )}

      {hideHeader && activeFilterCount > 0 && (
        <div className="flex justify-end px-5 pt-4">
          <button
            type="button"
            onClick={onClearFilters}
            className="text-[10px] uppercase font-bold tracking-[0.14em] text-[#B85D43] hover:underline"
          >
            Reset ({activeFilterCount})
          </button>
        </div>
      )}

      <div className="divide-y divide-[#E8E2D9]">
        <section className="px-5 py-5">
          <h4 className="text-[10px] uppercase font-bold tracking-[0.22em] text-[#2C302E]/55 mb-3">
            Availability
          </h4>
          <div className="space-y-2">
            {(
              [
                ['all', 'All items'],
                ['in_stock', 'Ready to ship'],
                ['pre_order', 'Pre-order'],
              ] as const
            ).map(([value, label]) => {
              const active = filters.availability === value;
              return (
                <button
                  key={value}
                  type="button"
                  onClick={() => onFiltersChange({ availability: value })}
                  className={`w-full flex items-center justify-between px-3 py-2.5 text-left text-xs font-semibold transition-colors border ${
                    active
                      ? 'border-[#2C302E] bg-[#2C302E] text-white'
                      : 'border-transparent bg-[#F3EFE8] text-[#2C302E]/75 hover:border-[#D4A373]/50'
                  }`}
                >
                  <span>{label}</span>
                  {value === 'in_stock' && (
                    <span className={`text-[9px] uppercase tracking-wider ${active ? 'text-white/70' : 'text-[#2C302E]/40'}`}>
                      1–2 days
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </section>

        <section className="px-5 py-5">
          <div className="flex items-baseline justify-between mb-3">
            <h4 className="text-[10px] uppercase font-bold tracking-[0.22em] text-[#2C302E]/55">
              Price (ETB)
            </h4>
            <span className="font-mono text-[10px] font-bold text-[#2C302E]/70">
              {formatEtb(rangeMin)} – {formatEtb(rangeMax)}
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5 mb-5">
            {pricePresets.map((preset) => {
              const active = pricePresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onApplyPreset(preset.id)}
                  className={`px-2.5 py-1.5 text-[10px] font-bold tracking-wide border transition-colors ${
                    active
                      ? 'border-[#B85D43] bg-[#B85D43]/10 text-[#B85D43]'
                      : 'border-[#E8E2D9] text-[#2C302E]/65 hover:border-[#D4A373]'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          <div className="relative h-8 mb-2">
            <div className="absolute left-0 right-0 top-1/2 -translate-y-1/2 h-[2px] bg-[#E8E2D9]" />
            <div
              className="absolute top-1/2 -translate-y-1/2 h-[2px] bg-[#B85D43]"
              style={{ left: `${minPct}%`, width: `${Math.max(maxPct - minPct, 0)}%` }}
            />
            <input
              type="range"
              min={priceBounds.min}
              max={priceBounds.max}
              step={Math.max(1, Math.round(rangeSpan / 100))}
              value={rangeMin}
              onChange={(e) => onRangeMinChange(Number(e.target.value))}
              className="absolute inset-0 w-full appearance-none bg-transparent pointer-events-none [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:h-3.5 [&::-webkit-slider-thumb]:w-3.5 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-[#2C302E] [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-white [&::-webkit-slider-thumb]:shadow [&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:h-3.5 [&::-moz-range-thumb]:w-3.5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:bg-[#2C302E] [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-white"
              aria-label="Minimum price in ETB"
            />
            <input
              type="range"
              min={priceBounds.min}
              max={priceBounds.max}
              step={Math.max(1, Math.round(rangeSpan / 100))}
              value={rangeMax}
              onChange={(e) => onRangeMaxChange(Number(e.target.value))}
              className="absolute inset-0 w-full appearance-none bg-transparent pointer-events-none [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:h-3.5 [&::-webkit-slider-thumb]:w-3.5 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-[#B85D43] [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-white [&::-webkit-slider-thumb]:shadow [&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:h-3.5 [&::-moz-range-thumb]:w-3.5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:bg-[#B85D43] [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-white"
              aria-label="Maximum price in ETB"
            />
          </div>

          <div className="flex justify-between text-[10px] font-mono text-[#2C302E]/40">
            <span>{formatEtb(priceBounds.min)}</span>
            <span>{formatEtb(priceBounds.max)}</span>
          </div>
        </section>

        <section className="px-5 py-5">
          <h4 className="text-[10px] uppercase font-bold tracking-[0.22em] text-[#2C302E]/55 mb-3">
            Size
          </h4>
          <div className="grid grid-cols-4 gap-1.5">
            {SIZE_OPTIONS.map((size) => {
              const active = filters.size === size;
              const short = size === 'Medium' ? 'M' : size === 'Large' ? 'L' : size;
              return (
                <button
                  key={size}
                  type="button"
                  onClick={() => onFiltersChange({ size: active ? null : size })}
                  className={`h-10 text-[11px] font-bold border transition-colors ${
                    active
                      ? 'bg-[#2C302E] text-white border-[#2C302E]'
                      : 'border-[#E8E2D9] text-[#2C302E] hover:border-[#2C302E]/40'
                  }`}
                  aria-pressed={active}
                  title={size}
                >
                  {short}
                </button>
              );
            })}
          </div>
        </section>

        {facets.colors.length > 0 && (
          <section className="px-5 py-5">
            <h4 className="text-[10px] uppercase font-bold tracking-[0.22em] text-[#2C302E]/55 mb-3">
              Color
            </h4>
            <div className="flex flex-wrap gap-2.5">
              {facets.colors.map((color) => {
                const active = filters.color === color;
                return (
                  <button
                    key={color}
                    type="button"
                    onClick={() => onFiltersChange({ color: active ? null : color })}
                    className={`w-7 h-7 rounded-full border transition-transform ${
                      active
                        ? 'ring-2 ring-offset-2 ring-[#B85D43] scale-110'
                        : 'border-black/10 hover:scale-105'
                    }`}
                    style={{ backgroundColor: color }}
                    aria-label={`Filter by color ${color}`}
                    aria-pressed={active}
                  />
                );
              })}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
