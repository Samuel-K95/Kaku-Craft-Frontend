import { Product, ProductCategory, ProductSize, ProductSizeVariant } from '@/types';

/** Categories that use garment sizes (M / L / XL / XXL). */
export const CLOTHING_CATEGORIES = new Set<Exclude<ProductCategory, 'all'>>([
  'cardigans',
  'sweaters',
  'beanies',
  'scarves',
  'gloves',
  'socks',
  'baby',
]);

export const CLOTHING_SIZES: ProductSize[] = ['Medium', 'Large', 'XL', 'XXL'];

export function isClothingCategory(
  category: string | undefined | null
): boolean {
  if (!category) return false;
  return CLOTHING_CATEGORIES.has(category as Exclude<ProductCategory, 'all'>);
}

/** True when this product should offer / require a size at add-to-cart. */
export function productUsesSizes(product: Pick<Product, 'category' | 'sizeVariants'>): boolean {
  return isClothingCategory(product.category);
}

/** Size options for clothing — falls back to all standard sizes if variants are missing. */
export function getProductSizeVariants(
  product: Pick<Product, 'category' | 'sizeVariants' | 'stock'>
): ProductSizeVariant[] {
  if (!isClothingCategory(product.category)) return [];
  if (product.sizeVariants && product.sizeVariants.length > 0) {
    return product.sizeVariants;
  }
  return CLOTHING_SIZES.map((size) => ({ size, stock: 0 }));
}
