import { isClothingCategory } from '@/lib/clothing';
import { ApiCategory, ApiProduct, ApiProductSize } from '@/types/products';

export const CLOTHING_SIZES: ApiProductSize[] = ['Medium', 'Large', 'XL', 'XXL'];
export const FALLBACK_PRODUCT_IMAGE =
  'https://images.unsplash.com/photo-1434389677669-e08b4cac3105?q=80&w=900&auto=format&fit=crop';

export type SizeStockMap = Record<ApiProductSize, number>;

export type ProductRow = {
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
  /** Optional TikTok video / profile URL (stored in social_links.tiktok). */
  tiktokUrl: string;
  /** Other social_links keys preserved on save. */
  socialLinks: Record<string, string>;
  /** Read-only: set when a running sale lowers the shop price. */
  sale?: { price: number; percent: number };
};

export type ProductDraft = ProductRow & { isNew: boolean };

export type AdminCategoryOption = { id: string; name: string; slug: string };

export const emptySizeStocks = (): SizeStockMap => ({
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

export const sumSizeStocks = (stocks: SizeStockMap) =>
  CLOTHING_SIZES.reduce((total, size) => total + Math.max(0, stocks[size] || 0), 0);

export const emptyProduct = (category?: AdminCategoryOption): ProductDraft => ({
  id: '',
  name: '',
  description: '',
  price: 0,
  image: FALLBACK_PRODUCT_IMAGE,
  categoryId: category?.id || '',
  categorySlug: category?.slug || '',
  categoryName: category?.name || '',
  stock: 0,
  sizeStocks: emptySizeStocks(),
  colors: [],
  estimatedDays: 14,
  status: 'active',
  active: true,
  tiktokUrl: '',
  socialLinks: {},
  isNew: true,
});

export function mapApiProduct(p: ApiProduct): ProductRow {
  const sizeStocks = sizeStocksFromApi(p.size_variants);
  const clothing = isClothingCategory(p.category_slug);
  const stock = clothing
    ? sumSizeStocks(sizeStocks)
    : typeof p.stock_quantity === 'number'
      ? p.stock_quantity
      : 0;
  const socialLinks =
    p.social_links && typeof p.social_links === 'object' && !Array.isArray(p.social_links)
      ? Object.fromEntries(
          Object.entries(p.social_links).filter(
            (entry): entry is [string, string] =>
              typeof entry[0] === 'string' && typeof entry[1] === 'string' && entry[1].trim().length > 0
          )
        )
      : {};
  return {
    id: String(p.id),
    slug: p.slug,
    name: p.name,
    description: p.description || '',
    price: typeof p.price === 'string' ? parseFloat(p.price) : p.price,
    image: p.images?.[0]?.image || FALLBACK_PRODUCT_IMAGE,
    categoryId: String(p.category),
    categorySlug: p.category_slug,
    categoryName: p.category_name || 'Uncategorized',
    stock,
    sizeStocks,
    colors: Array.isArray(p.colors) ? p.colors : [],
    estimatedDays: typeof p.production_days === 'number' ? p.production_days : 14,
    status: p.status || 'active',
    active: p.is_active && p.status !== 'archived',
    tiktokUrl: socialLinks.tiktok || '',
    socialLinks,
    sale:
      p.discount && p.sale_price
        ? { price: parseFloat(p.sale_price), percent: parseFloat(p.discount.percent) }
        : undefined,
  };
}

export function buildWritePayload(p: ProductDraft, categories: ApiCategory[]) {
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
  const social_links: Record<string, string> = { ...(p.socialLinks || {}) };
  const tiktok = (p.tiktokUrl || '').trim();
  if (tiktok) social_links.tiktok = tiktok;
  else delete social_links.tiktok;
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
    social_links,
  };
}
