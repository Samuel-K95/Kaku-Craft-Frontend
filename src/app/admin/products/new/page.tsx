'use client';

import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import {
  ProductForm,
  toCategoryOptions,
  useAdminCategoriesQuery,
  useSaveProductMutation,
} from '@/components/admin/ProductForm';
import { LoadingState } from '@/components/ui/LoadingSpinner';
import { emptyProduct } from '@/lib/adminProducts';
import { normalizeError } from '@/lib/api';

export default function AdminNewProductPage() {
  const router = useRouter();
  const {
    data: serverCategories = [],
    isLoading: categoriesLoading,
    isError: categoriesError,
    error: categoriesErr,
  } = useAdminCategoriesQuery();
  const saveProduct = useSaveProductMutation(serverCategories);
  const categories = toCategoryOptions(serverCategories);

  return (
    <div>
      <Link
        href="/admin/products"
        className="inline-flex items-center gap-1.5 mb-6 text-[10px] uppercase tracking-widest font-bold text-[#2C302E]/60 hover:text-[#B85D43] transition-colors group"
      >
        <ArrowLeft className="w-3.5 h-3.5 transition-transform group-hover:-translate-x-1" />
        Back to products
      </Link>

      <AdminPageHeader
        eyebrow="Products"
        title="New Product"
        description="Add a piece to the catalog. Clothing categories track stock per size; everything else uses a single stock count."
      />

      <div className="max-w-2xl rounded-[28px] border border-[#EFEBE4] bg-[#FDFBF7] p-6 sm:p-8">
        {categoriesLoading ? (
          <LoadingState label="Loading categories" className="py-10" />
        ) : categoriesError ? (
          <p className="text-sm font-medium text-[#B85D43]">{normalizeError(categoriesErr)}</p>
        ) : categories.length === 0 ? (
          <p className="text-sm text-[#2C302E]/60">
            Create a category first on the{' '}
            <Link href="/admin/products" className="text-[#B85D43] underline underline-offset-2">
              Products → Categories
            </Link>{' '}
            tab.
          </p>
        ) : (
          <ProductForm
            initial={emptyProduct(categories[0])}
            categories={categories}
            submitting={saveProduct.isPending}
            submitLabel="Create Product"
            onCancel={() => router.push('/admin/products')}
            onSubmit={async (draft, imageFile) => {
              await saveProduct.mutateAsync({ draft, imageFile });
              router.push('/admin/products');
            }}
          />
        )}
      </div>
    </div>
  );
}
