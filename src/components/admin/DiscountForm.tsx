'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Check, Plus, Search, X } from 'lucide-react';
import { useAdminCategoriesQuery } from '@/components/admin/ProductForm';
import {
  adminCardClass,
  adminInputClass,
  adminLabelClass,
  adminPrimaryButtonClass,
  adminSecondaryButtonClass,
} from '@/components/admin/formStyles';
import { SaleBadge } from '@/components/shop/PriceTag';
import { Checkbox } from '@/components/ui/checkbox';
import { DateTimePicker } from '@/components/ui/date-picker';
import { LoadingSpinner, LoadingState } from '@/components/ui/LoadingSpinner';
import { api, normalizeError } from '@/lib/api';
import { toast } from '@/lib/toast';
import { FALLBACK_PRODUCT_IMAGE } from '@/lib/adminProducts';
import { formatEtb } from '@/lib/money';
import type { ApiDiscount, DiscountPayload } from '@/types/discounts';
import type { ApiPaginated, ApiProduct } from '@/types/products';

export const MAX_DISCOUNT_PERCENT = 99;

export interface DiscountDraft {
  name: string;
  percent: string;
  appliesToAll: boolean;
  productIds: number[];
  categoryIds: number[];
  /** `datetime-local` values in the admin's timezone. */
  startsAt: string;
  endsAt: string;
  isActive: boolean;
}

type PickedProduct = Pick<ApiProduct, 'id' | 'name' | 'price' | 'images'>;

function toLocalInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

export function emptyDiscountDraft(): DiscountDraft {
  const start = new Date();
  start.setSeconds(0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 14);
  end.setHours(23, 59, 0, 0);
  return {
    name: '',
    percent: '10',
    appliesToAll: true,
    productIds: [],
    categoryIds: [],
    startsAt: toLocalInput(start),
    endsAt: toLocalInput(end),
    isActive: true,
  };
}

export function draftFromDiscount(d: ApiDiscount): DiscountDraft {
  return {
    name: d.name,
    percent: String(Number(d.percent)),
    appliesToAll: d.applies_to_all,
    productIds: [...d.product_ids],
    categoryIds: [...d.category_ids],
    startsAt: toLocalInput(new Date(d.starts_at)),
    endsAt: toLocalInput(new Date(d.ends_at)),
    isActive: d.is_active,
  };
}

function validate(draft: DiscountDraft): string | null {
  if (!draft.name.trim()) return 'Give the sale a name.';
  const percent = Number(draft.percent);
  if (!Number.isFinite(percent) || percent < 0.01 || percent > MAX_DISCOUNT_PERCENT) {
    return `Percent must be between 0.01 and ${MAX_DISCOUNT_PERCENT}.`;
  }
  if (!draft.startsAt || !draft.endsAt) return 'Pick a start and end time.';
  if (new Date(draft.endsAt) <= new Date(draft.startsAt)) return 'The sale must end after it starts.';
  if (!draft.appliesToAll && draft.productIds.length === 0 && draft.categoryIds.length === 0) {
    return 'Choose at least one category or product, or apply to the whole catalog.';
  }
  return null;
}

function toPayload(draft: DiscountDraft): DiscountPayload {
  return {
    name: draft.name.trim(),
    percent: String(Number(draft.percent)),
    applies_to_all: draft.appliesToAll,
    product_ids: draft.appliesToAll ? [] : draft.productIds,
    category_ids: draft.appliesToAll ? [] : draft.categoryIds,
    starts_at: new Date(draft.startsAt).toISOString(),
    ends_at: new Date(draft.endsAt).toISOString(),
    is_active: draft.isActive,
  };
}

function useDebounced<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

interface DiscountFormProps {
  /** Seed values; remount with a new `key` to load a different discount. */
  initial: DiscountDraft;
  submitting: boolean;
  submitLabel: string;
  onSubmit: (payload: DiscountPayload) => Promise<void>;
  onCancel: () => void;
}

