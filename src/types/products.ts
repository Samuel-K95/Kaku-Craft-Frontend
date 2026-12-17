export interface ApiCategory {
  id: number;
  name: string;
  slug: string;
  description: string;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface ApiProductImage {
  id: number;
  image: string;
  alt_text: string;
  is_primary: boolean;
}

export type ApiProductSize = 'Medium' | 'Large' | 'XL' | 'XXL';

export interface ApiProductSizeVariant {
  id: number;
  size: ApiProductSize;
  stock_quantity: number;
}

export interface ApiProductSale {
  id: number;
  name: string;
  percent: string;
  ends_at: string;
}

export interface ApiProduct {
  id: number;
  category: number;
  category_name: string;
  category_slug: string;
  name: string;
  slug: string;
  description: string;
  price: string | number;
  /** Price after the best running sale (equals price when none). */
  sale_price?: string;
  discount?: ApiProductSale | null;
  size: string;
  stock_quantity: number;
  production_days: number;
  source_key?: string | null;
  status: 'draft' | 'active' | 'out_of_stock' | 'archived';
  is_active: boolean;
  sold_count: number;
  colors: string[];
  social_links: Record<string, string>;
  images: ApiProductImage[];
  size_variants: ApiProductSizeVariant[];
  created_at: string;
  updated_at: string;
}

export const PAGE_SIZE_OPTIONS = [10, 25, 50] as const;
export type PageSize = (typeof PAGE_SIZE_OPTIONS)[number];

/** Envelope returned when a list endpoint is called with `page` / `page_size`. */
export interface ApiPaginated<T> {
  count: number;
  page: number;
  page_size: number;
  total_pages: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface ApiProductFacets {
  price_min: string | number | null;
  price_max: string | number | null;
  colors: string[];
}

export interface ApiProductPage extends ApiPaginated<ApiProduct> {
  facets?: ApiProductFacets;
}

