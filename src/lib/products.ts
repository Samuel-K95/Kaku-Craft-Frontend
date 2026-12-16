import { useQuery } from '@tanstack/react-query';
import { ApiCategory, ApiProduct } from '@/types/products';
import { Product, ProductCategory } from '@/types';
import { PRODUCTS } from '@/data/products';
import { API_BASE_URL } from '@/lib/config';
import { api } from '@/lib/api';

export function mapApiProductToUiProduct(p: ApiProduct): Product {
  const primaryImage = p.images?.find((img) => img.is_primary)?.image || p.images?.[0]?.image || 'https://images.unsplash.com/photo-1620799140408-edc6dcb6d633?auto=format&fit=crop&w=1200&q=80';
  const hoverImage = p.images?.find((img) => !img.is_primary)?.image || p.images?.[1]?.image || primaryImage;
  const sizeVariants = (p.size_variants || []).map((v) => ({
    size: v.size,
    stock: v.stock_quantity,
  }));

  return {
    id: p.slug || String(p.id),
    apiId: typeof p.id === 'number' ? p.id : Number(p.id),
    name: p.name,
    category: (p.category_slug as Exclude<ProductCategory, 'all'>) || 'cardigans',
    price: typeof p.price === 'string' ? parseFloat(p.price) : p.price,
    rating: 0,
    reviewsCount: 0,
    tag: p.category_name || 'Handcrafted',
    image: primaryImage,
    hoverImage: hoverImage,
    description: p.description || '',
    yarnType: '',
    handcraftedHours: Math.max(4, Math.round((p.production_days || 14) * 0.8)),
    colorway: Array.isArray(p.colors)
      ? p.colors.filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
      : [],
    dimensions: p.size || undefined,
    stock: typeof p.stock_quantity === 'number' ? p.stock_quantity : 0,
    productionDays: typeof p.production_days === 'number' ? p.production_days : 14,
    sizeVariants,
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
    return (await res.json()) as ApiCategory[];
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
    const data = (await res.json()) as ApiProduct[];
    if (!Array.isArray(data) || data.length === 0) {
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
  const data = await api.get<ApiProduct[]>(`/products/items/${qs ? `?${qs}` : ''}`, {
    requiresAuth: false,
  });
  if (!Array.isArray(data)) {
    throw new Error('Unexpected products response');
  }
  if (data.length === 0) {
    return process.env.NODE_ENV === 'development' ? PRODUCTS : [];
  }
  return data.map(mapApiProductToUiProduct);
}

// TanStack Query Client Hooks for Background Revalidation
export function useCategoriesQuery(initialData?: ApiCategory[]) {
  return useQuery({
    queryKey: ['categories'],
    queryFn: () =>
      api.get<ApiCategory[]>('/products/categories/', { requiresAuth: false }),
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
    initialDataUpdatedAt: initialData?.length ? Date.now() : undefined,
    staleTime: 60 * 1000,
  });
}