export const DiscountForm: React.FC<DiscountFormProps> = ({
  initial,
  submitting,
  submitLabel,
  onSubmit,
  onCancel,
}) => {
  const [draft, setDraft] = useState<DiscountDraft>(initial);
  const [error, setError] = useState('');
  const [productSearch, setProductSearch] = useState('');
  const [picked, setPicked] = useState<Record<number, PickedProduct>>({});
  const debouncedSearch = useDebounced(productSearch.trim());
  const set = (patch: Partial<DiscountDraft>) => setDraft((prev) => ({ ...prev, ...patch }));

  const { data: categories = [], isLoading: categoriesLoading } = useAdminCategoriesQuery();

  const { data: searchPage, isFetching: searching } = useQuery({
    queryKey: ['discount-product-search', debouncedSearch],
    queryFn: () => {
      const q = new URLSearchParams({ page: '1', page_size: '10' });
      if (debouncedSearch) q.set('search', debouncedSearch);
      return api.get<ApiPaginated<ApiProduct>>(`/products/items/?${q.toString()}`);
    },
    enabled: !draft.appliesToAll,
    placeholderData: keepPreviousData,
  });

  const initialIds = initial.productIds;
  const { data: initialProducts } = useQuery({
    queryKey: ['discount-products-by-id', initialIds],
    queryFn: () =>
      api.get<ApiPaginated<ApiProduct>>(
        `/products/items/?ids=${initialIds.join(',')}&page_size=${Math.max(initialIds.length, 1)}`
      ),
    enabled: initialIds.length > 0,
  });

  const knownProducts = useMemo(() => {
    const map: Record<number, PickedProduct> = {};
    for (const p of initialProducts?.results ?? []) map[p.id] = p;
    return { ...map, ...picked };
  }, [initialProducts, picked]);

  const toggleProduct = (p: PickedProduct) => {
    setPicked((prev) => ({ ...prev, [p.id]: p }));
    set({
      productIds: draft.productIds.includes(p.id)
        ? draft.productIds.filter((id) => id !== p.id)
        : [...draft.productIds, p.id],
    });
  };

  const toggleCategory = (id: number) =>
    set({
      categoryIds: draft.categoryIds.includes(id)
        ? draft.categoryIds.filter((c) => c !== id)
        : [...draft.categoryIds, id],
    });

  const percent = Number(draft.percent);
  const percentValid = Number.isFinite(percent) && percent > 0 && percent <= MAX_DISCOUNT_PERCENT;
  const examplePrice = 1000;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const problem = validate(draft);
    if (problem) {
      setError(problem);
      toast.info(problem, 'Check the form');
      return;
    }
    setError('');
    try {
      await onSubmit(toPayload(draft));
      toast.success('Sale details are saved.', 'Sale saved');
    } catch (err) {
      const msg = normalizeError(err);
      setError(msg);
      toast.error(msg, 'Couldn’t save sale');
    }
  };

  return (
    <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_300px] gap-6 items-start">
      <div className="space-y-6">
        <section className={`${adminCardClass} space-y-5`}>
          <h2 className="font-serif text-2xl text-[#2C302E]">Sale</h2>
          {error && (
            <div className="rounded-2xl bg-[#B85D43]/10 border border-[#B85D43]/20 px-4 py-3 text-xs font-bold text-[#B85D43]">
              {error}
            </div>
          )}
          <div className="space-y-2">
            <label className={adminLabelClass} htmlFor="discount-name">
              Name
            </label>
            <input
              id="discount-name"
              className={adminInputClass}
              value={draft.name}
              onChange={(e) => set({ name: e.target.value })}
              placeholder="e.g. Timket Sale"
              required
            />
            <p className="text-xs text-[#2C302E]/50">Shown to customers on the product page.</p>
          </div>
          <div className="space-y-2">
            <label className={adminLabelClass} htmlFor="discount-percent">
              Percent off
            </label>
            <div className="relative max-w-[200px]">
              <input
                id="discount-percent"
                type="number"
                min={0.01}
                max={MAX_DISCOUNT_PERCENT}
                step={0.01}
                className={`${adminInputClass} pr-10`}
                value={draft.percent}
                onChange={(e) => set({ percent: e.target.value })}
                required
              />
              <span className="absolute right-4 top-1/2 -translate-y-1/2 text-sm font-bold text-[#2C302E]/50">
                %
              </span>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className={adminLabelClass} htmlFor="discount-starts">
                Starts
              </label>
              <DateTimePicker
                id="discount-starts"
                value={draft.startsAt}
                onChange={(startsAt) => set({ startsAt })}
              />
            </div>
            <div className="space-y-2">
              <label className={adminLabelClass} htmlFor="discount-ends">
                Ends
              </label>
              <DateTimePicker
                id="discount-ends"
                value={draft.endsAt}
                onChange={(endsAt) => set({ endsAt })}
              />
            </div>
          </div>
          <label className="flex items-center gap-3 cursor-pointer select-none">
            <Checkbox
              checked={draft.isActive}
              onCheckedChange={(checked) => set({ isActive: checked === true })}
              aria-label="Active"
            />
            <span className="text-sm font-bold text-[#2C302E]">Active</span>
            <span className="text-xs text-[#2C302E]/50">Untick to pause without deleting.</span>
          </label>
        </section>

        <section className={`${adminCardClass} space-y-5`}>
          <h2 className="font-serif text-2xl text-[#2C302E]">Applies to</h2>
          <div className="inline-flex items-center gap-1.5 p-1.5 rounded-full bg-[#EFEBE4]/85 border border-[#EFEBE4]">
            {(
              [
                [true, 'Whole catalog'],
                [false, 'Selected categories & products'],
              ] as const
            ).map(([value, label]) => (
              <button
                key={label}
                type="button"
                onClick={() => set({ appliesToAll: value })}
                className={`px-4 py-2 rounded-full text-[10px] uppercase tracking-widest font-bold transition-colors ${
                  draft.appliesToAll === value
                    ? 'bg-[#B85D43] text-white shadow-sm'
                    : 'text-[#2C302E]/70 hover:bg-[#FDFBF7]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {!draft.appliesToAll && (
            <>
              <div className="space-y-2">
                <p className={adminLabelClass}>Categories</p>
                {categoriesLoading ? (
                  <LoadingState label="Loading categories" className="py-6" size="md" />
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {categories.map((c) => {
                      const on = draft.categoryIds.includes(c.id);
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => toggleCategory(c.id)}
                          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full border text-xs font-bold transition-colors ${
                            on
                              ? 'border-[#B85D43] bg-[#B85D43] text-white'
                              : 'border-[#EFEBE4] text-[#2C302E]/70 hover:border-[#D4A373]'
                          }`}
                        >
                          {on && <Check className="w-3.5 h-3.5" />}
                          {c.name}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="space-y-3">
                <p className={adminLabelClass}>Products</p>
                {draft.productIds.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {draft.productIds.map((id) => (
                      <span
                        key={id}
                        className="inline-flex items-center gap-1.5 pl-3 pr-1.5 py-1.5 rounded-full bg-[#EFEBE4] text-xs font-bold text-[#2C302E]"
                      >
                        {knownProducts[id]?.name ?? `Product #${id}`}
                        <button
                          type="button"
                          aria-label="Remove product"
                          onClick={() => set({ productIds: draft.productIds.filter((p) => p !== id) })}
                          className="w-5 h-5 rounded-full flex items-center justify-center hover:bg-[#B85D43]/15 hover:text-[#B85D43]"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
                <div className="relative">
                  <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-[#2C302E]/40" />
                  <input
                    value={productSearch}
                    onChange={(e) => setProductSearch(e.target.value)}
                    placeholder="Search products to add"
                    className={`${adminInputClass} pl-11`}
                  />
                </div>
                <div
                  className={`grid grid-cols-1 sm:grid-cols-2 gap-2 transition-opacity ${
                    searching ? 'opacity-60' : ''
                  }`}
                >
                  {(searchPage?.results ?? []).map((p) => {
                    const on = draft.productIds.includes(p.id);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => toggleProduct(p)}
                        className={`flex items-center gap-3 rounded-2xl border px-3 py-2.5 text-left transition-colors ${
                          on
                            ? 'border-[#B85D43] bg-[#B85D43]/5'
                            : 'border-[#EFEBE4] hover:border-[#D4A373] hover:bg-[#EFEBE4]/40'
                        }`}
                      >
                        <div className="relative w-10 h-10 rounded-lg overflow-hidden bg-[#EFEBE4] shrink-0">
                          <Image
                            src={p.images?.[0]?.image || FALLBACK_PRODUCT_IMAGE}
                            alt={p.name}
                            fill
                            sizes="40px"
                            className="object-cover"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-bold text-[#2C302E] truncate">{p.name}</p>
                          <p className="text-xs text-[#2C302E]/55">
                            {formatEtb(Number(p.price))} · {p.category_name}
                          </p>
                        </div>
                        {on ? (
                          <Check className="w-4 h-4 text-[#B85D43] shrink-0" />
                        ) : (
                          <Plus className="w-4 h-4 text-[#2C302E]/40 shrink-0" />
                        )}
                      </button>
                    );
                  })}
                  {searchPage && searchPage.results.length === 0 && (
                    <p className="text-sm text-[#2C302E]/50 py-2">No products match.</p>
                  )}
                </div>
              </div>
            </>
          )}
        </section>
      </div>

      <aside className={`${adminCardClass} lg:sticky lg:top-6 space-y-5`}>
        <h2 className="font-serif text-2xl text-[#2C302E]">Preview</h2>
        <div className="space-y-3">
          {percentValid ? (
            <>
              <SaleBadge percent={percent} />
              <p className="font-mono text-sm">
                <span className="font-bold text-[#B85D43]">
                  {formatEtb(Math.round(examplePrice * (100 - percent)) / 100)}
                </span>{' '}
                <span className="line-through text-[#2C302E]/40">{formatEtb(examplePrice)}</span>
              </p>
              <p className="text-xs text-[#2C302E]/50">
                How a {formatEtb(examplePrice)} item shows in the shop while this sale runs. If several
                sales cover one product, the biggest percent wins.
              </p>
            </>
          ) : (
            <p className="text-xs text-[#2C302E]/50">Enter a percent to preview.</p>
          )}
        </div>
        <div className="flex flex-col gap-2 pt-2 border-t border-[#EFEBE4]">
          <button type="submit" disabled={submitting} className={adminPrimaryButtonClass}>
            {submitting ? (
              <>
                <LoadingSpinner size="sm" className="text-white" />
                Saving…
              </>
            ) : (
              submitLabel
            )}
          </button>
          <button type="button" onClick={onCancel} className={adminSecondaryButtonClass}>
            Cancel
          </button>
        </div>
      </aside>
    </form>
  );
};
