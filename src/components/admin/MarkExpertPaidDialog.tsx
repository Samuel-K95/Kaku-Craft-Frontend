'use client';

import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Banknote } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  adminInputClass,
  adminLabelClass,
  adminPrimaryButtonClass,
  adminSecondaryButtonClass,
} from '@/components/admin/formStyles';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { api, normalizeError } from '@/lib/api';
import { toast } from '@/lib/toast';
import {
  EXPERT_PAYMENT_METHOD_LABELS,
  EXPERT_PAYMENT_METHODS,
  invalidateExpertPay,
} from '@/lib/expertPay';
import { formatEtb } from '@/lib/money';
import type { ExpertPaymentMethod } from '@/types/orders';

export type MarkPaidTarget = {
  itemIds: number[];
  /** Display label for the dialog body (product name or “N pieces”). */
  label: string;
  totalFee: number;
};

/** Mount with a stable `key` so method/note re-seed when the selection changes. */
export function MarkExpertPaidDialog({
  target,
  onOpenChange,
}: {
  target: MarkPaidTarget | null;
  onOpenChange: (open: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const [method, setMethod] = useState<ExpertPaymentMethod>('cash');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  const save = useMutation({
    mutationFn: () =>
      api.post('/orders/expert-payouts/mark-paid/', {
        item_ids: target!.itemIds,
        method,
        note: note.trim(),
      }),
    onSuccess: () => {
      invalidateExpertPay(queryClient);
      toast.success('Expert payout marked paid.', 'Paid');
      onOpenChange(false);
    },
    onError: (err) => {
      const msg = normalizeError(err);
      setError(msg);
      toast.error(msg, 'Couldn’t mark paid');
    },
  });

  const count = target?.itemIds.length ?? 0;

  return (
    <Dialog open={!!target} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Mark expert paid</DialogTitle>
          <DialogDescription>
            {target?.label}
            {count > 1 ? ` · ${count} pieces` : ''} · {formatEtb(target?.totalFee ?? 0)}
          </DialogDescription>
        </DialogHeader>

        {error && (
          <div className="rounded-2xl border border-[#B85D43]/20 bg-[#B85D43]/10 px-4 py-3 text-xs font-bold text-[#B85D43]">
            {error}
          </div>
        )}

        <div className="space-y-2">
          <label className={adminLabelClass}>How you paid</label>
          <Select value={method} onValueChange={(v) => setMethod(v as ExpertPaymentMethod)}>
            <SelectTrigger aria-label="Expert payment method">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {EXPERT_PAYMENT_METHODS.map((m) => (
                <SelectItem key={m} value={m}>
                  {EXPERT_PAYMENT_METHOD_LABELS[m]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <label className={adminLabelClass} htmlFor="expert-pay-note">
            Reference / note
          </label>
          <input
            id="expert-pay-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="e.g. telebirr 109283"
            className={adminInputClass}
          />
        </div>

        <DialogFooter>
          <button type="button" className={adminSecondaryButtonClass} onClick={() => onOpenChange(false)}>
            Cancel
          </button>
          <button
            type="button"
            className={adminPrimaryButtonClass}
            disabled={save.isPending || !target}
            onClick={() => {
              setError('');
              save.mutate();
            }}
          >
            {save.isPending ? (
              <LoadingSpinner size="sm" className="text-white" />
            ) : (
              <Banknote className="size-4" />
            )}
            {save.isPending ? 'Saving…' : 'Mark paid'}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
