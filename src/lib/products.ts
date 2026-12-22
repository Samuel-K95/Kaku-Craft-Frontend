import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ApiCategory, ApiProduct, ApiProductPage, PageSize } from '@/types/products';
import { Product, ProductCategory } from '@/types';
import { PRODUCTS } from '@/data/products';
import { API_BASE_URL } from '@/lib/config';
import { api } from '@/lib/api';
import { asArray } from '@/lib/asArray';

export const PRODUCT_IMAGE_PLACEHOLDER = '/product-placeholder.jpg';

export function mapApiProductToUiProduct(p: ApiProduct): Product {
  const primaryImage =
    p.images?.find((img) => img.is_primary)?.image ||
    p.images?.[0]?.image ||
    PRODUCT_IMAGE_PLACEHOLDER;
  const hoverImage = p.images?.find((img) => !img.is_primary)?.image || p.images?.[1]?.image || primaryImage;
  const sizeVariants = (p.size_variants || []).map((v) => ({
    size: v.size,
    stock: v.stock_quantity,
  }));
  const listPrice = typeof p.price === 'string' ? parseFloat(p.price) : p.price;
  const salePrice = p.sale_price ? parseFloat(p.sale_price) : listPrice;
  const onSale = !!p.discount && salePrice < listPrice;

  return {
    id: p.slug || String(p.id),
    apiId: typeof p.id === 'number' ? p.id : Number(p.id),
    name: p.name,
    category: (p.category_slug as Exclude<ProductCategory, 'all'>) || 'cardigans',
    price: onSale ? salePrice : listPrice,
    originalPrice: onSale ? listPrice : undefined,
    discount:
      onSale && p.discount
        ? {
            percent: parseFloat(p.discount.percent),
            name: p.discount.name,
            endsAt: p.discount.ends_at,
          }
        : undefined,
    rating: 0,
    reviewsCount: 0,
    tag: p.category_name || 'Handcrafted',
    image: primaryImage,
    hoverImage: hoverImage,
    description: p.description || '',
    yarnType: 'Handmade crochet',
    handcraftedHours: Math.max(4, Math.round((p.production_days || 14) * 0.8)),
    colorway: Array.isArray(p.colors)
      ? p.colors.filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
      : [],
    dimensions: p.size || undefined,
    stock: typeof p.stock_quantity === 'number' ? p.stock_quantity : 0,
    productionDays: typeof p.production_days === 'number' ? p.production_days : 14,
    sizeVariants,
    videoUrl:
      typeof p.social_links?.tiktok === 'string' && p.social_links.tiktok.trim()
        ? p.social_links.tiktok.trim()
        : undefined,
  };
}

// Server Component / Direct Fetchers
export async function getLiveCategories(): Promise<ApiCategory[]> {
  try {
    const res = await fetch(`${API_BASE_URL}/products/categories/`, {
      headers: { Accept: 'application/json' },
      next: { revalidate: 60 },
    });
    if (!res.ok) return [];
    return asArray<ApiCategory>(await res.json());
  } catch {
    return [];
  }
}

export async function getLiveProducts(params?: { category?: string; search?: string }): Promise<Product[]> {
  try {
    const query = new URLSearchParams();
    if (params?.category && params.category !== 'all') {
      query.set('category', params.category);
    }
    if (params?.search) {
      query.set('search', params.search);
    }

    const qs = query.toString();
    const url = `${API_BASE_URL}/products/items/${qs ? `?${qs}` : ''}`;
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      next: { revalidate: 60 },
    });

    if (!res.ok) {
      console.error(`[products] ${url} failed: ${res.status}`);
      return process.env.NODE_ENV === 'development' ? PRODUCTS : [];
    }
    const data = asArray<ApiProduct>(await res.json());
    if (data.length === 0) {
      return process.env.NODE_ENV === 'development' ? PRODUCTS : [];
    }
    return data.map(mapApiProductToUiProduct);
  } catch (err) {
    console.error('[products] fetch error', err);
    return process.env.NODE_ENV === 'development' ? PRODUCTS : [];
  }
}

export async function getLiveProductByIdOrSlug(idOrSlug: string): Promise<Product | null> {
  try {
    const res = await fetch(`${API_BASE_URL}/products/items/${encodeURIComponent(idOrSlug)}/`, {
      next: { revalidate: 60 },
    });
    if (!res.ok) {
      if (process.env.NODE_ENV !== 'development') return null;
      return PRODUCTS.find((p) => p.id === idOrSlug) || null;
    }
    const data = (await res.json()) as ApiProduct;
    return mapApiProductToUiProduct(data);
  } catch {
    if (process.env.NODE_ENV !== 'development') return null;
    return PRODUCTS.find((p) => p.id === idOrSlug) || null;
  }
}

/** Browser-safe catalog fetch via same-origin BFF (avoids CORS / dual API bases). */
export async function fetchProductsClient(params?: {
  category?: string;
  search?: string;
}): Promise<Product[]> {
  const query = new URLSearchParams();
  if (params?.category && params.category !== 'all') {
    query.set('category', params.category);
  }
  if (params?.search) {
    query.set('search', params.search);
  }
  const qs = query.toString();
  const data = asArray<ApiProduct>(
    await api.get(`/products/items/${qs ? `?${qs}` : ''}`, {
      requiresAuth: false,
    })
  );
  if (data.length === 0) {
    return process.env.NODE_ENV === 'development' ? PRODUCTS : [];
  }
  return data.map(mapApiProductToUiProduct);
}

