'use client';

import React, { useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { AdminBackLink } from '@/components/admin/AdminBackLink';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { ConfirmDialog } from '@/components/admin/ConfirmDialog';
import { DiscountForm, draftFromDiscount } from '@/components/admin/DiscountForm';
import { LoadingSpinner, LoadingState } from '@/components/ui/LoadingSpinner';
import { api, normalizeError } from '@/lib/api';
import { toast } from '@/lib/toast';
import {
  DISCOUNT_STATUS_LABELS,
  DISCOUNT_STATUS_STYLES,
  invalidateDiscountQueries,
} from '@/lib/adminDiscounts';
import type { ApiDiscount, DiscountPayload } from '@/types/discounts';

export default function AdminEditDiscountPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const { data: discount, isLoading, isError, error } = useQuery({
    queryKey: ['admin-discount', id],
    queryFn: () => api.get<ApiDiscount>(`/discounts/items/${id}/`),
  });

  const save = useMutation({
    mutationFn: (payload: DiscountPayload) =>
      api.patch<ApiDiscount>(`/discounts/items/${id}/`, payload),
    onSuccess: () => {
      invalidateDiscountQueries(queryClient);
      toast.success('Sale changes saved.', 'Saved');
    },
    onError: (err) => toast.error(normalizeError(err), 'Couldn’t save sale'),
  });

  const remove = useMutation({
    mutationFn: () => api.delete(`/discounts/items/${id}/`),
    onSuccess: () => {
      invalidateDiscountQueries(queryClient);
      toast.success('Sale deleted.', 'Deleted');
      router.push('/admin/discounts');
    },
    onError: (err) => {
      const msg = normalizeError(err);
      setDeleteError(msg);
      toast.error(msg, 'Couldn’t delete sale');
    },
  });

  return (
    <div>
      <AdminBackLink href="/admin/discounts">Back to discounts</AdminBackLink>
      <AdminPageHeader
        eyebrow="Discounts"
        title={discount ? discount.name : 'Edit Sale'}
        description={
          discount ? (
            <span
              className={`inline-flex px-3 py-1 rounded-full text-[10px] uppercase tracking-widest font-bold ${DISCOUNT_STATUS_STYLES[discount.status]}`}
            >
              {DISCOUNT_STATUS_LABELS[discount.status]}
            </span>
          ) : undefined
        }
        actions={
          discount ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              disabled={remove.isPending}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-full text-[10px] uppercase tracking-widest font-bold text-[#B85D43] border border-[#B85D43]/20 hover:bg-[#B85D43]/10 disabled:opacity-50"
            >
              {remove.isPending ? <LoadingSpinner size="sm" /> : <Trash2 className="w-3.5 h-3.5" />}
              Delete
            </button>
          ) : undefined
        }
      />

      {deleteError && (
        <div className="mb-4 rounded-2xl bg-[#B85D43]/10 border border-[#B85D43]/20 px-4 py-3 text-xs font-medium text-[#B85D43]">
          {deleteError}
        </div>
      )}

      {isLoading && <LoadingState label="Loading sale" />}
      {isError && <p className="text-sm font-medium text-[#B85D43]">{normalizeError(error)}</p>}
      {discount && (
        <DiscountForm
          key={discount.id}
          initial={draftFromDiscount(discount)}
          submitting={save.isPending}
          submitLabel="Save Changes"
          onCancel={() => router.push('/admin/discounts')}
          onSubmit={async (payload) => {
            await save.mutateAsync(payload);
            router.push('/admin/discounts');
          }}
        />
      )}

      <ConfirmDialog
        open={confirmDelete}
        title="Delete Sale"
        message={
          discount
            ? `Delete "${discount.name}"? Prices go back to normal right away. Past orders keep the price they were placed at.`
            : ''
        }
        confirmLabel="Delete"
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => {
          setConfirmDelete(false);
          setDeleteError('');
          remove.mutate();
        }}
      />
    </div>
  );
}
