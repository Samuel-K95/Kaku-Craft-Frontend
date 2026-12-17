'use client';

import React, { Suspense, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Banknote, RotateCcw } from 'lucide-react';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { ConfirmDialog } from '@/components/admin/ConfirmDialog';
import { MarkExpertPaidDialog, MarkPaidTarget } from '@/components/admin/MarkExpertPaidDialog';
import { PayoutStatusBadge } from '@/components/admin/PayoutStatusBadge';
import { adminCardClass } from '@/components/admin/formStyles';
import { Checkbox } from '@/components/ui/checkbox';
import { LoadingState } from '@/components/ui/LoadingSpinner';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { api, normalizeError } from '@/lib/api';
import { orderNumber } from '@/lib/adminOrders';
import { toast } from '@/lib/toast';
import {
  EXPERT_PAYMENT_METHOD_LABELS,
  PAYOUT_STATUS_LABELS,
  invalidateExpertPay,
} from '@/lib/expertPay';
import { formatEtb } from '@/lib/money';
import { cn } from '@/lib/utils';
import type {
  ApiPayoutLedger,
  ExpertPaymentMethod,
  ExpertPayoutStatus,
} from '@/types/orders';

type StatusFilter = 'all' | ExpertPayoutStatus;

const STATUS_TABS: StatusFilter[] = ['all', 'due', 'pending', 'paid', 'unset'];

function formatDateTime(iso?: string | null) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export default function AdminExpertPayPage() {
  return (
    <Suspense fallback={<LoadingState label="Loading ledger" />}>
      <ExpertPayLedger />
    </Suspense>
  );
}

