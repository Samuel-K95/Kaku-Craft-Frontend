'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { AlertCircle, Banknote, ChevronRight, Eye, Phone, Plus, Search, X } from 'lucide-react';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { StatusBadge } from '@/components/admin/StatusBadge';
import { LoadingState } from '@/components/ui/LoadingSpinner';
import { getInitials } from '@/lib/initials';
import { api, normalizeError } from '@/lib/api';
import { asArray } from '@/lib/asArray';
import { CHANNEL_LABELS, lineNeedsExpert, orderNumber } from '@/lib/adminOrders';
import { formatEtb } from '@/lib/money';
import { cn } from '@/lib/utils';
import type { OrderStatus } from '@/types';
import type { ApiOrder } from '@/types/orders';

type StatusFilter = OrderStatus | 'all' | 'cancelled' | 'open';
type Attention = 'proof' | 'expert' | 'pay' | null;

const dueExpertPayCount = (o: ApiOrder) =>
  asArray<ApiOrder['items'][number]>(o.items).filter((item) => item.expert_payout_status === 'due').length;

const STATUS_FILTERS: { id: StatusFilter; label: string }[] = [
  { id: 'open', label: 'Open' },
  { id: 'pending_payment', label: 'Awaiting payment' },
  { id: 'payment_submitted', label: 'Receipt sent' },
  { id: 'payment_verified', label: 'Verified' },
  { id: 'in_progress', label: 'In production' },
  { id: 'delivered', label: 'Delivered' },
  { id: 'completed', label: 'Completed' },
  { id: 'cancelled', label: 'Cancelled' },
  { id: 'all', label: 'All' },
];

const CLOSED = new Set(['completed', 'cancelled']);

function matchesStatus(order: ApiOrder, filter: StatusFilter) {
  if (filter === 'all') return true;
  if (filter === 'open') return !CLOSED.has(order.status);
  return order.status === filter;
}

const hasPendingProof = (o: ApiOrder) => o.payment_proofs?.some((p) => p.status === 'pending');
const unassignedCount = (o: ApiOrder) =>
  asArray<ApiOrder['items'][number]>(o.items).filter((item) => lineNeedsExpert(o, item)).length;

function matchesSearch(order: ApiOrder, q: string) {
  if (!q) return true;
  const hay = [
    String(order.id),
    orderNumber(order.id),
    order.customer?.full_name,
    order.customer?.phone,
    order.customer?.email,
    order.shipping_address,
    ...asArray<ApiOrder['items'][number]>(order.items).map((i) => i.product_name),
    ...asArray<ApiOrder['items'][number]>(order.items).map((i) => i.assigned_expert_name ?? ''),
  ]
    .join(' ')
    .toLowerCase();
  return hay.includes(q);
}

