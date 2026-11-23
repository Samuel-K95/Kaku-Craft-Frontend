'use client';

import React, { useMemo, useState } from 'react';
import Image from 'next/image';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Pencil, Trash2, PackageMinus, PackagePlus, UploadCloud } from 'lucide-react';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { ConfirmDialog } from '@/components/admin/ConfirmDialog';
import { SlideOverForm, adminInputClass, adminLabelClass } from '@/components/admin/SlideOverForm';
import { api, normalizeError } from '@/lib/api';
import { ApiCategory, ApiProduct } from '@/types/products';
import { formatEtb } from '@/lib/money';

type InnerTab = 'products' | 'categories';

type ProductDraft = {
  id: string;
  slug?: string;
  name: string;
  description: string;
  price: number;
  image: string;
  categoryId: string;
  categorySlug?: string;
  stock: number;
  estimatedDays: number;
  active: boolean;
  isNew: boolean;
};

const emptyProduct = (categoryId = ''): ProductDraft => ({
  id: '',
  name: '',
  description: '',
  price: 0,
  image: 'https://images.unsplash.com/photo-1434389677669-e08b4cac3105?q=80&w=900&auto=format&fit=crop',
  categoryId,
  stock: 0,
  estimatedDays: 14,
  active: true,
  isNew: true,
});

function buildWritePayload(p: ProductDraft, categories: ApiCategory[]) {
  const catId = parseInt(p.categoryId, 10);
  const category = !Number.isNaN(catId) ? catId : categories[0]?.id;
  if (!category) {
    throw new Error('Please create a category before saving products.');
  }
  const perSize = Math.max(0, Math.floor(p.stock / 4));
  const remainder = Math.max(0, p.stock - perSize * 4);
  const sizes = ['Medium', 'Large', 'XL', 'XXL'] as const;
  const size_variants = sizes.map((size, index) => ({
    size,
    stock_quantity: perSize + (index === 0 ? remainder : 0),
  }));
  return {
    name: p.name,
    category,
    description: p.description || `${p.name} — handcrafted by ከኩ craft.`,
    price: p.price,
    size: sizes.join(', '),
    stock_quantity: p.stock,
    production_days: p.estimatedDays || 14,
    status: p.stock > 0 ? 'active' : 'out_of_stock',
    is_active: p.active,
    size_variants,
  };
}

