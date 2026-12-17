'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { PayoutStatusBadge } from '@/components/admin/PayoutStatusBadge';
import { adminCardClass } from '@/components/admin/formStyles';
import { LoadingState } from '@/components/ui/LoadingSpinner';
import { api, normalizeError } from '@/lib/api';
import {
  EXPERT_PAYMENT_METHOD_LABELS,
  EXPERT_PAYOUT_STATUS_LABELS,
} from '@/lib/expertPay';
import { formatEtb } from '@/lib/money';
import { cn } from '@/lib/utils';
import type { ApiPayoutLedger, ExpertPaymentMethod, ExpertPayoutStatus } from '@/types/orders';

type StatusFilter = 'all' | ExpertPayoutStatus;

const TABS: StatusFilter[] = ['all', 'due', 'pending', 'paid'];

function formatDateTime(iso?: string | null) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export default function ExpertEarningsPage() {
  const [status, setStatus] = useState<StatusFilter>('all');

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['expert-payouts', status],
    queryFn: () => {
      const qs = status === 'all' ? '' : `?status=${status}`;
      return api.get<ApiPayoutLedger>(`/orders/expert-payouts/${qs}`);
    },
  });

  const summary = data?.summary;
  const rows = data?.results ?? [];

  return (
    <div>
      {(isError) && (
        <div className="mb-4 rounded-2xl border border-[#B85D43]/20 bg-[#B85D43]/10 px-4 py-3 text-xs font-medium text-[#B85D43]">
          {normalizeError(error)}
        </div>
      )}

      <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
        {[
          {
            label: 'Owed to you',
            value: formatEtb(summary?.due_total ?? 0),
            hint: `${summary?.due_count ?? 0} finished piece${(summary?.due_count ?? 0) === 1 ? '' : 's'}`,
            accent: 'text-[#B85D43]',
          },
          {
            label: 'Upcoming',
            value: formatEtb(summary?.pending_total ?? 0),
            hint: `${summary?.pending_count ?? 0} still in production`,
            accent: 'text-[#9c6a3c]',
          },
          {
            label: 'Paid',
            value: formatEtb(summary?.paid_total ?? 0),
            hint: `${summary?.paid_count ?? 0} payout${(summary?.paid_count ?? 0) === 1 ? '' : 's'}`,
            accent: 'text-[#52796F]',
          },
        ].map((card) => (
          <div key={card.label} className={cn(adminCardClass, 'py-5')}>
            <p className="text-[10px] font-bold uppercase tracking-widest text-[#2C302E]/50">{card.label}</p>
            <p className={cn('mt-2 font-mono text-2xl font-bold', card.accent)}>{card.value}</p>
            <p className="mt-1 text-xs font-medium text-[#2C302E]/55">{card.hint}</p>
          </div>
        ))}
      </div>

      <div className="inline-flex flex-wrap items-center gap-1.5 rounded-full border border-[#EFEBE4] bg-[#EFEBE4]/85 p-1.5 mb-6">
        {TABS.map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setStatus(tab)}
            className={cn(
              'rounded-full px-4 py-2 text-[10px] font-bold uppercase tracking-widest transition-colors',
              status === tab
                ? 'bg-[#B85D43] text-white shadow-sm'
                : 'text-[#2C302E]/70 hover:bg-[#FDFBF7]'
            )}
          >
            {tab === 'all' ? 'All' : EXPERT_PAYOUT_STATUS_LABELS[tab]}
          </button>
        ))}
      </div>

      <div className="space-y-3">
        {isLoading && <LoadingState label="Loading earnings" className="py-8" />}
        {!isLoading && rows.length === 0 && (
          <div className="rounded-[28px] border border-dashed border-[#EFEBE4] py-12 text-center">
            <p className="text-sm text-[#2C302E]/50">
              {status === 'all'
                ? 'No payouts yet. Fees appear once an admin assigns you a piece with pay set.'
                : `Nothing in “${EXPERT_PAYOUT_STATUS_LABELS[status]}”.`}
            </p>
            <Link
              href="/expert"
              className="inline-flex mt-3 text-[10px] uppercase tracking-widest font-bold text-[#B85D43] hover:underline"
            >
              Back to work queue
            </Link>
          </div>
        )}
        {rows.map((row) => {
          const method =
            row.expert_payment_method && row.expert_payment_method in EXPERT_PAYMENT_METHOD_LABELS
              ? EXPERT_PAYMENT_METHOD_LABELS[row.expert_payment_method as ExpertPaymentMethod]
              : null;
          return (
            <div
              key={row.id}
              className="rounded-[28px] border border-[#EFEBE4] bg-[#FDFBF7] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center gap-4 justify-between"
            >
              <div className="min-w-0 space-y-1">
                <p className="font-serif text-lg font-bold text-[#2C302E]">
                  {row.product_name}
                  {row.size ? ` · ${row.size}` : ''}
                </p>
                <p className="text-[10px] font-mono uppercase tracking-widest text-[#2C302E]/45">
                  Order #{row.order_id} · qty {row.quantity}
                </p>
                <p className="text-xs text-[#2C302E]/55">
                  {row.expert_payout_status === 'paid'
                    ? `Paid ${formatDateTime(row.expert_paid_at)}${method ? ` · ${method}` : ''}`
                    : row.expert_completed_at
                      ? `Finished ${formatDateTime(row.expert_completed_at)}`
                      : row.assigned_at
                        ? `Assigned ${formatDateTime(row.assigned_at)}`
                        : ''}
                </p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <div className="text-right">
                  <p className="font-mono text-lg font-bold text-[#2C302E]">
                    {row.expert_fee != null ? formatEtb(row.expert_fee) : '—'}
                  </p>
                  <PayoutStatusBadge status={row.expert_payout_status} forExpert className="mt-1" />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
