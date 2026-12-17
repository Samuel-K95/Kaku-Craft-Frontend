'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { AdminBackLink } from '@/components/admin/AdminBackLink';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { CategoryForm } from '@/components/admin/CategoryForm';

const BACK = '/admin/products?tab=categories';

export default function AdminNewCategoryPage() {
  const router = useRouter();
  return (
    <div>
      <AdminBackLink href={BACK}>Back to categories</AdminBackLink>
      <AdminPageHeader eyebrow="Categories" title="New Category" />
      <CategoryForm onDone={() => router.push(BACK)} />
    </div>
  );
}