// ——— Paginated catalog (shop grid) ———

export interface ProductListParams {
  page: number;
  pageSize: PageSize;
  category?: string;
  search?: string;
  availability?: 'all' | 'in_stock' | 'pre_order';
  size?: string | null;
  color?: string | null;
  minPrice?: number | null;
  maxPrice?: number | null;
}

export interface ProductPage {
  products: Product[];
  count: number;
  page: number;
  pageSize: number;
  totalPages: number;
  facets: { priceMin: number; priceMax: number; colors: string[] };
}

export function buildProductListQuery(params: ProductListParams): string {
  const query = new URLSearchParams();
  query.set('page', String(params.page));
  query.set('page_size', String(params.pageSize));
  if (params.category && params.category !== 'all') query.set('category', params.category);
  if (params.search?.trim()) query.set('search', params.search.trim());
  if (params.availability && params.availability !== 'all') {
    query.set('availability', params.availability);
  }
  if (params.size) query.set('size', params.size);
  if (params.color) query.set('color', params.color);
  if (params.minPrice != null) query.set('min_price', String(params.minPrice));
  if (params.maxPrice != null) query.set('max_price', String(params.maxPrice));
  return query.toString();
}

function toNumber(value: string | number | null | undefined): number {
  const n = typeof value === 'string' ? parseFloat(value) : value ?? 0;
  return Number.isFinite(n) ? (n as number) : 0;
}

export function mapApiProductPage(data: ApiProductPage): ProductPage {
  return {
    products: data.results.map(mapApiProductToUiProduct),
    count: data.count,
    page: data.page,
    pageSize: data.page_size,
    totalPages: Math.max(1, data.total_pages),
    facets: {
      priceMin: toNumber(data.facets?.price_min),
      priceMax: toNumber(data.facets?.price_max),
      colors: data.facets?.colors ?? [],
    },
  };
}

function isProductPage(data: unknown): data is ApiProductPage {
  return Boolean(data && typeof data === 'object' && Array.isArray((data as ApiProductPage).results));
}

/** Dev-only stand-in when the API is down, so the shop still renders. */
function mockProductPage(params: ProductListParams): ProductPage {
  const start = (params.page - 1) * params.pageSize;
  const prices = PRODUCTS.map((p) => p.price);
  return {
    products: PRODUCTS.slice(start, start + params.pageSize),
    count: PRODUCTS.length,
    page: params.page,
    pageSize: params.pageSize,
    totalPages: Math.max(1, Math.ceil(PRODUCTS.length / params.pageSize)),
    facets: {
      priceMin: prices.length ? Math.min(...prices) : 0,
      priceMax: prices.length ? Math.max(...prices) : 0,
      colors: [],
    },
  };
}

function emptyProductPage(params: ProductListParams): ProductPage {
  return {
    products: [],
    count: 0,
    page: 1,
    pageSize: params.pageSize,
    totalPages: 1,
    facets: { priceMin: 0, priceMax: 0, colors: [] },
  };
}

export async function getLiveProductsPage(params: ProductListParams): Promise<ProductPage> {
  const url = `${API_BASE_URL}/products/items/?${buildProductListQuery(params)}`;
  try {
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      next: { revalidate: 60 },
    });
    if (!res.ok) {
      console.error(`[products] ${url} failed: ${res.status}`);
      return process.env.NODE_ENV === 'development' ? mockProductPage(params) : emptyProductPage(params);
    }
    const data: unknown = await res.json();
    if (!isProductPage(data)) throw new Error('Unexpected products page response');
    return mapApiProductPage(data);
  } catch (err) {
    console.error('[products] page fetch error', err);
    return process.env.NODE_ENV === 'development' ? mockProductPage(params) : emptyProductPage(params);
  }
}

export async function fetchProductsPageClient(params: ProductListParams): Promise<ProductPage> {
  const data = await api.get<unknown>(`/products/items/?${buildProductListQuery(params)}`, {
    requiresAuth: false,
  });
  if (!isProductPage(data)) {
    throw new Error('Unexpected products page response');
  }
  return mapApiProductPage(data);
}

export function useProductsPageQuery(params: ProductListParams, initialData?: ProductPage) {
  return useQuery({
    queryKey: ['products', 'page', params],
    queryFn: () => fetchProductsPageClient(params),
    initialData,
    initialDataUpdatedAt: initialData ? () => Date.now() : undefined,
    // Keep the current grid on screen while the next page / filter loads.
    placeholderData: keepPreviousData,
    staleTime: 60 * 1000,
  });
}

// TanStack Query Client Hooks for Background Revalidation
export function useCategoriesQuery(initialData?: ApiCategory[]) {
  return useQuery({
    queryKey: ['categories'],
    queryFn: async () =>
      asArray<ApiCategory>(
        await api.get('/products/categories/', { requiresAuth: false })
      ),
    initialData,
    staleTime: 60 * 1000,
  });
}

export function useProductsQuery(
  filters?: { category?: string; search?: string },
  initialData?: Product[]
) {
  return useQuery({
    queryKey: ['products', filters?.category || 'all', filters?.search || ''],
    queryFn: () => fetchProductsClient(filters),
    initialData,
    // Treat SSR/bootstrap data as fresh so a mount refetch cannot wipe the grid.
    initialDataUpdatedAt: initialData?.length ? () => Date.now() : undefined,
    staleTime: 60 * 1000,
  });
}

