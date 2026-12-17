'use client';

import React from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { AdminBackLink } from '@/components/admin/AdminBackLink';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { CategoryForm } from '@/components/admin/CategoryForm';
import { LoadingState } from '@/components/ui/LoadingSpinner';
import { api, normalizeError } from '@/lib/api';
import type { ApiCategory } from '@/types/products';

const BACK = '/admin/products?tab=categories';

export default function AdminEditCategoryPage() {
  const { slug } = useParams<{ slug: string }>();
  const router = useRouter();
  const { data: category, isLoading, isError, error } = useQuery({
    queryKey: ['admin-category', slug],
    queryFn: () => api.get<ApiCategory>(`/products/categories/${slug}/`),
  });

  return (
    <div>
      <AdminBackLink href={BACK}>Back to categories</AdminBackLink>
      <AdminPageHeader eyebrow="Categories" title={category ? category.name : 'Edit Category'} />
      {isLoading && <LoadingState label="Loading category" />}
      {isError && <p className="text-sm font-medium text-[#B85D43]">{normalizeError(error)}</p>}
      {category && (
        <CategoryForm key={category.id} category={category} onDone={() => router.push(BACK)} />
      )}
    </div>
  );
}
