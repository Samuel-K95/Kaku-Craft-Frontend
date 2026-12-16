'use client';

import React, { useMemo, useState } from 'react';
import Image from 'next/image';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Pencil, Trash2, Search, UploadCloud } from 'lucide-react';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { ConfirmDialog } from '@/components/admin/ConfirmDialog';
import { SlideOverForm, adminInputClass, adminLabelClass } from '@/components/admin/SlideOverForm';
import { api, normalizeError } from '@/lib/api';
import { isClothingCategory } from '@/lib/clothing';
import { ApiCategory, ApiProduct, ApiProductSize } from '@/types/products';
import { formatEtb } from '@/lib/money';

type InnerTab = 'products' | 'categories';

const CLOTHING_SIZES: ApiProductSize[] = ['Medium', 'Large', 'XL', 'XXL'];
const FALLBACK_IMAGE =
  'https://images.unsplash.com/photo-1434389677669-e08b4cac3105?q=80&w=900&auto=format&fit=crop';

type SizeStockMap = Record<ApiProductSize, number>;

type ProductRow = {
  id: string;
  slug?: string;
  name: string;
  description: string;
  price: number;
  image: string;
  categoryId: string;
  categorySlug?: string;
  categoryName: string;
  stock: number;
  sizeStocks: SizeStockMap;
  colors: string[];
  estimatedDays: number;
  status: string;
  active: boolean;
};

type ProductDraft = ProductRow & { isNew: boolean };

const emptySizeStocks = (): SizeStockMap => ({
  Medium: 0,
  Large: 0,
  XL: 0,
  XXL: 0,
});

const sizeStocksFromApi = (variants: ApiProduct['size_variants'] | undefined): SizeStockMap => {
  const stocks = emptySizeStocks();
  for (const v of variants || []) {
    if (v.size in stocks) {
      stocks[v.size] = Math.max(0, v.stock_quantity || 0);
    }
  }
  return stocks;
};

const sumSizeStocks = (stocks: SizeStockMap) =>
  CLOTHING_SIZES.reduce((total, size) => total + Math.max(0, stocks[size] || 0), 0);

const emptyProduct = (categoryId = '', categorySlug = '', categoryName = ''): ProductDraft => ({
  id: '',
  name: '',
  description: '',
  price: 0,
  image: FALLBACK_IMAGE,
  categoryId,
  categorySlug,
  categoryName,
  stock: 0,
  sizeStocks: emptySizeStocks(),
  colors: [],
  estimatedDays: 14,
  status: 'active',
  active: true,
  isNew: true,
});

function mapApiProduct(p: ApiProduct): ProductRow {
  const sizeStocks = sizeStocksFromApi(p.size_variants);
  const clothing = isClothingCategory(p.category_slug);
  const stock = clothing
    ? sumSizeStocks(sizeStocks)
    : typeof p.stock_quantity === 'number'
      ? p.stock_quantity
      : 0;
  return {
    id: String(p.id),
    slug: p.slug,
    name: p.name,
    description: p.description || '',
    price: typeof p.price === 'string' ? parseFloat(p.price) : p.price,
    image: p.images?.[0]?.image || FALLBACK_IMAGE,
    categoryId: String(p.category),
    categorySlug: p.category_slug,
    categoryName: p.category_name || 'Uncategorized',
    stock,
    sizeStocks,
    colors: Array.isArray(p.colors) ? p.colors : [],
    estimatedDays: typeof p.production_days === 'number' ? p.production_days : 14,
    status: p.status || 'active',
    active: p.is_active && p.status !== 'archived',
  };
}

