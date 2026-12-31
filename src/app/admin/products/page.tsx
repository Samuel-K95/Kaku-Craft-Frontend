'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { keepPreviousData, useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Pencil, Trash2, Search } from 'lucide-react';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { ConfirmDialog } from '@/components/admin/ConfirmDialog';
import { ProductDeleteDialog, ProductDeleteIntent } from '@/components/admin/ProductDeleteDialog';
import { toCategoryOptions, useAdminCategoriesQuery } from '@/components/admin/ProductForm';
import { formatPercent } from '@/components/shop/PriceTag';
import { Checkbox } from '@/components/ui/checkbox';
import { LoadingState } from '@/components/ui/LoadingSpinner';
import { Pagination } from '@/components/ui/Pagination';
import { api, normalizeError } from '@/lib/api';
import { toast } from '@/lib/toast';
import { isClothingCategory } from '@/lib/clothing';
import { CLOTHING_SIZES, mapApiProduct } from '@/lib/adminProducts';
import { ApiProductPage, PageSize } from '@/types/products';
import { formatEtb } from '@/lib/money';

type InnerTab = 'products' | 'categories';
type ActiveFilter = 'all' | 'active' | 'inactive';

const SEARCH_DEBOUNCE_MS = 300;

const ACTIVE_FILTERS: { id: ActiveFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'active', label: 'Active' },
  { id: 'inactive', label: 'Inactive' },
];

export default function AdminProductsPage() {
  return (
    <Suspense fallback={<LoadingState label="Loading products" />}>
      <AdminProductsStudio />
    </Suspense>
  );
}

