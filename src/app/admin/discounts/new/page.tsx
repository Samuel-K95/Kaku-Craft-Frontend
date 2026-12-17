'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AdminBackLink } from '@/components/admin/AdminBackLink';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { DiscountForm, emptyDiscountDraft } from '@/components/admin/DiscountForm';
import { api } from '@/lib/api';
import { invalidateDiscountQueries } from '@/lib/adminDiscounts';
import type { ApiDiscount, DiscountPayload } from '@/types/discounts';

export default function AdminNewDiscountPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const create = useMutation({
    mutationFn: (payload: DiscountPayload) => api.post<ApiDiscount>('/discounts/items/', payload),
    onSuccess: () => invalidateDiscountQueries(queryClient),
  });

  return (
    <div>
      <AdminBackLink href="/admin/discounts">Back to discounts</AdminBackLink>
      <AdminPageHeader
        eyebrow="Discounts"
        title="New Sale"
        description="Pick a percent, when it runs, and what it covers. It applies automatically in the shop; no code needed."
      />
      <DiscountForm
        initial={emptyDiscountDraft()}
        submitting={create.isPending}
        submitLabel="Create Sale"
        onCancel={() => router.push('/admin/discounts')}
        onSubmit={async (payload) => {
          await create.mutateAsync(payload);
          router.push('/admin/discounts');
        }}
      />
    </div>
  );
}