function buildWritePayload(p: ProductDraft, categories: ApiCategory[]) {
  const catId = parseInt(p.categoryId, 10);
  const categoryMeta =
    categories.find((c) => c.id === catId) ||
    categories.find((c) => String(c.id) === p.categoryId) ||
    categories[0];
  const category = categoryMeta?.id;
  if (!category) {
    throw new Error('Please create a category before saving products.');
  }
  const clothing = isClothingCategory(p.categorySlug || categoryMeta.slug);
  const size_variants = clothing
    ? CLOTHING_SIZES.map((size) => ({
        size,
        stock_quantity: Math.max(0, Math.floor(p.sizeStocks[size] || 0)),
      }))
    : [];
  const stock = clothing ? sumSizeStocks(p.sizeStocks) : Math.max(0, Math.floor(p.stock));
  return {
    name: p.name,
    category,
    description: p.description || `${p.name} — handcrafted by ከኩ craft.`,
    price: p.price,
    size: clothing ? CLOTHING_SIZES.join(', ') : '',
    stock_quantity: stock,
    production_days: p.estimatedDays || 14,
    status: p.active ? (stock > 0 ? 'active' : 'out_of_stock') : 'archived',
    is_active: p.active,
    colors: p.colors || [],
    size_variants,
  };
}