export default function AdminProductsPage() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<InnerTab>('products');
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
  const [formError, setFormError] = useState('');
  const [actionError, setActionError] = useState('');

  const { data: serverProducts = [], isLoading: productsLoading } = useQuery<ApiProduct[]>({
    queryKey: ['admin-products'],
    queryFn: () => api.get<ApiProduct[]>('/products/items/'),
    staleTime: 30 * 1000,
  });

  const { data: serverCategories = [], isLoading: categoriesLoading } = useQuery<ApiCategory[]>({
    queryKey: ['admin-categories'],
    queryFn: () => api.get<ApiCategory[]>('/products/categories/'),
    staleTime: 30 * 1000,
  });

  const products = useMemo(
    () =>
      serverProducts.map((p) => ({
        id: String(p.id),
        slug: p.slug,
        name: p.name,
        description: p.description,
        price: typeof p.price === 'string' ? parseFloat(p.price) : p.price,
        image:
          p.images?.[0]?.image ||
          'https://images.unsplash.com/photo-1434389677669-e08b4cac3105?q=80&w=900&auto=format&fit=crop',
        categoryId: String(p.category),
        stock: typeof p.stock_quantity === 'number' ? p.stock_quantity : 0,
        estimatedDays: typeof p.production_days === 'number' ? p.production_days : 14,
        active: p.is_active && p.status !== 'archived',
      })),
    [serverProducts]
  );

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

  const invalidateCatalog = () => {
    void queryClient.invalidateQueries({ queryKey: ['admin-products'] });
    void queryClient.invalidateQueries({ queryKey: ['admin-categories'] });
    void queryClient.invalidateQueries({ queryKey: ['products'] });
    void queryClient.invalidateQueries({ queryKey: ['categories'] });
  };

  const saveProductMutation = useMutation({
    mutationFn: async (p: ProductDraft) => {
      const payload = buildWritePayload(p, serverCategories);
      const saved = p.isNew || !p.slug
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

  const stockMutation = useMutation({
    mutationFn: async (vars: { slug: string; stock: number; active: boolean }) => {
      const status = vars.stock > 0 ? 'active' : 'out_of_stock';
      return api.patch<ApiProduct>(`/products/items/${vars.slug}/`, {
        stock_quantity: vars.stock,
        status,
        is_active: vars.active,
      });
    },
    onSuccess: () => invalidateCatalog(),
    onError: (err) => setActionError(normalizeError(err)),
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

  const adjustStock = (p: (typeof products)[number], delta: number) => {
    if (!p.slug) return;
    setActionError('');
    const nextStock = Math.max(0, p.stock + delta);
    stockMutation.mutate({
      slug: p.slug,
      stock: nextStock,
      active: nextStock > 0 ? true : p.active,
    });
  };

  return (
    <div>
      <AdminPageHeader
        title="Products Studio"
        description="Create stock, edit items, and manage categories."
        actions={
          tab === 'products' ? (
            <button
              type="button"
              onClick={() => {
                setEditing(emptyProduct(categories[0]?.id || ''));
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

      {actionError && (
        <div className="mb-4 rounded-2xl bg-[#B85D43]/10 border border-[#B85D43]/20 px-4 py-3 text-xs font-medium text-[#B85D43]">
          {actionError}
        </div>
      )}

      {tab === 'products' && (
        <div className="space-y-4">
          {(productsLoading || categoriesLoading) && (
            <p className="text-sm text-[#2C302E]/60 animate-pulse">Loading catalog…</p>
          )}
          {products.map((p) => (
            <div
              key={p.id}
              className={`rounded-[28px] border border-[#EFEBE4] bg-[#FDFBF7] p-5 sm:p-6 hover:border-[#D4A373]/50 transition-all shadow-sm ${
                !p.active ? 'opacity-60' : ''
              }`}
            >
              <div className="flex flex-col md:flex-row gap-5">
                <div className="relative w-full md:w-24 h-28 rounded-t-[32px] rounded-b-[14px] overflow-hidden shrink-0 bg-[#EFEBE4]">
                  <Image src={p.image} alt={p.name} fill className="object-cover" />
                </div>
                <div className="flex-1 min-w-0 space-y-2">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="font-serif text-xl font-bold text-[#2C302E]">{p.name}</h3>
                      <p className="text-xs font-medium text-[#2C302E]/50 mt-1">
                        {categoryMap[p.categoryId]?.name || 'Uncategorized'} · {formatEtb(p.price)} ·{' '}
                        {p.estimatedDays} days ETA
                      </p>
                    </div>
                    <p className="font-mono text-sm font-bold text-[#2C302E]">
                      Stock: {p.stock}
                      {!p.active && (
                        <span className="ml-2 text-[10px] uppercase tracking-widest text-[#B85D43]">
                          Inactive
                        </span>
                      )}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditing({
                          ...p,
                          description: p.description || '',
                          isNew: false,
                        });
                        setImageFile(null);
                        setFormError('');
                      }}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-full text-[10px] uppercase tracking-widest font-bold border border-[#2C302E]/10 hover:bg-[#EFEBE4]"
                    >
                      <Pencil className="w-3 h-3" /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => adjustStock(p, 1)}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-full text-[10px] uppercase tracking-widest font-bold border border-[#2C302E]/10 hover:bg-[#EFEBE4]"
                    >
                      <PackagePlus className="w-3 h-3" /> Add Stock
                    </button>
                    <button
                      type="button"
                      onClick={() => adjustStock(p, -1)}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-full text-[10px] uppercase tracking-widest font-bold border border-[#2C302E]/10 hover:bg-[#EFEBE4]"
                    >
                      <PackageMinus className="w-3 h-3" /> Remove Stock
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
                      <Trash2 className="w-3 h-3" /> Delete
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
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
              {categories.map((c) => (
                <tr key={c.id} className="border-b border-[#EFEBE4]/70 last:border-0">
                  <td className="px-6 py-4 font-serif text-lg font-bold">{c.name}</td>
                  <td className="px-6 py-4 font-mono text-xs">{c.slug}</td>
                  <td className="px-6 py-4 text-right space-x-2">
                    <button
                      type="button"
                      onClick={() => setCatEdit({ id: c.id, slug: c.slug, name: c.name, isNew: false })}
                      className="px-3 py-2 rounded-full text-[10px] uppercase tracking-widest font-bold border border-[#2C302E]/10 hover:bg-[#EFEBE4]"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmDelete({ type: 'category', id: c.id, slug: c.slug, name: c.name })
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
                rows={3}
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
                <label className={adminLabelClass}>Stock</label>
                <input
                  type="number"
                  className={adminInputClass}
                  value={editing.stock}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      stock: Number(e.target.value),
                      active: Number(e.target.value) > 0,
                    })
                  }
                />
              </div>
            </div>
            <div className="space-y-2">
              <label className={adminLabelClass}>Production days</label>
              <input
                type="number"
                className={adminInputClass}
                value={editing.estimatedDays}
                onChange={(e) => setEditing({ ...editing, estimatedDays: Number(e.target.value) })}
              />
            </div>
            <div className="space-y-2">
              <label className={adminLabelClass}>Category</label>
              <select
                className={adminInputClass}
                value={editing.categoryId}
                onChange={(e) => setEditing({ ...editing, categoryId: e.target.value })}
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

      <SlideOverForm open={!!catEdit} title={catEdit?.isNew ? 'New Category' : 'Edit Category'} onClose={() => setCatEdit(null)}>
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
