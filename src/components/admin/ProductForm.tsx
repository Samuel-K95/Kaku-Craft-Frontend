'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, UploadCloud } from 'lucide-react';
import { adminInputClass, adminLabelClass } from '@/components/admin/formStyles';
import { Checkbox } from '@/components/ui/checkbox';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { api, normalizeError } from '@/lib/api';
import { toast } from '@/lib/toast';
import { isClothingCategory } from '@/lib/clothing';
import {
  AdminCategoryOption,
  CLOTHING_SIZES,
  ProductDraft,
  buildWritePayload,
  emptySizeStocks,
  sumSizeStocks,
} from '@/lib/adminProducts';
import { ApiCategory, ApiProduct } from '@/types/products';

export function useAdminCategoriesQuery() {
  return useQuery({
    queryKey: ['admin-categories'],
    queryFn: async () => {
      const data = await api.get<ApiCategory[]>('/products/categories/');
      if (!Array.isArray(data)) {
        throw new Error('Unexpected categories response from API.');
      }
      return data;
    },
    staleTime: 30 * 1000,
    retry: 2,
  });
}

export const toCategoryOptions = (categories: ApiCategory[]): AdminCategoryOption[] =>
  categories.map((c) => ({ id: String(c.id), name: c.name, slug: c.slug }));

/** Create or update a product (plus optional primary photo) and refresh every catalog view. */
export function useSaveProductMutation(serverCategories: ApiCategory[]) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ draft, imageFile }: { draft: ProductDraft; imageFile: File | null }) => {
      const payload = buildWritePayload(draft, serverCategories);
      const saved =
        draft.isNew || !draft.slug
          ? await api.post<ApiProduct>('/products/items/', payload)
          : await api.patch<ApiProduct>(`/products/items/${draft.slug}/`, payload);

      if (imageFile && saved.slug) {
        const formData = new FormData();
        formData.append('image', imageFile);
        formData.append('is_primary', 'true');
        await api.upload(`/products/items/${saved.slug}/images/`, formData);
      }
      return saved;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin-products'] });
      void queryClient.invalidateQueries({ queryKey: ['products'] });
    },
  });
}

interface ProductFormProps {
  /** Seed values; remount with a new `key` to load a different product. */
  initial: ProductDraft;
  categories: AdminCategoryOption[];
  submitting: boolean;
  submitLabel?: string;
  onSubmit: (draft: ProductDraft, imageFile: File | null) => Promise<void>;
  onCancel?: () => void;
}

