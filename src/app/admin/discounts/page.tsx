'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pause, Pencil, Play, Plus, Trash2 } from 'lucide-react';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { ConfirmDialog } from '@/components/admin/ConfirmDialog';
import { useAdminCategoriesQuery } from '@/components/admin/ProductForm';
import { LoadingSpinner, LoadingState } from '@/components/ui/LoadingSpinner';
import { api, normalizeError } from '@/lib/api';
import { asArray } from '@/lib/asArray';
import { toast } from '@/lib/toast';
import {
  DISCOUNT_STATUS_LABELS,
  DISCOUNT_STATUS_STYLES,
  invalidateDiscountQueries,
} from '@/lib/adminDiscounts';
import type { ApiDiscount, DiscountStatus } from '@/types/discounts';

type Filter = 'all' | DiscountStatus;

const FILTERS: Filter[] = ['all', 'running', 'scheduled', 'paused', 'ended'];

function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export default function AdminDiscountsPage() {
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<Filter>('all');
  const [confirmDelete, setConfirmDelete] = useState<ApiDiscount | null>(null);
  const [actionError, setActionError] = useState('');

  const {
    data: discounts = [],
    isLoading,
    isError,
    error,
  } = useQuery({
    queryKey: ['admin-discounts'],
    queryFn: async () => asArray<ApiDiscount>(await api.get('/discounts/items/')),
  });
  const { data: categories = [] } = useAdminCategoriesQuery();
  const categoryNames = useMemo(
    () => Object.fromEntries(categories.map((c) => [c.id, c.name])),
    [categories]
  );

  const counts = useMemo(() => {
    const out: Record<Filter, number> = { all: discounts.length, running: 0, scheduled: 0, paused: 0, ended: 0 };
    for (const d of discounts) out[d.status] += 1;
    return out;
  }, [discounts]);
  const visible = filter === 'all' ? discounts : discounts.filter((d) => d.status === filter);

  const toggleActive = useMutation({
    mutationFn: (d: ApiDiscount) =>
      api.patch<ApiDiscount>(`/discounts/items/${d.id}/`, { is_active: !d.is_active }),
    onSuccess: (_data, d) => {
      invalidateDiscountQueries(queryClient);
      toast.info(d.is_active ? 'Sale paused.' : 'Sale resumed.', 'Updated');
    },
    onError: (err) => {
      const msg = normalizeError(err);
      setActionError(msg);
      toast.error(msg, 'Couldn’t update sale');
    },
  });

  const remove = useMutation({
    mutationFn: (id: number) => api.delete(`/discounts/items/${id}/`),
    onSuccess: () => {
      invalidateDiscountQueries(queryClient);
      toast.success('Sale deleted.', 'Deleted');
    },
    onError: (err) => {
      const msg = normalizeError(err);
      setActionError(msg);
      toast.error(msg, 'Couldn’t delete sale');
    },
  });

  const describeScope = (d: ApiDiscount) => {
    if (d.applies_to_all) return 'Whole catalog';
    const parts: string[] = [];
    if (d.category_ids.length) {
      parts.push(d.category_ids.map((id) => categoryNames[id] ?? `Category #${id}`).join(', '));
    }
    if (d.product_ids.length) {
      parts.push(`${d.product_ids.length} product${d.product_ids.length === 1 ? '' : 's'}`);
    }
    return parts.join(' · ');
  };

  return (
    <div>
      <AdminPageHeader
        title="Discounts"
        description="Percentage sales that apply automatically in the shop. Customers see a sale badge and the original price struck through."
        actions={
          <Link
            href="/admin/discounts/new"
            className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-[#2C302E] text-white text-[10px] uppercase tracking-widest font-bold hover:bg-[#B85D43] transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            New Sale
          </Link>
        }
      />

      <div className="inline-flex flex-wrap items-center gap-1.5 p-1.5 rounded-full bg-[#EFEBE4]/85 border border-[#EFEBE4] mb-6">
        {FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFilter(f)}
            className={`px-4 py-2 rounded-full text-[10px] uppercase tracking-widest font-bold transition-colors ${
              filter === f ? 'bg-[#B85D43] text-white shadow-sm' : 'text-[#2C302E]/70 hover:bg-[#FDFBF7]'
            }`}
          >
            {f === 'all' ? 'All' : DISCOUNT_STATUS_LABELS[f]} ({counts[f]})
          </button>
        ))}
      </div>

      {(actionError || isError) && (
        <div className="mb-4 rounded-2xl bg-[#B85D43]/10 border border-[#B85D43]/20 px-4 py-3 text-xs font-medium text-[#B85D43]">
          {actionError || normalizeError(error)}
        </div>
      )}

      <div className="space-y-4">
        {isLoading && <LoadingState label="Loading sales" className="py-8" />}
        {!isLoading && visible.length === 0 && (
          <div className="rounded-[28px] border border-dashed border-[#EFEBE4] py-12 text-center space-y-3">
            <p className="text-sm text-[#2C302E]/50">
              {filter === 'all' ? 'No sales yet.' : `No ${DISCOUNT_STATUS_LABELS[filter].toLowerCase()} sales.`}
            </p>
            {filter === 'all' && (
              <Link
                href="/admin/discounts/new"
                className="inline-flex text-[10px] uppercase tracking-widest font-bold text-[#B85D43] hover:underline"
              >
                Create the first sale
              </Link>
            )}
          </div>
        )}
        {visible.map((d) => (
          <div
            key={d.id}
            className="rounded-[28px] border border-[#EFEBE4] bg-[#FDFBF7] p-6 sm:p-8 hover:border-[#D4A373]/50 transition-all"
          >
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <Link href={`/admin/discounts/${d.id}`} className="space-y-2 min-w-0 group">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xl font-bold text-[#B85D43]">−{Number(d.percent)}%</span>
                  <h3 className="font-serif text-2xl font-bold text-[#2C302E] group-hover:text-[#B85D43] transition-colors">
                    {d.name}
                  </h3>
                  <span
                    className={`px-3 py-1 rounded-full text-[10px] uppercase tracking-widest font-bold ${DISCOUNT_STATUS_STYLES[d.status]}`}
                  >
                    {DISCOUNT_STATUS_LABELS[d.status]}
                  </span>
                </div>
                <p className="text-xs font-medium text-[#2C302E]/70">{describeScope(d)}</p>
                <p className="text-xs font-medium text-[#2C302E]/50">
                  {formatDateTime(d.starts_at)} – {formatDateTime(d.ends_at)}
                </p>
              </Link>
              <div className="flex flex-wrap gap-2 shrink-0">
                {d.status !== 'ended' && (
                  <button
                    type="button"
                    disabled={toggleActive.isPending}
                    onClick={() => {
                      setActionError('');
                      toggleActive.mutate(d);
                    }}
                    className="inline-flex items-center gap-1 px-4 py-2 rounded-full text-[10px] uppercase tracking-widest font-bold border border-[#2C302E]/10 hover:bg-[#EFEBE4] disabled:opacity-50"
                  >
                    {toggleActive.isPending ? (
                      <LoadingSpinner size="sm" />
                    ) : d.is_active ? (
                      <>
                        <Pause className="w-3 h-3" /> Pause
                      </>
                    ) : (
                      <>
                        <Play className="w-3 h-3" /> Resume
                      </>
                    )}
                  </button>
                )}
                <Link
                  href={`/admin/discounts/${d.id}`}
                  className="inline-flex items-center gap-1 px-4 py-2 rounded-full text-[10px] uppercase tracking-widest font-bold border border-[#2C302E]/10 hover:bg-[#EFEBE4]"
                >
                  <Pencil className="w-3 h-3" /> Edit
                </Link>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(d)}
                  className="inline-flex items-center gap-1 px-4 py-2 rounded-full text-[10px] uppercase tracking-widest font-bold text-[#B85D43] border border-[#B85D43]/20 hover:bg-[#B85D43]/10"
                >
                  <Trash2 className="w-3 h-3" /> Delete
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      <ConfirmDialog
        open={!!confirmDelete}
        title="Delete Sale"
        message={
          confirmDelete
            ? `Delete "${confirmDelete.name}"? Prices go back to normal right away. Past orders keep the price they were placed at.`
            : ''
        }
        confirmLabel="Delete"
        onCancel={() => setConfirmDelete(null)}
        onConfirm={() => {
          if (confirmDelete) {
            setActionError('');
            remove.mutate(confirmDelete.id);
          }
          setConfirmDelete(null);
        }}
      />
    </div>
  );
}
