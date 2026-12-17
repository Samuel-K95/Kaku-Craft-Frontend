import React from 'react';
import { getLiveCategories, getLiveProductsPage, ProductListParams } from '@/lib/products';
import { PAGE_SIZE_OPTIONS, PageSize } from '@/types/products';
import ShopClient from './ShopClient';

function parsePageSize(raw?: string): PageSize {
  const n = Number(raw);
  return (PAGE_SIZE_OPTIONS as readonly number[]).includes(n) ? (n as PageSize) : 10;
}

function parsePage(raw?: string): number {
  const n = Math.floor(Number(raw));
  return Number.isFinite(n) && n > 0 ? n : 1;
}

export default async function ShopPage({
  searchParams,
}: {
  searchParams?: Promise<{ search?: string; category?: string; page?: string; page_size?: string }>;
}) {
  const resolved = searchParams ? await searchParams : undefined;

  const initialParams: ProductListParams = {
    page: parsePage(resolved?.page),
    pageSize: parsePageSize(resolved?.page_size),
    category: resolved?.category || 'all',
    search: resolved?.search || '',
    availability: 'all',
    size: null,
    color: null,
    minPrice: null,
    maxPrice: null,
  };

  const [initialPage, initialCategories] = await Promise.all([
    getLiveProductsPage(initialParams),
    getLiveCategories(),
  ]);

  return (
    <ShopClient
      // The server clamps out-of-range pages; start the client on the page it actually returned.
      initialParams={{ ...initialParams, page: initialPage.page }}
      initialPage={initialPage}
      initialCategories={initialCategories}
    />
  );
}
