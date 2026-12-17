'use client';

import React from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { AdminBackLink } from '@/components/admin/AdminBackLink';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import {
  ProductForm,
  toCategoryOptions,
  useAdminCategoriesQuery,
  useSaveProductMutation,
} from '@/components/admin/ProductForm';
import { adminCardClass } from '@/components/admin/formStyles';
import { formatPercent } from '@/components/shop/PriceTag';
import { LoadingState } from '@/components/ui/LoadingSpinner';
import { mapApiProduct } from '@/lib/adminProducts';
import { api, normalizeError } from '@/lib/api';
import { formatEtb } from '@/lib/money';
import type { ApiProduct } from '@/types/products';

export default function AdminEditProductPage() {
  const { slug } = useParams<{ slug: string }>();
  const router = useRouter();

  const {
    data: product,
    isLoading: productLoading,
    isError: productError,
    error: productErr,
  } = useQuery({
    queryKey: ['admin-product', slug],
    queryFn: () => api.get<ApiProduct>(`/products/items/${slug}/`),
  });
  const {
    data: serverCategories = [],
    isLoading: categoriesLoading,
    isError: categoriesError,
    error: categoriesErr,
  } = useAdminCategoriesQuery();
  const saveProduct = useSaveProductMutation(serverCategories);
  const categories = toCategoryOptions(serverCategories);

  const loading = productLoading || categoriesLoading;
  const error = (productError && normalizeError(productErr)) || (categoriesError && normalizeError(categoriesErr));

  return (
    <div>
      <AdminBackLink href="/admin/products">Back to products</AdminBackLink>
      <AdminPageHeader
        eyebrow="Products"
        title={product ? product.name : 'Edit Product'}
        description="Update details, stock, sizes, colors, and the main photo."
      />

      {product?.discount && (
        <div className="max-w-2xl mb-6 rounded-2xl border border-[#B85D43]/20 bg-[#B85D43]/5 px-5 py-4 text-sm text-[#2C302E]">
          <span className="font-bold text-[#B85D43]">
            On sale −{formatPercent(Number(product.discount.percent))}
          </span>{' '}
          via “{product.discount.name}”: customers pay {formatEtb(Number(product.sale_price))} instead of{' '}
          {formatEtb(Number(product.price))}.{' '}
          <Link
            href={`/admin/discounts/${product.discount.id}`}
            className="font-bold text-[#B85D43] underline underline-offset-2"
          >
            Manage sale
          </Link>
        </div>
      )}

      <div className={`max-w-2xl ${adminCardClass}`}>
        {loading ? (
          <LoadingState label="Loading product" className="py-10" />
        ) : error ? (
          <p className="text-sm font-medium text-[#B85D43]">{error}</p>
        ) : product ? (
          <ProductForm
            key={product.id}
            initial={{ ...mapApiProduct(product), isNew: false }}
            categories={categories}
            submitting={saveProduct.isPending}
            submitLabel="Save Changes"
            onCancel={() => router.push('/admin/products')}
            onSubmit={async (draft, imageFile) => {
              await saveProduct.mutateAsync({ draft, imageFile });
              router.push('/admin/products');
            }}
          />
        ) : null}
      </div>
    </div>
  );
}