export const ProductForm: React.FC<ProductFormProps> = ({
  initial,
  categories,
  submitting,
  submitLabel = 'Save Product',
  onSubmit,
  onCancel,
}) => {
  const [draft, setDraft] = useState<ProductDraft>(initial);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [colorDraft, setColorDraft] = useState('#B85D43');
  const [formError, setFormError] = useState('');

  const categoryMap = Object.fromEntries(categories.map((c) => [c.id, c]));
  const isClothing = isClothingCategory(draft.categorySlug || categoryMap[draft.categoryId]?.slug);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!draft.name.trim()) {
      setFormError('Give the product a name.');
      toast.info('Give the product a name.', 'Missing name');
      return;
    }
    if (!draft.categoryId) {
      setFormError('Choose a category.');
      toast.info('Choose a category.', 'Missing category');
      return;
    }
    const tiktok = draft.tiktokUrl.trim();
    if (tiktok && !/^https?:\/\//i.test(tiktok)) {
      setFormError('TikTok link must start with http:// or https://.');
      toast.info('TikTok link must start with http:// or https://.', 'Invalid link');
      return;
    }
    try {
      await onSubmit(draft, imageFile);
      toast.success(
        draft.isNew || !draft.slug ? 'Product created.' : 'Product changes saved.',
        'Saved'
      );
    } catch (err) {
      const msg = normalizeError(err);
      setFormError(msg);
      toast.error(msg, 'Couldn’t save product');
    }
  };

  const addColor = () => {
    const next = colorDraft.trim();
    if (!/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(next)) {
      setFormError('Use a hex color like #B85D43.');
      return;
    }
    if (draft.colors.some((c) => c.toLowerCase() === next.toLowerCase())) return;
    setFormError('');
    setDraft({ ...draft, colors: [...draft.colors, next.toUpperCase()] });
  };

  return (
    <form className="space-y-5" onSubmit={handleSubmit}>
      {formError && (
        <div className="rounded-2xl bg-[#B85D43]/10 border border-[#B85D43]/20 px-4 py-3 text-xs font-bold text-[#B85D43]">
          {formError}
        </div>
      )}

      {!draft.isNew && (
        <div className="rounded-2xl bg-[#EFEBE4]/70 border border-[#EFEBE4] px-4 py-3 space-y-1">
          <p className="text-[10px] uppercase tracking-widest font-bold text-[#2C302E]/45">
            Product details
          </p>
          <p className="font-mono text-xs text-[#2C302E]/70">
            ID {draft.id}
            {draft.slug ? ` · ${draft.slug}` : ''}
          </p>
          <div className="relative mt-2 w-full aspect-[4/3] rounded-2xl overflow-hidden bg-[#EFEBE4]">
            <Image src={draft.image} alt={draft.name} fill className="object-cover" />
          </div>
        </div>
      )}

      <div className="space-y-2">
        <label className={adminLabelClass}>Name</label>
        <input
          className={adminInputClass}
          value={draft.name}
          onChange={(e) => setDraft({ ...draft, name: e.target.value })}
          required
        />
      </div>
      <div className="space-y-2">
        <label className={adminLabelClass}>Description</label>
        <textarea
          className={adminInputClass}
          rows={4}
          value={draft.description}
          onChange={(e) => setDraft({ ...draft, description: e.target.value })}
        />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <label className={adminLabelClass}>Price (ETB)</label>
          <input
            type="number"
            step="0.01"
            min={0}
            className={adminInputClass}
            value={draft.price}
            onChange={(e) => setDraft({ ...draft, price: Number(e.target.value) })}
          />
        </div>
        <div className="space-y-2">
          <label className={adminLabelClass}>Production days</label>
          <input
            type="number"
            min={1}
            className={adminInputClass}
            value={draft.estimatedDays}
            onChange={(e) => setDraft({ ...draft, estimatedDays: Number(e.target.value) })}
          />
        </div>
      </div>
      <div className="space-y-2">
        <label className={adminLabelClass}>Category</label>
        <Select
          value={draft.categoryId || undefined}
          onValueChange={(nextId) => {
            const nextSlug = categoryMap[nextId]?.slug || '';
            const nextName = categoryMap[nextId]?.name || '';
            const nextClothing = isClothingCategory(nextSlug);
            const nextStocks = nextClothing ? draft.sizeStocks : emptySizeStocks();
            const nextStock = nextClothing ? sumSizeStocks(nextStocks) : draft.stock;
            setDraft({
              ...draft,
              categoryId: nextId,
              categorySlug: nextSlug,
              categoryName: nextName,
              sizeStocks: nextStocks,
              stock: nextStock,
            });
          }}
        >
          <SelectTrigger aria-label="Category">
            <SelectValue placeholder="Select category…" />
          </SelectTrigger>
          <SelectContent>
            {categories.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <label className="flex items-center gap-3 text-xs font-bold uppercase tracking-widest text-[#2C302E]/70 cursor-pointer">
        <Checkbox
          checked={draft.active}
          onCheckedChange={(checked) => setDraft({ ...draft, active: checked === true })}
          aria-label="Active on shop"
        />
        Active on shop
      </label>

      {isClothing ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <label className={adminLabelClass}>Stock by size</label>
            <span className="text-[10px] font-mono uppercase tracking-wider text-[#2C302E]/50">
              Total {sumSizeStocks(draft.sizeStocks)}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {CLOTHING_SIZES.map((size) => (
              <div key={size} className="space-y-1.5">
                <label className="text-[10px] uppercase tracking-widest font-bold text-[#2C302E]/55">
                  {size}
                </label>
                <input
                  type="number"
                  min={0}
                  className={adminInputClass}
                  value={draft.sizeStocks[size]}
                  onChange={(e) => {
                    const nextStocks = {
                      ...draft.sizeStocks,
                      [size]: Math.max(0, Number(e.target.value) || 0),
                    };
                    setDraft({ ...draft, sizeStocks: nextStocks, stock: sumSizeStocks(nextStocks) });
                  }}
                />
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <label className={adminLabelClass}>Stock</label>
          <input
            type="number"
            min={0}
            className={adminInputClass}
            value={draft.stock}
            onChange={(e) =>
              setDraft({ ...draft, stock: Math.max(0, Number(e.target.value) || 0) })
            }
          />
        </div>
      )}

      <div className="space-y-3">
        <label className={adminLabelClass}>Available colors</label>
        <div className="flex flex-wrap items-center gap-2">
          {(draft.colors || []).map((hex) => (
            <button
              key={hex}
              type="button"
              onClick={() => setDraft({ ...draft, colors: draft.colors.filter((c) => c !== hex) })}
              className="group relative w-9 h-9 rounded-full border border-[#2C302E]/15 shadow-sm"
              style={{ backgroundColor: hex }}
              title={`Remove ${hex}`}
              aria-label={`Remove color ${hex}`}
            >
              <span className="absolute inset-0 rounded-full bg-black/40 text-white text-[10px] font-bold opacity-0 group-hover:opacity-100 flex items-center justify-center">
                ×
              </span>
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <input
            type="color"
            value={colorDraft}
            onChange={(e) => setColorDraft(e.target.value)}
            className="h-10 w-12 rounded-lg border border-[#2C302E]/10 bg-transparent p-1"
            aria-label="Pick color"
          />
          <input
            type="text"
            value={colorDraft}
            onChange={(e) => setColorDraft(e.target.value)}
            placeholder="#B85D43"
            className={`${adminInputClass} flex-1`}
          />
          <button
            type="button"
            onClick={addColor}
            className="inline-flex items-center gap-1 px-4 py-2.5 rounded-full text-[10px] uppercase tracking-widest font-bold border border-[#2C302E]/15 hover:bg-[#EFEBE4]"
          >
            <Plus className="w-3 h-3" /> Add
          </button>
        </div>
      </div>

      <div className="space-y-2">
        <label className={adminLabelClass}>Product Photo</label>
        <div className="flex items-center gap-4">
          <label className="cursor-pointer inline-flex items-center gap-2 border border-[#2C302E]/15 px-4 py-2.5 rounded-full text-[10px] font-bold uppercase tracking-widest hover:bg-[#EFEBE4]">
            <UploadCloud className="w-3.5 h-3.5" />
            <span>Choose Photo</span>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                if (e.target.files && e.target.files[0]) {
                  setImageFile(e.target.files[0]);
                }
              }}
            />
          </label>
          {imageFile && (
            <span className="text-xs font-mono text-[#52796F] truncate">{imageFile.name}</span>
          )}
        </div>
      </div>

      <div className="space-y-2">
        <label className={adminLabelClass} htmlFor="product-tiktok">
          TikTok video <span className="normal-case tracking-normal font-medium text-[#2C302E]/45">(optional)</span>
        </label>
        <input
          id="product-tiktok"
          type="url"
          inputMode="url"
          placeholder="https://www.tiktok.com/@studio/video/…"
          className={adminInputClass}
          value={draft.tiktokUrl}
          onChange={(e) => setDraft({ ...draft, tiktokUrl: e.target.value })}
        />
        <p className="text-[11px] text-[#2C302E]/50 font-medium">
          Paste a TikTok video link to show “See it in motion” on the product page. Leave blank to hide it.
        </p>
      </div>

      <div className="flex flex-col-reverse sm:flex-row gap-3 pt-2">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="sm:w-auto w-full py-3.5 px-8 rounded-full border border-[#2C302E]/15 text-[10px] uppercase tracking-widest font-bold hover:bg-[#EFEBE4] transition-colors"
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={submitting}
          className="flex-1 inline-flex items-center justify-center gap-2 py-3.5 rounded-full bg-[#B85D43] text-white text-[10px] uppercase tracking-widest font-bold hover:bg-[#9c4d37] transition-colors disabled:opacity-50"
        >
          {submitting ? (
            <>
              <LoadingSpinner size="sm" className="text-white" />
              Saving…
            </>
          ) : (
            submitLabel
          )}
        </button>
      </div>
    </form>
  );
};
