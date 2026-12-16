'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { LandingView } from '@/components/views/LandingView';
import { useProductsQuery } from '@/lib/products';
import { Product } from '@/types';

export default function HomeClient({
  initialProducts,
}: {
  initialProducts: Product[];
}) {
  const router = useRouter();
  const { data: products = initialProducts } = useProductsQuery(
    undefined,
    initialProducts
  );

  return (
    <LandingView
      products={products}
      onExploreClick={() => router.push('/shop')}
      onSelectProduct={(p) => router.push(`/shop/${p.id}`)}
      onBespokeClick={() => router.push('/contact')}
    />
  );
}
