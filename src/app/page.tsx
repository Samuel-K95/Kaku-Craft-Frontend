import React from 'react';
import { getLiveProducts } from '@/lib/products';
import HomeClient from './HomeClient';

/** SSR catalog so the landing page isn’t empty while the client BFF warms up. */
export default async function HomePage() {
  const initialProducts = await getLiveProducts();
  return <HomeClient initialProducts={initialProducts} />;
}
