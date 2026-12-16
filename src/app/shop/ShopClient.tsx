'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { Product } from '@/types';
import { ApiCategory } from '@/types/products';
import { ShopView } from '@/components/views/ShopView';
import { useCategoriesQuery, useProductsQuery } from '@/lib/products';
import { useCart } from '@/context/CartContext';

interface ShopClientProps {
  initialProducts: Product[];
  initialCategories: ApiCategory[];
  initialSearch?: string;
  initialCategory?: string;
}

export default function ShopClient({
  initialProducts,
  initialCategories,
  initialSearch,
  initialCategory,
}: ShopClientProps) {
  const router = useRouter();
  const { addToCart } = useCart();

  // Fetch by category only; ShopView filters search client-side so clearing works.
  const { data: products } = useProductsQuery(
    { category: initialCategory, search: '' },
    initialProducts
  );
  const { data: categoriesData } = useCategoriesQuery(initialCategories);

  const categories = React.useMemo(() => {
    if (categoriesData && categoriesData.length > 0) {
      const list = [{ id: 'all', label: 'All Items' }];
      categoriesData.forEach((c) => {
        list.push({ id: c.slug, label: c.name });
      });
      return list;
    }
    return undefined;
  }, [categoriesData]);

  const handleAddToCart = (product: Product, size?: string) => {
    void addToCart(product, 1, size);
  };

  return (
    <ShopView
      products={(products && products.length > 0 ? products : initialProducts) || []}
      categories={categories}
      initialSearch={initialSearch}
      initialCategory={initialCategory}
      onAddToCart={handleAddToCart}
      onSelectProduct={(p) => router.push(`/shop/${p.id}`)}
    />
  );
}

