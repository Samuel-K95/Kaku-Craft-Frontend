import React from 'react';
import { AboutView } from '@/components/views/AboutView';
import { getLiveProducts } from '@/lib/products';

export default async function AboutPage() {
  const initialProducts = await getLiveProducts();
  return <AboutView initialProducts={initialProducts} />;
}