export default function AdminOrdersPage() {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('open');
  const [attention, setAttention] = useState<Attention>(null);
  const [search, setSearch] = useState('');

  const {
    data: orders = [],
    isLoading,
    isError,
    error,
  } = useQuery<ApiOrder[]>({
    queryKey: ['admin-orders'],
    queryFn: async () => asArray<ApiOrder>(await api.get('/orders/')),
    staleTime: 15 * 1000,
  });

  const q = search.trim().toLowerCase();
  const searched = useMemo(() => orders.filter((o) => matchesSearch(o, q)), [orders, q]);
  const counts = useMemo(() => {
    const out = Object.fromEntries(STATUS_FILTERS.map((s) => [s.id, 0])) as Record<StatusFilter, number>;
    for (const o of searched) for (const s of STATUS_FILTERS) if (matchesStatus(o, s.id)) out[s.id] += 1;
    return out;
  }, [searched]);
  const proofCount = searched.filter(hasPendingProof).length;
  const expertCount = searched.filter((o) => unassignedCount(o) > 0).length;
  const payDueCount = searched.filter((o) => dueExpertPayCount(o) > 0).length;

  const visible = searched.filter((o) => {
    if (attention === 'proof') return hasPendingProof(o);
    if (attention === 'expert') return unassignedCount(o) > 0;
    if (attention === 'pay') return dueExpertPayCount(o) > 0;
    return matchesStatus(o, statusFilter);
  });

  return (
    <div>
      <AdminPageHeader
        title="Orders Desk"
        description="Open an order to assign experts, set their pay, verify receipts, and move it along."
        actions={
          <Link
            href="/admin/orders/new"
            className="inline-flex items-center gap-2 rounded-full bg-[#2C302E] px-5 py-3 text-[10px] font-bold uppercase tracking-widest text-white transition-colors hover:bg-[#B85D43]"
          >
            <Plus className="size-3.5" />
            New Order
          </Link>
        }
      />

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-4 top-1/2 size-4 -translate-y-1/2 text-[#2C302E]/40" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search order #, customer, phone, product, or expert"
            className="w-full rounded-full border border-[#EFEBE4] bg-[#FDFBF7] py-3 pl-11 pr-10 text-sm font-medium focus:border-[#D4A373] focus:outline-none"
          />
          {search && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => setSearch('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-[#2C302E]/40 hover:bg-[#EFEBE4] hover:text-[#2C302E]"
            >
              <X className="size-4" />
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {(
            [
              ['proof', `Receipts to review`, proofCount, Eye],
              ['expert', `Need an expert`, expertCount, AlertCircle],
              ['pay', `Expert pay due`, payDueCount, Banknote],
            ] as const
          ).map(([id, label, count, Icon]) => (
            <button
              key={id}
              type="button"
              disabled={count === 0 && attention !== id}
              onClick={() => setAttention(attention === id ? null : id)}
              className={cn(
                'inline-flex items-center gap-2 rounded-full border px-4 py-2.5 text-[10px] font-bold uppercase tracking-widest transition-colors disabled:opacity-40',
                attention === id
                  ? 'border-[#B85D43] bg-[#B85D43] text-white'
                  : count > 0
                    ? 'border-[#B85D43]/30 bg-[#B85D43]/5 text-[#B85D43] hover:bg-[#B85D43]/10'
                    : 'border-[#EFEBE4] text-[#2C302E]/50'
              )}
            >
              <Icon className="size-3.5" />
              {label}
              <span
                className={cn(
                  'rounded-full px-1.5 py-0.5 text-[9px]',
                  attention === id ? 'bg-white/20' : 'bg-[#B85D43]/10'
                )}
              >
                {count}
              </span>
            </button>
          ))}
          {payDueCount > 0 && (
            <Link
              href="/admin/expert-pay?status=due"
              className="inline-flex items-center gap-2 rounded-full border border-[#52796F]/30 bg-[#52796F]/5 px-4 py-2.5 text-[10px] font-bold uppercase tracking-widest text-[#52796F] hover:bg-[#52796F]/10"
            >
              Open Expert Pay
            </Link>
          )}
        </div>
      </div>

      <div className="mb-6 flex overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <div
          className={cn(
            'inline-flex min-w-max items-center gap-1.5 rounded-full border border-[#EFEBE4] bg-[#EFEBE4]/85 p-1.5 transition-opacity',
            attention && 'opacity-50'
          )}
        >
          {STATUS_FILTERS.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => {
                setAttention(null);
                setStatusFilter(s.id);
              }}
              className={cn(
                'whitespace-nowrap rounded-full px-4 py-2 text-[10px] font-bold uppercase tracking-widest transition-colors',
                !attention && statusFilter === s.id
                  ? 'bg-[#B85D43] text-white shadow-sm'
                  : 'text-[#2C302E]/70 hover:bg-[#FDFBF7]'
              )}
            >
              {s.label}
              <span className="ml-1.5 opacity-60">{counts[s.id]}</span>
            </button>
          ))}
        </div>
      </div>

      {isLoading && <LoadingState label="Loading orders" className="py-12" />}
      {isError && (
        <div className="mb-4 rounded-2xl border border-[#B85D43]/20 bg-[#B85D43]/10 px-4 py-3 text-xs font-medium text-[#B85D43]">
          {normalizeError(error)}
        </div>
      )}

      <div className="space-y-3">
        {!isLoading && visible.length === 0 && (
          <div className="rounded-[28px] border border-dashed border-[#EFEBE4] p-12 text-center">
            <p className="font-serif text-2xl text-[#2C302E]">
              {q ? `No orders match “${search.trim()}”.` : 'Nothing here right now.'}
            </p>
          </div>
        )}

        {visible.map((order) => {
          const total = Number(order.total_price || 0);
          const paid = Number(order.amount_paid || 0);
          const pct = total > 0 ? Math.min(100, Math.round((paid / total) * 100)) : 0;
          const needsExpert = unassignedCount(order);
          const payDue = dueExpertPayCount(order);
          const proof = hasPendingProof(order);
          const experts = Array.from(
            new Set(order.items.map((i) => i.assigned_expert_name).filter((n): n is string => !!n))
          );
          const summary = order.items.map((i) => `${i.product_name}${i.quantity > 1 ? ` ×${i.quantity}` : ''}`);

          return (
            <Link
              key={order.id}
              href={`/admin/orders/${order.id}`}
              className="group grid grid-cols-1 gap-4 rounded-[24px] border border-[#EFEBE4] bg-[#FDFBF7] p-5 transition-all hover:border-[#D4A373]/60 hover:shadow-sm md:grid-cols-[minmax(0,1.1fr)_minmax(0,1.3fr)_180px_auto] md:items-center sm:p-6"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-bold uppercase tracking-widest text-[#B85D43]">
                    {orderNumber(order.id)}
                  </span>
                  {order.channel && order.channel !== 'online' && (
                    <span className="inline-flex items-center gap-1 text-[9px] font-bold uppercase tracking-widest text-[#2C302E]/45">
                      <Phone className="size-2.5" />
                      {CHANNEL_LABELS[order.channel]}
                    </span>
                  )}
                </div>
                <p className="mt-1 truncate text-sm font-bold text-[#2C302E]">
                  {order.customer?.full_name || 'Customer'}
                </p>
                <p className="truncate text-xs text-[#2C302E]/50">
                  {order.customer?.phone || order.customer?.email || ''}
                  {order.created_at ? ` · ${new Date(order.created_at).toLocaleDateString()}` : ''}
                </p>
              </div>

              <div className="min-w-0 space-y-1.5">
                <p className="truncate text-sm font-medium text-[#2C302E]/80" title={summary.join(', ')}>
                  {summary.join(', ')}
                </p>
                <div className="flex flex-wrap items-center gap-1.5">
                  {proof && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#B85D43] px-2.5 py-1 text-[9px] font-bold uppercase tracking-widest text-white">
                      <Eye className="size-3" /> Receipt
                    </span>
                  )}
                  {needsExpert > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#B85D43]/10 px-2.5 py-1 text-[9px] font-bold uppercase tracking-widest text-[#B85D43]">
                      <AlertCircle className="size-3" /> {needsExpert} need expert
                    </span>
                  )}
                  {payDue > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#52796F]/10 px-2.5 py-1 text-[9px] font-bold uppercase tracking-widest text-[#52796F]">
                      <Banknote className="size-3" /> {payDue} pay due
                    </span>
                  )}
                  {experts.map((name) => (
                    <span
                      key={name}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#52796F]/10 py-0.5 pl-0.5 pr-2.5 text-[10px] font-bold text-[#52796F]"
                    >
                      <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#52796F] px-1 text-[8px] text-white">
                        {getInitials(name)}
                      </span>
                      {name}
                    </span>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-baseline justify-between font-mono text-xs">
                  <span className="font-bold text-[#2C302E]">{formatEtb(total)}</span>
                  <span className="text-[#2C302E]/50">{pct}% paid</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-[#EFEBE4]">
                  <div
                    className={cn('h-full rounded-full', pct >= 100 ? 'bg-[#52796F]' : pct >= 50 ? 'bg-[#D4A373]' : 'bg-[#B85D43]')}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 md:justify-end">
                <StatusBadge status={order.status as OrderStatus} />
                <ChevronRight className="size-4 text-[#2C302E]/30 transition-transform group-hover:translate-x-0.5 group-hover:text-[#B85D43]" />
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
