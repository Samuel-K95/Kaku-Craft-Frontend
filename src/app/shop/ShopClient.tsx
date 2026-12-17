'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Product } from '@/types';
import { ApiCategory, PageSize } from '@/types/products';
import { ShopFilters, ShopView } from '@/components/views/ShopView';
import {
  ProductListParams,
  ProductPage,
  useCategoriesQuery,
  useProductsPageQuery,
} from '@/lib/products';
import { useCart } from '@/context/CartContext';

interface ShopClientProps {
  initialPage: ProductPage;
  initialParams: ProductListParams;
  initialCategories: ApiCategory[];
}

const DEFAULT_PAGE_SIZE: PageSize = 10;

const sameParams = (a: ProductListParams, b: ProductListParams) =>
  JSON.stringify(a) === JSON.stringify(b);

export default function ShopClient({
  initialPage,
  initialParams,
  initialCategories,
}: ShopClientProps) {
  const router = useRouter();
  const { addToCart } = useCart();
  const [params, setParams] = useState<ProductListParams>(initialParams);

  // SSR data only describes the initial query; other keys must fetch.
  const { data, isPlaceholderData } = useProductsPageQuery(
    params,
    sameParams(params, initialParams) ? initialPage : undefined
  );
  const pageData = data ?? initialPage;

  // The API clamps out-of-range pages (e.g. after filters shrink the result set).
  if (data && !isPlaceholderData && data.page !== params.page) {
    setParams((prev) => ({ ...prev, page: data.page }));
  }

  const { data: categoriesData } = useCategoriesQuery(initialCategories);

  const categories = useMemo(() => {
    if (categoriesData && categoriesData.length > 0) {
      const list = [{ id: 'all', label: 'All Items' }];
      categoriesData.forEach((c) => {
        list.push({ id: c.slug, label: c.name });
      });
      return list;
    }
    return undefined;
  }, [categoriesData]);

  // Mirror category / search / page into the URL so refresh and shared links keep the view.
  useEffect(() => {
    const qs = new URLSearchParams();
    if (params.category && params.category !== 'all') qs.set('category', params.category);
    if (params.search?.trim()) qs.set('search', params.search.trim());
    if (params.page > 1) qs.set('page', String(params.page));
    if (params.pageSize !== DEFAULT_PAGE_SIZE) qs.set('page_size', String(params.pageSize));
    const query = qs.toString();
    window.history.replaceState(window.history.state, '', query ? `/shop?${query}` : '/shop');
  }, [params.category, params.search, params.page, params.pageSize]);

  const handleFiltersChange = useCallback((patch: Partial<ShopFilters>) => {
    setParams((prev) => {
      const scopeChanged =
        ('category' in patch && patch.category !== prev.category) ||
        ('search' in patch && (patch.search ?? '').trim() !== (prev.search ?? '').trim());
      return {
        ...prev,
        ...patch,
        // New category/search means new price bounds, so drop the old price window.
        ...(scopeChanged ? { minPrice: null, maxPrice: null } : {}),
        page: 1,
      };
    });
  }, []);

  const handlePageChange = useCallback((page: number) => {
    setParams((prev) => ({ ...prev, page: Math.max(1, page) }));
  }, []);

  const handlePageSizeChange = useCallback((pageSize: PageSize) => {
    setParams((prev) => ({ ...prev, pageSize, page: 1 }));
  }, []);

  const handleAddToCart = (product: Product, size?: string) => {
    void addToCart(product, 1, size);
  };

  const filters: ShopFilters = {
    category: params.category || 'all',
    search: params.search || '',
    availability: params.availability || 'all',
    size: params.size ?? null,
    color: params.color ?? null,
    minPrice: params.minPrice ?? null,
    maxPrice: params.maxPrice ?? null,
  };

  return (
    <ShopView
      products={pageData.products}
      count={pageData.count}
      page={pageData.page}
      pageSize={params.pageSize}
      totalPages={pageData.totalPages}
      facets={pageData.facets}
      filters={filters}
      isUpdating={isPlaceholderData}
      categories={categories}
      onFiltersChange={handleFiltersChange}
      onPageChange={handlePageChange}
      onPageSizeChange={handlePageSizeChange}
      onAddToCart={handleAddToCart}
      onSelectProduct={(p) => router.push(`/shop/${p.id}`)}
    />
  );
}