function ExpertPayLedger() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();

  const statusParam = searchParams.get('status');
  const status: StatusFilter =
    statusParam && STATUS_TABS.includes(statusParam as StatusFilter)
      ? (statusParam as StatusFilter)
      : 'all';
  const expertIdParam = searchParams.get('expert_id');
  const expertId = expertIdParam && /^\d+$/.test(expertIdParam) ? expertIdParam : 'all';

  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [markPaidTarget, setMarkPaidTarget] = useState<MarkPaidTarget | null>(null);
  const [undoIds, setUndoIds] = useState<number[] | null>(null);
  const [actionError, setActionError] = useState('');

  const setFilters = (next: { status?: StatusFilter; expertId?: string }) => {
    const params = new URLSearchParams();
    const s = next.status ?? status;
    const e = next.expertId ?? expertId;
    if (s !== 'all') params.set('status', s);
    if (e !== 'all') params.set('expert_id', e);
    const q = params.toString();
    router.replace(q ? `/admin/expert-pay?${q}` : '/admin/expert-pay', { scroll: false });
    setSelected(new Set());
  };

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['expert-payouts', status, expertId],
    queryFn: () => {
      const q = new URLSearchParams();
      if (status !== 'all') q.set('status', status);
      if (expertId !== 'all') q.set('expert_id', expertId);
      const qs = q.toString();
      return api.get<ApiPayoutLedger>(`/orders/expert-payouts/${qs ? `?${qs}` : ''}`);
    },
  });

  const summary = data?.summary;
  const rows = data?.results ?? [];
  const experts = data?.experts ?? [];

  const dueSelectable = useMemo(
    () => rows.filter((r) => r.expert_payout_status === 'due').map((r) => r.id),
    [rows]
  );
  const selectedDue = useMemo(
    () => [...selected].filter((id) => dueSelectable.includes(id)),
    [selected, dueSelectable]
  );
  const selectedFee = useMemo(
    () =>
      rows
        .filter((r) => selectedDue.includes(r.id))
        .reduce((sum, r) => sum + Number(r.expert_fee || 0), 0),
    [rows, selectedDue]
  );

  const allDueChecked =
    dueSelectable.length > 0 && dueSelectable.every((id) => selected.has(id));
  const someDueChecked = dueSelectable.some((id) => selected.has(id));

  const undo = useMutation({
    mutationFn: (itemIds: number[]) =>
      api.post('/orders/expert-payouts/mark-unpaid/', { item_ids: itemIds }),
    onSuccess: () => {
      invalidateExpertPay(queryClient);
      setUndoIds(null);
      setSelected(new Set());
      toast.info('Payout marked unpaid again.', 'Undone');
    },
    onError: (err) => {
      const msg = normalizeError(err);
      setActionError(msg);
      toast.error(msg, 'Couldn’t undo payout');
    },
  });

  const toggleRow = (id: number, checked: boolean) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  return (
    <div>
      <AdminPageHeader
        title="Expert Pay"
        description="Set fees when you assign a piece. Once the expert finishes, mark the payout here."
        actions={
          selectedDue.length > 0 ? (
            <button
              type="button"
              onClick={() =>
                setMarkPaidTarget({
                  itemIds: selectedDue,
                  label:
                    selectedDue.length === 1
                      ? rows.find((r) => r.id === selectedDue[0])?.product_name || '1 piece'
                      : `${selectedDue.length} selected pieces`,
                  totalFee: selectedFee,
                })
              }
              className="inline-flex items-center gap-2 rounded-full bg-[#52796F] px-5 py-3 text-[10px] font-bold uppercase tracking-widest text-white hover:bg-[#43645c]"
            >
              <Banknote className="size-3.5" />
              Mark {selectedDue.length} paid · {formatEtb(selectedFee)}
            </button>
          ) : undefined
        }
      />

      {(actionError || isError) && (
        <div className="mb-4 rounded-2xl border border-[#B85D43]/20 bg-[#B85D43]/10 px-4 py-3 text-xs font-medium text-[#B85D43]">
          {actionError || normalizeError(error)}
        </div>
      )}

      <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
        {[
          {
            label: 'Due now',
            value: formatEtb(summary?.due_total ?? 0),
            hint: `${summary?.due_count ?? 0} piece${(summary?.due_count ?? 0) === 1 ? '' : 's'}`,
            accent: 'text-[#B85D43]',
          },
          {
            label: 'In production',
            value: formatEtb(summary?.pending_total ?? 0),
            hint: `${summary?.pending_count ?? 0} upcoming`,
            accent: 'text-[#9c6a3c]',
          },
          {
            label: 'Already paid',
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

      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex flex-wrap items-center gap-1.5 rounded-full border border-[#EFEBE4] bg-[#EFEBE4]/85 p-1.5">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilters({ status: tab })}
              className={cn(
                'rounded-full px-4 py-2 text-[10px] font-bold uppercase tracking-widest transition-colors',
                status === tab
                  ? 'bg-[#B85D43] text-white shadow-sm'
                  : 'text-[#2C302E]/70 hover:bg-[#FDFBF7]'
              )}
            >
              {tab === 'all' ? 'All' : PAYOUT_STATUS_LABELS[tab]}
            </button>
          ))}
        </div>
        <Select value={expertId} onValueChange={(v) => setFilters({ expertId: v })}>
          <SelectTrigger variant="pill" aria-label="Filter by expert" className="min-w-[180px]">
            <SelectValue placeholder="All experts" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All experts</SelectItem>
            {experts.map((ex) => (
              <SelectItem key={ex.expert_id} value={String(ex.expert_id)}>
                {ex.expert_name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className={cn(adminCardClass, 'overflow-hidden p-0')}>
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-[#EFEBE4] text-[10px] uppercase tracking-widest font-bold text-[#2C302E]/50">
                <th className="px-5 py-4 w-12">
                  <Checkbox
                    checked={
                      allDueChecked ? true : someDueChecked ? 'indeterminate' : false
                    }
                    disabled={dueSelectable.length === 0}
                    onCheckedChange={(checked) => {
                      if (checked) setSelected(new Set(dueSelectable));
                      else setSelected(new Set());
                    }}
                    aria-label="Select all due"
                  />
                </th>
                <th className="px-4 py-4">Piece</th>
                <th className="px-4 py-4 hidden md:table-cell">Expert</th>
                <th className="px-4 py-4">Fee</th>
                <th className="px-4 py-4">Status</th>
                <th className="px-4 py-4 hidden lg:table-cell">When</th>
                <th className="px-5 py-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {isLoading && (
                <tr>
                  <td colSpan={7}>
                    <LoadingState label="Loading ledger" className="py-10" />
                  </td>
                </tr>
              )}
              {!isLoading && rows.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-6 py-10 text-sm text-[#2C302E]/50 text-center">
                    No payouts match these filters.
                  </td>
                </tr>
              )}
              {rows.map((row) => {
                const due = row.expert_payout_status === 'due';
                const paid = row.expert_payout_status === 'paid';
                const method =
                  row.expert_payment_method &&
                  row.expert_payment_method in EXPERT_PAYMENT_METHOD_LABELS
                    ? EXPERT_PAYMENT_METHOD_LABELS[row.expert_payment_method as ExpertPaymentMethod]
                    : null;
                return (
                  <tr
                    key={row.id}
                    className="border-b border-[#EFEBE4]/70 last:border-0 hover:bg-[#EFEBE4]/30"
                  >
                    <td className="px-5 py-4">
                      <Checkbox
                        checked={selected.has(row.id)}
                        disabled={!due}
                        onCheckedChange={(checked) => toggleRow(row.id, !!checked)}
                        aria-label={`Select ${row.product_name}`}
                      />
                    </td>
                    <td className="px-4 py-4">
                      <Link
                        href={`/admin/orders/${row.order_id}`}
                        className="block min-w-0 group"
                      >
                        <p className="font-serif text-base font-bold text-[#2C302E] group-hover:text-[#B85D43] transition-colors truncate">
                          {row.product_name}
                          {row.size ? ` · ${row.size}` : ''}
                        </p>
                        <p className="text-[10px] font-mono uppercase tracking-widest text-[#2C302E]/45">
                          {orderNumber(row.order_id)} · qty {row.quantity}
                        </p>
                      </Link>
                    </td>
                    <td className="px-4 py-4 hidden md:table-cell text-sm font-medium text-[#2C302E]/75">
                      {row.expert_name || '—'}
                    </td>
                    <td className="px-4 py-4 font-mono text-sm font-bold">
                      {row.expert_fee != null ? formatEtb(row.expert_fee) : '—'}
                    </td>
                    <td className="px-4 py-4">
                      <PayoutStatusBadge status={row.expert_payout_status} />
                    </td>
                    <td className="px-4 py-4 hidden lg:table-cell text-xs text-[#2C302E]/55">
                      {paid
                        ? `Paid ${formatDateTime(row.expert_paid_at)}${method ? ` · ${method}` : ''}`
                        : row.expert_completed_at
                          ? `Finished ${formatDateTime(row.expert_completed_at)}`
                          : row.assigned_at
                            ? `Assigned ${formatDateTime(row.assigned_at)}`
                            : '—'}
                    </td>
                    <td className="px-5 py-4 text-right">
                      {due && (
                        <button
                          type="button"
                          onClick={() =>
                            setMarkPaidTarget({
                              itemIds: [row.id],
                              label: row.product_name,
                              totalFee: Number(row.expert_fee || 0),
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-full bg-[#52796F] px-3 py-2 text-[10px] font-bold uppercase tracking-widest text-white hover:bg-[#43645c]"
                        >
                          <Banknote className="size-3" /> Pay
                        </button>
                      )}
                      {paid && (
                        <button
                          type="button"
                          onClick={() => {
                            setActionError('');
                            setUndoIds([row.id]);
                          }}
                          className="inline-flex items-center gap-1 rounded-full border border-[#2C302E]/10 px-3 py-2 text-[10px] font-bold uppercase tracking-widest hover:bg-[#EFEBE4]"
                        >
                          <RotateCcw className="size-3" /> Undo
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <MarkExpertPaidDialog
        key={markPaidTarget?.itemIds.join('-') ?? 'mark-closed'}
        target={markPaidTarget}
        onOpenChange={(open) => {
          if (!open) {
            setMarkPaidTarget(null);
            setSelected(new Set());
          }
        }}
      />
      <ConfirmDialog
        open={!!undoIds}
        title="Undo payout"
        message="Mark this piece unpaid again? The fee stays; you can re-mark it paid later."
        confirmLabel="Mark unpaid"
        onCancel={() => setUndoIds(null)}
        onConfirm={() => {
          if (undoIds) undo.mutate(undoIds);
        }}
      />
    </div>
  );
}