export default function AdminProductsPage() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<InnerTab>('products');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<ProductDraft | null>(null);
  const [catEdit, setCatEdit] = useState<{ id?: string; slug?: string; name: string; isNew: boolean } | null>(
    null
  );
  const [confirmDelete, setConfirmDelete] = useState<{
    type: 'product' | 'category';
    id: string;
    slug?: string;
    name: string;
  } | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [colorDraft, setColorDraft] = useState('#B85D43');
  const [formError, setFormError] = useState('');
  const [actionError, setActionError] = useState('');

  const {
    data: serverProducts = [],
    isLoading: productsLoading,
    isError: productsError,
    error: productsErr,
    refetch: refetchProducts,
  } = useQuery({
    queryKey: ['admin-products'],
    queryFn: async () => {
      const data = await api.get<ApiProduct[]>('/products/items/');
      if (!Array.isArray(data)) {
        throw new Error('Unexpected products response from API.');
      }
      return data;
    },
    staleTime: 30 * 1000,
    retry: 2,
  });

  const {
    data: serverCategories = [],
    isLoading: categoriesLoading,
    isError: categoriesError,
    error: categoriesErr,
  } = useQuery({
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

  const products = useMemo(() => serverProducts.map(mapApiProduct), [serverProducts]);

  const categories = useMemo(
    () =>
      serverCategories.map((c) => ({
        id: String(c.id),
        name: c.name,
        slug: c.slug,
      })),
    [serverCategories]
  );

  const categoryMap = useMemo(
    () => Object.fromEntries(categories.map((c) => [c.id, c])),
    [categories]
  );

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.slug?.toLowerCase().includes(q) ||
        p.categoryName.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q)
    );
  }, [products, search]);

  const invalidateCatalog = () => {
    void queryClient.invalidateQueries({ queryKey: ['admin-products'] });
    void queryClient.invalidateQueries({ queryKey: ['admin-categories'] });
    void queryClient.invalidateQueries({ queryKey: ['products'] });
    void queryClient.invalidateQueries({ queryKey: ['categories'] });
  };

  const saveProductMutation = useMutation({
    mutationFn: async (p: ProductDraft) => {
      const payload = buildWritePayload(p, serverCategories);
      const saved =
        p.isNew || !p.slug
          ? await api.post<ApiProduct>('/products/items/', payload)
          : await api.patch<ApiProduct>(`/products/items/${p.slug}/`, payload);

      if (imageFile && saved.slug) {
        const formData = new FormData();
        formData.append('image', imageFile);
        formData.append('is_primary', 'true');
        await api.upload(`/products/items/${saved.slug}/images/`, formData);
      }
      return saved;
    },
    onSuccess: () => {
      invalidateCatalog();
      setEditing(null);
      setImageFile(null);
      setFormError('');
    },
  });

  const deleteProductMutation = useMutation({
    mutationFn: (slug: string) => api.delete(`/products/items/${slug}/`),
    onSuccess: () => invalidateCatalog(),
    onError: (err) => setActionError(normalizeError(err)),
  });

  const saveCategoryMutation = useMutation({
    mutationFn: async (cat: { slug?: string; name: string; isNew: boolean }) => {
      if (cat.isNew || !cat.slug) {
        return api.post<ApiCategory>('/products/categories/', {
          name: cat.name,
          description: '',
        });
      }
      return api.patch<ApiCategory>(`/products/categories/${cat.slug}/`, {
        name: cat.name,
      });
    },
    onSuccess: () => {
      invalidateCatalog();
      setCatEdit(null);
      setFormError('');
    },
  });

  const deleteCategoryMutation = useMutation({
    mutationFn: (slug: string) => api.delete(`/products/categories/${slug}/`),
    onSuccess: () => invalidateCatalog(),
    onError: (err) => setActionError(normalizeError(err)),
  });

  const saveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!editing || !editing.name.trim()) return;
    try {
      await saveProductMutation.mutateAsync(editing);
    } catch (err) {
      setFormError(normalizeError(err));
    }
  };

  const openProduct = (p: ProductRow) => {
    setEditing({
      ...p,
      description: p.description || '',
      sizeStocks: p.sizeStocks || emptySizeStocks(),
      colors: p.colors || [],
      isNew: false,
    });
    setColorDraft('#B85D43');
    setImageFile(null);
    setFormError('');
  };

  const editingIsClothing = editing
    ? isClothingCategory(editing.categorySlug || categoryMap[editing.categoryId]?.slug)
    : false;

  const listError =
    (productsError && normalizeError(productsErr)) ||
    (categoriesError && normalizeError(categoriesErr)) ||
    '';

  return (
    <div>
      <AdminPageHeader
        title="Products Studio"
        description="Browse the catalog, open an item for full details, and edit stock, sizes, and colors."
        actions={
          tab === 'products' ? (
            <button
              type="button"
              onClick={() => {
                setEditing(
                  emptyProduct(
                    categories[0]?.id || '',
                    categories[0]?.slug || '',
                    categories[0]?.name || ''
                  )
                );
                setColorDraft('#B85D43');
                setImageFile(null);
                setFormError('');
              }}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-[#2C302E] text-white text-[10px] uppercase tracking-widest font-bold hover:bg-[#B85D43] transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              New Product
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setCatEdit({ name: '', isNew: true })}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-[#2C302E] text-white text-[10px] uppercase tracking-widest font-bold hover:bg-[#B85D43] transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              New Category
            </button>
          )
        }
      />

      <div className="inline-flex items-center gap-1.5 p-1.5 rounded-full bg-[#EFEBE4]/85 border border-[#EFEBE4] mb-6">
        {(
          [
            ['products', 'Products'],
            ['categories', 'Categories'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`px-4 py-2 rounded-full text-[10px] uppercase tracking-widest font-bold transition-colors ${
              tab === id ? 'bg-[#B85D43] text-white shadow-sm' : 'text-[#2C302E]/70 hover:bg-[#FDFBF7]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {(actionError || listError) && (
        <div className="mb-4 rounded-2xl bg-[#B85D43]/10 border border-[#B85D43]/20 px-4 py-3 text-xs font-medium text-[#B85D43] flex flex-wrap items-center justify-between gap-3">
          <span>{actionError || listError}</span>
          {listError && (
            <button
              type="button"
              onClick={() => void refetchProducts()}
              className="px-3 py-1.5 rounded-full border border-[#B85D43]/30 text-[10px] uppercase tracking-widest font-bold hover:bg-[#B85D43]/10"
            >
              Retry
            </button>
          )}
        </div>
      )}

      {tab === 'products' && (
        <>
          <div className="relative mb-6">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-[#2C302E]/40" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name, slug, or category"
              className="w-full pl-11 pr-4 py-3 rounded-full bg-[#FDFBF7] border border-[#EFEBE4] text-sm font-medium focus:outline-none focus:border-[#D4A373]"
            />
          </div>

          <div className="rounded-[28px] border border-[#EFEBE4] bg-[#FDFBF7] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-[#EFEBE4] text-[10px] uppercase tracking-widest font-bold text-[#2C302E]/50">
                    <th className="px-6 py-4">Product</th>
                    <th className="px-6 py-4 hidden sm:table-cell">Category</th>
                    <th className="px-6 py-4">Stock</th>
                    <th className="px-6 py-4 hidden md:table-cell">Price</th>
                    <th className="px-6 py-4 hidden lg:table-cell">Status</th>
                    <th className="px-6 py-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {(productsLoading || categoriesLoading) && (
                    <tr>
                      <td colSpan={6} className="px-6 py-8 text-sm text-[#2C302E]/50">
                        Loading products…
                      </td>
                    </tr>
                  )}
                  {!productsLoading && !listError && filteredProducts.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-6 py-8 text-sm text-[#2C302E]/50">
                        No products found.
                      </td>
                    </tr>
                  )}
                  {filteredProducts.map((p) => (
                    <tr
                      key={p.id}
                      onClick={() => openProduct(p)}
                      className="border-b border-[#EFEBE4]/70 last:border-0 hover:bg-[#EFEBE4]/40 cursor-pointer transition-colors"
                    >
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="relative w-12 h-14 rounded-t-[18px] rounded-b-[10px] overflow-hidden border border-[#EFEBE4] shrink-0 bg-[#EFEBE4]">
                            <Image src={p.image} alt={p.name} fill className="object-cover" />
                          </div>
                          <div className="min-w-0">
                            <p className="font-serif text-base font-bold text-[#2C302E] truncate">
                              {p.name}
                            </p>
                            <p className="text-[10px] font-mono text-[#2C302E]/45 truncate">
                              {p.slug || `id:${p.id}`}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 hidden sm:table-cell text-xs font-medium text-[#2C302E]/70">
                        {p.categoryName}
                      </td>
                      <td className="px-6 py-4">
                        <p className="font-mono text-sm font-bold text-[#2C302E]">{p.stock}</p>
                        {isClothingCategory(p.categorySlug) && (
                          <p className="text-[9px] font-mono uppercase tracking-wider text-[#2C302E]/45 mt-0.5">
                            {CLOTHING_SIZES.map(
                              (size) =>
                                `${size === 'Medium' ? 'M' : size === 'Large' ? 'L' : size}:${p.sizeStocks[size]}`
                            ).join(' · ')}
                          </p>
                        )}
                      </td>
                      <td className="px-6 py-4 hidden md:table-cell font-mono text-sm font-bold">
                        {formatEtb(p.price)}
                      </td>
                      <td className="px-6 py-4 hidden lg:table-cell">
                        <span
                          className={`inline-flex px-2.5 py-1 rounded-full text-[9px] uppercase tracking-widest font-bold ${
                            p.active
                              ? 'bg-[#52796F]/15 text-[#52796F]'
                              : 'bg-[#B85D43]/10 text-[#B85D43]'
                          }`}
                        >
                          {p.active ? p.status.replace('_', ' ') : 'Inactive'}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <div
                          className="inline-flex items-center gap-2"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => openProduct(p)}
                            className="inline-flex items-center gap-1 px-3 py-2 rounded-full text-[10px] uppercase tracking-widest font-bold border border-[#2C302E]/10 hover:bg-[#EFEBE4]"
                          >
                            <Pencil className="w-3 h-3" /> Edit
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmDelete({
                                type: 'product',
                                id: p.id,
                                slug: p.slug,
                                name: p.name,
                              })
                            }
                            className="inline-flex items-center gap-1 px-3 py-2 rounded-full text-[10px] uppercase tracking-widest font-bold text-[#B85D43] border border-[#B85D43]/20 hover:bg-[#B85D43]/10"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {tab === 'categories' && (
        <div className="rounded-[28px] border border-[#EFEBE4] bg-[#FDFBF7] overflow-hidden shadow-sm">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-[#EFEBE4] text-[10px] uppercase tracking-widest font-bold text-[#2C302E]/50">
                <th className="px-6 py-4">Name</th>
                <th className="px-6 py-4">Slug</th>
                <th className="px-6 py-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {categoriesLoading && (
                <tr>
                  <td colSpan={3} className="px-6 py-8 text-sm text-[#2C302E]/50">
                    Loading categories…
                  </td>
                </tr>
              )}
              {!categoriesLoading && categories.length === 0 && (
                <tr>
                  <td colSpan={3} className="px-6 py-8 text-sm text-[#2C302E]/50">
                    No categories found.
                  </td>
                </tr>
              )}
              {categories.map((c) => (
                <tr key={c.id} className="border-b border-[#EFEBE4]/70 last:border-0">
                  <td className="px-6 py-4 font-serif text-lg font-bold">{c.name}</td>
                  <td className="px-6 py-4 font-mono text-xs">{c.slug}</td>
                  <td className="px-6 py-4 text-right space-x-2">
                    <button
                      type="button"
                      onClick={() =>
                        setCatEdit({ id: c.id, slug: c.slug, name: c.name, isNew: false })
                      }
                      className="px-3 py-2 rounded-full text-[10px] uppercase tracking-widest font-bold border border-[#2C302E]/10 hover:bg-[#EFEBE4]"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmDelete({
                          type: 'category',
                          id: c.id,
                          slug: c.slug,
                          name: c.name,
                        })
                      }
                      className="px-3 py-2 rounded-full text-[10px] uppercase tracking-widest font-bold text-[#B85D43] border border-[#B85D43]/20"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <SlideOverForm
        open={!!editing}
        title={editing && !editing.isNew ? 'Edit Product' : 'New Product'}
        onClose={() => setEditing(null)}
        widthClass="max-w-xl"
      >
        {editing && (
          <form className="space-y-5" onSubmit={saveProduct}>
            {formError && (
              <div className="rounded-2xl bg-[#B85D43]/10 border border-[#B85D43]/20 px-4 py-3 text-xs font-bold text-[#B85D43]">
                {formError}
              </div>
            )}

            {!editing.isNew && (
              <div className="rounded-2xl bg-[#EFEBE4]/70 border border-[#EFEBE4] px-4 py-3 space-y-1">
                <p className="text-[10px] uppercase tracking-widest font-bold text-[#2C302E]/45">
                  Product details
                </p>
                <p className="font-mono text-xs text-[#2C302E]/70">
                  ID {editing.id}
                  {editing.slug ? ` · ${editing.slug}` : ''}
                </p>
                <div className="relative mt-2 w-full aspect-[4/3] rounded-2xl overflow-hidden bg-[#EFEBE4]">
                  <Image src={editing.image} alt={editing.name} fill className="object-cover" />
                </div>
              </div>
            )}

            <div className="space-y-2">
              <label className={adminLabelClass}>Name</label>
              <input
                className={adminInputClass}
                value={editing.name}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                required
              />
            </div>
            <div className="space-y-2">
              <label className={adminLabelClass}>Description</label>
              <textarea
                className={adminInputClass}
                rows={4}
                value={editing.description}
                onChange={(e) => setEditing({ ...editing, description: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className={adminLabelClass}>Price (ETB)</label>
                <input
                  type="number"
                  step="0.01"
                  className={adminInputClass}
                  value={editing.price}
                  onChange={(e) => setEditing({ ...editing, price: Number(e.target.value) })}
                />
              </div>
              <div className="space-y-2">
                <label className={adminLabelClass}>Production days</label>
                <input
                  type="number"
                  className={adminInputClass}
                  value={editing.estimatedDays}
                  onChange={(e) =>
                    setEditing({ ...editing, estimatedDays: Number(e.target.value) })
                  }
                />
              </div>
            </div>
            <div className="space-y-2">
              <label className={adminLabelClass}>Category</label>
              <select
                className={adminInputClass}
                value={editing.categoryId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  const nextSlug = categoryMap[nextId]?.slug || '';
                  const nextName = categoryMap[nextId]?.name || '';
                  const nextClothing = isClothingCategory(nextSlug);
                  const nextStocks = nextClothing ? editing.sizeStocks : emptySizeStocks();
                  const nextStock = nextClothing ? sumSizeStocks(nextStocks) : editing.stock;
                  setEditing({
                    ...editing,
                    categoryId: nextId,
                    categorySlug: nextSlug,
                    categoryName: nextName,
                    sizeStocks: nextStocks,
                    stock: nextStock,
                  });
                }}
                required
              >
                <option value="">Select category…</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <label className="flex items-center gap-3 text-xs font-bold uppercase tracking-widest text-[#2C302E]/70">
              <input
                type="checkbox"
                checked={editing.active}
                onChange={(e) => setEditing({ ...editing, active: e.target.checked })}
                className="rounded border-[#2C302E]/20"
              />
              Active on shop
            </label>

            {editingIsClothing ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <label className={adminLabelClass}>Stock by size</label>
                  <span className="text-[10px] font-mono uppercase tracking-wider text-[#2C302E]/50">
                    Total {sumSizeStocks(editing.sizeStocks)}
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
                        value={editing.sizeStocks[size]}
                        onChange={(e) => {
                          const nextStocks = {
                            ...editing.sizeStocks,
                            [size]: Math.max(0, Number(e.target.value) || 0),
                          };
                          const total = sumSizeStocks(nextStocks);
                          setEditing({
                            ...editing,
                            sizeStocks: nextStocks,
                            stock: total,
                          });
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
                  value={editing.stock}
                  onChange={(e) => {
                    const nextStock = Math.max(0, Number(e.target.value) || 0);
                    setEditing({
                      ...editing,
                      stock: nextStock,
                    });
                  }}
                />
              </div>
            )}

            <div className="space-y-3">
              <label className={adminLabelClass}>Available colors</label>
              <div className="flex flex-wrap items-center gap-2">
                {(editing.colors || []).map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() =>
                      setEditing({
                        ...editing,
                        colors: editing.colors.filter((c) => c !== hex),
                      })
                    }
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
                  onClick={() => {
                    const next = colorDraft.trim();
                    if (!/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(next)) {
                      setFormError('Use a hex color like #B85D43.');
                      return;
                    }
                    if (editing.colors.some((c) => c.toLowerCase() === next.toLowerCase())) {
                      return;
                    }
                    setFormError('');
                    setEditing({
                      ...editing,
                      colors: [...editing.colors, next.toUpperCase()],
                    });
                  }}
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

            <button
              type="submit"
              disabled={saveProductMutation.isPending}
              className="w-full py-3.5 rounded-full bg-[#B85D43] text-white text-[10px] uppercase tracking-widest font-bold hover:bg-[#9c4d37] transition-colors disabled:opacity-50"
            >
              {saveProductMutation.isPending ? 'Saving...' : 'Save Product'}
            </button>
          </form>
        )}
      </SlideOverForm>

      <SlideOverForm
        open={!!catEdit}
        title={catEdit?.isNew ? 'New Category' : 'Edit Category'}
        onClose={() => setCatEdit(null)}
      >
        {catEdit && (
          <form
            className="space-y-5"
            onSubmit={async (e) => {
              e.preventDefault();
              setFormError('');
              try {
                await saveCategoryMutation.mutateAsync(catEdit);
              } catch (err) {
                setFormError(normalizeError(err));
              }
            }}
          >
            {formError && (
              <div className="rounded-2xl bg-[#B85D43]/10 border border-[#B85D43]/20 px-4 py-3 text-xs font-bold text-[#B85D43]">
                {formError}
              </div>
            )}
            <div className="space-y-2">
              <label className={adminLabelClass}>Category Name</label>
              <input
                className={adminInputClass}
                value={catEdit.name}
                onChange={(e) => setCatEdit({ ...catEdit, name: e.target.value })}
                required
              />
            </div>
            <button
              type="submit"
              disabled={saveCategoryMutation.isPending}
              className="w-full py-3.5 rounded-full bg-[#B85D43] text-white text-[10px] uppercase tracking-widest font-bold disabled:opacity-50"
            >
              {saveCategoryMutation.isPending ? 'Saving...' : 'Save Category'}
            </button>
          </form>
        )}
      </SlideOverForm>

      <ConfirmDialog
        open={!!confirmDelete}
        title="Delete"
        message={confirmDelete ? `Delete "${confirmDelete.name}"?` : ''}
        confirmLabel="Delete"
        onCancel={() => setConfirmDelete(null)}
        onConfirm={() => {
          if (!confirmDelete?.slug) {
            setActionError('Missing slug for delete.');
            setConfirmDelete(null);
            return;
          }
          setActionError('');
          if (confirmDelete.type === 'product') {
            deleteProductMutation.mutate(confirmDelete.slug);
          } else {
            deleteCategoryMutation.mutate(confirmDelete.slug);
          }
          setConfirmDelete(null);
        }}
      />
    </div>
  );
}
