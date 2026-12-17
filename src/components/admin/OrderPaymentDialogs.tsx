'use client';

import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Check, X } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { adminInputClass, adminLabelClass, adminSecondaryButtonClass } from '@/components/admin/formStyles';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { api, normalizeError } from '@/lib/api';
import { toast } from '@/lib/toast';
import { ADMIN_PAYMENT_METHODS, AdminOrderPaymentInput, PAYMENT_METHOD_LABELS } from '@/lib/adminOrders';
import { formatEtb } from '@/lib/money';
import { cn } from '@/lib/utils';
import type { ApiOrder, ApiPaymentProof } from '@/types/orders';

function invalidateOrders(queryClient: ReturnType<typeof useQueryClient>) {
  void queryClient.invalidateQueries({ queryKey: ['admin-orders'] });
  void queryClient.invalidateQueries({ queryKey: ['admin-order'] });
  void queryClient.invalidateQueries({ queryKey: ['experts-workload'] });
}

const errorBox =
  'rounded-2xl bg-[#B85D43]/10 border border-[#B85D43]/20 px-4 py-3 text-xs font-bold text-[#B85D43]';

/** Mount with `key={order.id}` so the amount re-seeds per order. */
export function RecordPaymentDialog({
  order,
  onOpenChange,
}: {
  order: ApiOrder | null;
  onOpenChange: (open: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const [payment, setPayment] = useState<AdminOrderPaymentInput>({
    amount: order?.remaining_amount ?? '',
    method: 'cash',
    note: '',
  });
  const [error, setError] = useState('');
  const remaining = Number(order?.remaining_amount || 0);
  const amount = Number(payment.amount);
  const amountValid = Number.isFinite(amount) && amount > 0 && amount <= remaining;

  const save = useMutation({
    mutationFn: () =>
      api.post<ApiOrder>(`/orders/${order?.id}/record-payment/`, {
        ...payment,
        amount: amount.toFixed(2),
      }),
    onSuccess: () => {
      invalidateOrders(queryClient);
      toast.success('Payment recorded on the order.', 'Payment saved');
      onOpenChange(false);
    },
    onError: (err) => {
      const msg = normalizeError(err);
      setError(msg);
      toast.error(msg, 'Couldn’t record payment');
    },
  });

  const quickAmounts = order
    ? [
        ...(!order.has_minimum_deposit
          ? [{ label: 'Deposit', value: Math.max(0, Number(order.deposit_required) - Number(order.amount_paid)) }]
          : []),
        { label: 'Full balance', value: remaining },
      ].filter((q) => q.value > 0)
    : [];

  return (
    <Dialog open={!!order} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Record payment</DialogTitle>
          <DialogDescription>
            Order #{order?.id} · {formatEtb(remaining)} remaining
          </DialogDescription>
        </DialogHeader>
        {error && <div className={errorBox}>{error}</div>}

        <div className="space-y-2">
          <label className={adminLabelClass} htmlFor="payment-amount">
            Amount received
          </label>
          <div className="relative">
            <input
              id="payment-amount"
              type="number"
              inputMode="decimal"
              min={0}
              step="0.01"
              value={payment.amount}
              onChange={(e) => setPayment((p) => ({ ...p, amount: e.target.value }))}
              className={cn(adminInputClass, 'pr-14 font-mono')}
            />
            <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-xs font-bold text-[#2C302E]/45">
              ETB
            </span>
          </div>
          {quickAmounts.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {quickAmounts.map((q) => (
                <button
                  key={q.label}
                  type="button"
                  onClick={() => setPayment((p) => ({ ...p, amount: q.value.toFixed(2) }))}
                  className="rounded-full border border-[#EFEBE4] px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-[#2C302E]/70 hover:border-[#D4A373]"
                >
                  {q.label} · {formatEtb(q.value)}
                </button>
              ))}
            </div>
          )}
          {payment.amount !== '' && !amountValid && (
            <p className="text-xs font-medium text-[#B85D43]">
              Enter an amount between 0 and {formatEtb(remaining)}.
            </p>
          )}
        </div>

        <div className="space-y-2">
          <label className={adminLabelClass}>Method</label>
          <Select
            value={payment.method}
            onValueChange={(v) => setPayment((p) => ({ ...p, method: v as AdminOrderPaymentInput['method'] }))}
          >
            <SelectTrigger aria-label="Payment method">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {ADMIN_PAYMENT_METHODS.map((m) => (
                <SelectItem key={m} value={m}>
                  {PAYMENT_METHOD_LABELS[m]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <label className={adminLabelClass} htmlFor="payment-note">
            Reference / note
          </label>
          <input
            id="payment-note"
            value={payment.note}
            onChange={(e) => setPayment((p) => ({ ...p, note: e.target.value }))}
            placeholder="e.g. CBE ref 109283"
            className={adminInputClass}
          />
        </div>

        <DialogFooter>
          <button type="button" className={adminSecondaryButtonClass} onClick={() => onOpenChange(false)}>
            Cancel
          </button>
          <button
            type="button"
            disabled={save.isPending || !amountValid}
            onClick={() => {
              setError('');
              save.mutate();
            }}
            className="inline-flex items-center justify-center gap-2 rounded-full bg-[#52796F] px-6 py-3.5 text-[10px] font-bold uppercase tracking-widest text-white transition-colors hover:bg-[#43645c] disabled:opacity-50"
          >
            {save.isPending ? (
              <LoadingSpinner size="sm" className="text-white" />
            ) : (
              <Check className="size-4" />
            )}
            {save.isPending ? 'Saving…' : 'Record payment'}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function ReviewProofDialog({
  target,
  onOpenChange,
}: {
  target: { order: ApiOrder; proof: ApiPaymentProof } | null;
  onOpenChange: (open: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const [adminNote, setAdminNote] = useState('');
  const [error, setError] = useState('');

  const review = useMutation({
    mutationFn: (approve: boolean) =>
      api.post(`/orders/payment-proofs/${target?.proof.id}/review/`, { approve, admin_note: adminNote }),
    onSuccess: (_data, approve) => {
      invalidateOrders(queryClient);
      toast.success(
        approve ? 'Payment proof approved.' : 'Payment proof rejected.',
        approve ? 'Approved' : 'Rejected'
      );
      onOpenChange(false);
    },
    onError: (err) => {
      const msg = normalizeError(err);
      setError(msg);
      toast.error(msg, 'Review failed');
    },
  });

  const proof = target?.proof;
  return (
    <Dialog open={!!target} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Verify payment receipt</DialogTitle>
          <DialogDescription>
            Order #{target?.order.id} · Proof #{proof?.id}
          </DialogDescription>
        </DialogHeader>
        {error && <div className={errorBox}>{error}</div>}

        <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-[#2C302E]/10 bg-[#EFEBE4]">
          {proof?.image ? (
            <a href={proof.image} target="_blank" rel="noreferrer" title="Open full size">
              {/* Plain img so Cloudinary/staging hosts work without a next/image allowlist. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={proof.image} alt="Customer payment receipt" className="absolute inset-0 h-full w-full object-contain" />
            </a>
          ) : (
            <div className="flex h-full w-full items-center justify-center text-xs font-mono text-[#2C302E]/40">
              No receipt image
            </div>
          )}
        </div>

        <dl className="grid grid-cols-2 gap-3 font-mono text-sm">
          <div className="rounded-2xl bg-[#EFEBE4]/50 px-4 py-3">
            <dt className={adminLabelClass}>Claimed</dt>
            <dd className="mt-1 font-bold text-[#B85D43]">{formatEtb(proof?.amount || 0)}</dd>
          </div>
          <div className="rounded-2xl bg-[#EFEBE4]/50 px-4 py-3">
            <dt className={adminLabelClass}>Kind</dt>
            <dd className="mt-1 font-bold capitalize">{proof?.kind}</dd>
          </div>
        </dl>
        {proof?.customer_note && (
          <div className="rounded-2xl border border-[#EFEBE4] bg-[#EFEBE4]/60 px-4 py-3">
            <p className={adminLabelClass}>Customer note</p>
            <p className="mt-1 whitespace-pre-wrap text-sm font-medium">{proof.customer_note}</p>
          </div>
        )}

        <div className="space-y-2">
          <label className={adminLabelClass} htmlFor="admin-note">
            Admin note (optional)
          </label>
          <input
            id="admin-note"
            value={adminNote}
            onChange={(e) => setAdminNote(e.target.value)}
            placeholder="e.g. Verified CBE-109283"
            className={adminInputClass}
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            disabled={review.isPending}
            onClick={() => review.mutate(false)}
            className="inline-flex items-center justify-center gap-2 rounded-full border border-[#B85D43]/30 py-3.5 text-[10px] font-bold uppercase tracking-widest text-[#B85D43] transition-colors hover:bg-[#B85D43]/10 disabled:opacity-50"
          >
            <X className="size-4" /> Reject
          </button>
          <button
            type="button"
            disabled={review.isPending}
            onClick={() => review.mutate(true)}
            className="inline-flex items-center justify-center gap-2 rounded-full bg-[#52796F] py-3.5 text-[10px] font-bold uppercase tracking-widest text-white transition-colors hover:bg-[#43645c] disabled:opacity-50"
          >
            {review.isPending ? (
              <LoadingSpinner size="sm" className="text-white" />
            ) : (
              <Check className="size-4" />
            )}{' '}
            {review.isPending ? 'Saving…' : 'Approve'}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