function AdminProductsStudio() {
  const queryClient = useQueryClient();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const tab: InnerTab = searchParams.get('tab') === 'categories' ? 'categories' : 'products';
  const setTab = (next: InnerTab) =>
    router.replace(next === 'categories' ? `${pathname}?tab=categories` : pathname, { scroll: false });
  const [searchDraft, setSearchDraft] = useState('');
  const [search, setSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState<ActiveFilter>('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSize>(10);
  const [confirmDelete, setConfirmDelete] = useState<{
    type: 'product' | 'category';
    id: string;
    slug?: string;
    name: string;
  } | null>(null);
  const [deleteIntent, setDeleteIntent] = useState<ProductDeleteIntent | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectedNames, setSelectedNames] = useState<Record<string, string>>({});
  const [actionError, setActionError] = useState('');

  // Debounce typing into the server search; a new search starts from page 1.
  useEffect(() => {
    if (searchDraft.trim() === search) return;
    const timer = setTimeout(() => {
      setSearch(searchDraft.trim());
      setPage(1);
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [searchDraft, search]);

  const {
    data: productPage,
    isLoading: productsLoading,
    isPlaceholderData,
    isError: productsError,
    error: productsErr,
    refetch: refetchProducts,
  } = useQuery({
    queryKey: ['admin-products', { page, pageSize, search, activeFilter }],
    queryFn: async () => {
      const qs = new URLSearchParams({ page: String(page), page_size: String(pageSize) });
      if (search) qs.set('search', search);
      if (activeFilter === 'active') qs.set('is_active', 'true');
      if (activeFilter === 'inactive') qs.set('is_active', 'false');
      const data = await api.get<ApiProductPage>(`/products/items/?${qs.toString()}`);
      if (!data || !Array.isArray(data.results)) {
        throw new Error('Unexpected products response from API.');
      }
      return data;
    },
    placeholderData: keepPreviousData,
    staleTime: 30 * 1000,
    retry: 2,
  });

  // The API clamps out-of-range pages (e.g. after deleting the last item on a page).
  if (productPage && !isPlaceholderData && productPage.page !== page) {
    setPage(productPage.page);
  }

  const {
    data: serverCategories = [],
    isLoading: categoriesLoading,
    isError: categoriesError,
    error: categoriesErr,
  } = useAdminCategoriesQuery();

  const products = useMemo(
    () => (productPage?.results ?? []).map(mapApiProduct),
    [productPage]
  );
  const categories = useMemo(() => toCategoryOptions(serverCategories), [serverCategories]);
  const pageIds = useMemo(() => products.map((p) => p.id), [products]);
  const allPageSelected = pageIds.length > 0 && pageIds.every((id) => selectedIds.includes(id));
  const somePageSelected = pageIds.some((id) => selectedIds.includes(id));
  const selectedCount = selectedIds.length;

  const invalidateCatalog = () => {
    void queryClient.invalidateQueries({ queryKey: ['admin-products'] });
    void queryClient.invalidateQueries({ queryKey: ['admin-categories'] });
    void queryClient.invalidateQueries({ queryKey: ['products'] });
    void queryClient.invalidateQueries({ queryKey: ['categories'] });
  };

  const handleProductsDeleted = (result: { deleted: number; ids: number[] }) => {
    const deletedIds = new Set(result.ids.map(String));
    setSelectedIds((prev) => prev.filter((id) => !deletedIds.has(id)));
    setSelectedNames((prev) => {
      const next = { ...prev };
      deletedIds.forEach((id) => {
        delete next[id];
      });
      return next;
    });
    setDeleteIntent(null);
    setActionError('');
    invalidateCatalog();
    toast.success(
      result.deleted === 1
        ? 'Product removed from the catalog.'
        : `${result.deleted} products removed from the catalog.`,
      'Deleted'
    );
  };

  const deleteCategoryMutation = useMutation({
    mutationFn: (slug: string) => api.delete(`/products/categories/${slug}/`),
    onSuccess: () => {
      invalidateCatalog();
      toast.success('Category deleted.', 'Deleted');
    },
    onError: (err) => {
      const msg = normalizeError(err);
      setActionError(msg);
      toast.error(msg, 'Couldn’t delete category');
    },
  });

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
            <>
              <button
                type="button"
                onClick={() => setDeleteIntent({ kind: 'all' })}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-full border border-[#B85D43]/25 text-[#B85D43] text-[10px] uppercase tracking-widest font-bold hover:bg-[#B85D43]/10 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete All
              </button>
              <Link
                href="/admin/products/new"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-[#2C302E] text-white text-[10px] uppercase tracking-widest font-bold hover:bg-[#B85D43] transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                New Product
              </Link>
            </>
          ) : (
            <Link
              href="/admin/products/categories/new"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-[#2C302E] text-white text-[10px] uppercase tracking-widest font-bold hover:bg-[#B85D43] transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              New Category
            </Link>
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
          <div className="mb-4 inline-flex items-center gap-1.5 p-1.5 rounded-full bg-[#EFEBE4]/85 border border-[#EFEBE4]">
            {ACTIVE_FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => {
                  setActiveFilter(f.id);
                  setPage(1);
                }}
                className={`px-4 py-2 rounded-full text-[10px] uppercase tracking-widest font-bold whitespace-nowrap transition-colors ${
                  activeFilter === f.id
                    ? 'bg-[#B85D43] text-white shadow-sm'
                    : 'text-[#2C302E]/70 hover:bg-[#FDFBF7]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="relative mb-6">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-[#2C302E]/40" />
            <input
              value={searchDraft}
              onChange={(e) => setSearchDraft(e.target.value)}
              placeholder="Search by name, slug, or category"
              className="w-full pl-11 pr-4 py-3 rounded-full bg-[#FDFBF7] border border-[#EFEBE4] text-sm font-medium focus:outline-none focus:border-[#D4A373]"
            />
          </div>

          {selectedCount > 0 && (
            <div className="mb-4 rounded-2xl border border-[#EFEBE4] bg-[#EFEBE4]/50 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs font-medium text-[#2C302E]/70">
                {selectedCount === 1 ? '1 product selected' : `${selectedCount} products selected`}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedIds([]);
                    setSelectedNames({});
                  }}
                  className="px-3 py-2 rounded-full text-[10px] uppercase tracking-widest font-bold border border-[#2C302E]/10 hover:bg-[#FDFBF7]"
                >
                  Clear
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setDeleteIntent({
                      kind: 'selected',
                      ids: selectedIds.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0),
                      names: selectedIds.map((id) => selectedNames[id]).filter(Boolean),
                    })
                  }
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-full text-[10px] uppercase tracking-widest font-bold text-[#B85D43] border border-[#B85D43]/20 hover:bg-[#B85D43]/10 disabled:opacity-40"
                >
                  <Trash2 className="w-3 h-3" />
                  Delete Selected
                </button>
              </div>
            </div>
          )}

          <div className="rounded-[28px] border border-[#EFEBE4] bg-[#FDFBF7] overflow-hidden">
            <div className="overflow-x-auto">
              <table
                className={`w-full text-left transition-opacity ${isPlaceholderData ? 'opacity-50' : ''}`}
                aria-busy={isPlaceholderData}
              >
                <thead>
                  <tr className="border-b border-[#EFEBE4] text-[10px] uppercase tracking-widest font-bold text-[#2C302E]/50">
                    <th className="px-4 py-4 w-12">
                      <Checkbox
                        checked={allPageSelected ? true : somePageSelected ? 'indeterminate' : false}
                        onCheckedChange={(checked) => {
                          if (checked === true) {
                            setSelectedIds((prev) => Array.from(new Set([...prev, ...pageIds])));
                            setSelectedNames((prev) => {
                              const next = { ...prev };
                              products.forEach((product) => {
                                next[product.id] = product.name;
                              });
                              return next;
                            });
                          } else {
                            setSelectedIds((prev) => prev.filter((id) => !pageIds.includes(id)));
                            setSelectedNames((prev) => {
                              const next = { ...prev };
                              pageIds.forEach((id) => {
                                delete next[id];
                              });
                              return next;
                            });
                          }
                        }}
                        aria-label="Select all products on this page"
                        disabled={products.length === 0}
                      />
                    </th>
                    <th className="px-6 py-4">Product</th>
                    <th className="px-6 py-4 hidden sm:table-cell">Category</th>
                    <th className="px-6 py-4">Stock</th>
                    <th className="px-6 py-4 hidden md:table-cell">Price</th>
                    <th className="px-6 py-4 hidden lg:table-cell">Status</th>
                    <th className="px-6 py-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {productsLoading && (
                    <tr>
                      <td colSpan={7}>
                        <LoadingState label="Loading products" className="py-8" />
                      </td>
                    </tr>
                  )}
                  {!productsLoading && !listError && products.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-6 py-8 text-sm text-[#2C302E]/50">
                        {search
                          ? `No products match “${search}”.`
                          : activeFilter === 'active'
                            ? 'No active products.'
                            : activeFilter === 'inactive'
                              ? 'No inactive products.'
                              : 'No products found.'}
                      </td>
                    </tr>
                  )}
                  {products.map((p) => (
                    <tr
                      key={p.id}
                      onClick={() => p.slug && router.push(`/admin/products/${p.slug}`)}
                      className="border-b border-[#EFEBE4]/70 last:border-0 hover:bg-[#EFEBE4]/40 cursor-pointer transition-colors"
                    >
                      <td
                        className="px-4 py-4"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Checkbox
                          checked={selectedIds.includes(p.id)}
                          onCheckedChange={(checked) => {
                            setSelectedIds((prev) =>
                              checked === true
                                ? prev.includes(p.id)
                                  ? prev
                                  : [...prev, p.id]
                                : prev.filter((id) => id !== p.id)
                            );
                            setSelectedNames((prev) => {
                              const next = { ...prev };
                              if (checked === true) next[p.id] = p.name;
                              else delete next[p.id];
                              return next;
                            });
                          }}
                          aria-label={`Select ${p.name}`}
                        />
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="relative w-12 h-14 rounded-t-[18px] rounded-b-[10px] overflow-hidden border border-[#EFEBE4] shrink-0 bg-[#EFEBE4]">
                            <Image src={p.image} alt={p.name} fill sizes="48px" className="object-cover" />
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
                        {p.sale ? (
                          <div className="space-y-0.5">
                            <p className="text-[#B85D43]">{formatEtb(p.sale.price)}</p>
                            <p className="text-[10px] font-normal text-[#2C302E]/45">
                              <span className="line-through">{formatEtb(p.price)}</span>{' '}
                              <span className="font-bold text-[#B85D43]">−{formatPercent(p.sale.percent)}</span>
                            </p>
                          </div>
                        ) : (
                          formatEtb(p.price)
                        )}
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
                          {p.slug && (
                            <Link
                              href={`/admin/products/${p.slug}`}
                              className="inline-flex items-center gap-1 px-3 py-2 rounded-full text-[10px] uppercase tracking-widest font-bold border border-[#2C302E]/10 hover:bg-[#EFEBE4]"
                            >
                              <Pencil className="w-3 h-3" /> Edit
                            </Link>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              if (!p.slug) {
                                setActionError('Missing slug for delete.');
                                return;
                              }
                              setDeleteIntent({
                                kind: 'single',
                                id: p.id,
                                slug: p.slug,
                                name: p.name,
                              });
                            }}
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

            {productPage && (
              <Pagination
                className="px-6 py-4 border-t border-[#EFEBE4]"
                page={productPage.page}
                totalPages={Math.max(1, productPage.total_pages)}
                count={productPage.count}
                pageSize={pageSize}
                onPageChange={(next) => setPage(Math.max(1, next))}
                onPageSizeChange={(size) => {
                  setPageSize(size);
                  setPage(1);
                }}
                busy={isPlaceholderData}
                itemLabel={productPage.count === 1 ? 'product' : 'products'}
              />
            )}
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
                  <td colSpan={3}>
                    <LoadingState label="Loading categories" className="py-8" />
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
                    <Link
                      href={`/admin/products/categories/${c.slug}`}
                      className="inline-flex px-3 py-2 rounded-full text-[10px] uppercase tracking-widest font-bold border border-[#2C302E]/10 hover:bg-[#EFEBE4]"
                    >
                      Edit
                    </Link>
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
          deleteCategoryMutation.mutate(confirmDelete.slug);
          setConfirmDelete(null);
        }}
      />

      <ProductDeleteDialog
        open={!!deleteIntent}
        intent={deleteIntent}
        onCancel={() => setDeleteIntent(null)}
        onDeleted={handleProductsDeleted}
      />
    </div>
  );
}
