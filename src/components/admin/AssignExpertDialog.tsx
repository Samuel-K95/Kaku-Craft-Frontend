'use client';

import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Check, Lock } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  adminInputClass,
  adminLabelClass,
  adminPrimaryButtonClass,
  adminSecondaryButtonClass,
} from '@/components/admin/formStyles';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { api, normalizeError } from '@/lib/api';
import { toast } from '@/lib/toast';
import { formatDateOnly } from '@/lib/dates';
import { invalidateExpertPay } from '@/lib/expertPay';
import { formatEtb } from '@/lib/money';
import { cn } from '@/lib/utils';
import type { ApiExpertWorkload, ApiOrderItem } from '@/types/orders';

export interface ExpertOption {
  id: number;
  full_name: string;
  profile_picture?: string | null;
}

interface AssignExpertDialogProps {
  item: ApiOrderItem | null;
  experts: ExpertOption[];
  workloadById: Map<number, ApiExpertWorkload>;
  onOpenChange: (open: boolean) => void;
}

/** Mount with `key={item.id}` so the form re-seeds for each line. */
export function AssignExpertDialog({ item, experts, workloadById, onOpenChange }: AssignExpertDialogProps) {
  const queryClient = useQueryClient();
  const [expertId, setExpertId] = useState<number | null>(item?.assigned_expert ?? null);
  const [fee, setFee] = useState(item?.expert_fee ? String(Number(item.expert_fee)) : '');
  const [error, setError] = useState('');

  const paid = item?.expert_payout_status === 'paid';
  const changingExpert = !!item && expertId !== null && expertId !== item.assigned_expert;
  const feeValue = Number(fee);
  const feeValid = fee.trim() !== '' && Number.isFinite(feeValue) && feeValue >= 0;
  const feeChanged = !!item && feeValid && Number(item.expert_fee ?? NaN) !== feeValue;
  const lineTotal = Number(item?.line_total || 0);
  const share = feeValid && lineTotal > 0 ? Math.round((feeValue / lineTotal) * 100) : null;

  const save = useMutation({
    mutationFn: async () => {
      if (!item || expertId === null) throw new Error('Choose an expert.');
      if (!feeValid) throw new Error('Enter what this expert will be paid for the piece.');
      if (changingExpert || !item.assigned_expert) {
        return api.post(`/orders/items/${item.id}/assign-expert/`, {
          expert_id: expertId,
          expert_fee: feeValue.toFixed(2),
        });
      }
      if (feeChanged) {
        return api.patch(`/orders/items/${item.id}/expert-fee/`, { expert_fee: feeValue.toFixed(2) });
      }
      return null;
    },
    onSuccess: () => {
      invalidateExpertPay(queryClient);
      void queryClient.invalidateQueries({ queryKey: ['experts-workload'] });
      toast.success('Expert assignment saved.', 'Assigned');
      onOpenChange(false);
    },
    onError: (err) => {
      const msg = normalizeError(err);
      setError(msg);
      toast.error(msg, 'Couldn’t assign expert');
    },
  });

  const canSave = expertId !== null && feeValid && (changingExpert || !item?.assigned_expert || feeChanged);

  return (
    <Dialog open={!!item} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{item?.assigned_expert ? 'Expert & pay' : 'Assign an expert'}</DialogTitle>
          <DialogDescription>
            {item?.product_name}
            {item?.size ? ` · ${item.size}` : ''} × {item?.quantity} · {formatEtb(item?.line_total || 0)}
          </DialogDescription>
        </DialogHeader>

        {error && (
          <div className="rounded-2xl bg-[#B85D43]/10 border border-[#B85D43]/20 px-4 py-3 text-xs font-bold text-[#B85D43]">
            {error}
          </div>
        )}

        <div className="space-y-2">
          <p className={adminLabelClass}>Who makes it</p>
          {experts.length === 0 ? (
            <p className="text-sm text-[#2C302E]/55">
              No expert accounts yet. Promote a user to Expert on the Users page first.
            </p>
          ) : (
            <div role="radiogroup" aria-label="Expert" className="grid gap-2 max-h-64 overflow-y-auto pr-1">
              {experts.map((ex) => {
                const load = workloadById.get(ex.id);
                const selected = expertId === ex.id;
                const current = item?.assigned_expert === ex.id;
                return (
                  <button
                    key={ex.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    disabled={paid}
                    onClick={() => {
                      setExpertId(ex.id);
                      setError('');
                    }}
                    className={cn(
                      'flex items-center gap-3 rounded-2xl border px-4 py-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-60',
                      selected
                        ? 'border-[#B85D43] bg-[#B85D43]/5'
                        : 'border-[#EFEBE4] hover:border-[#D4A373] hover:bg-[#EFEBE4]/40'
                    )}
                  >
                    <span
                      className={cn(
                        'flex size-10 shrink-0 items-center justify-center rounded-full font-serif text-base font-bold',
                        selected ? 'bg-[#B85D43] text-white' : 'bg-[#52796F]/15 text-[#52796F]'
                      )}
                    >
                      {ex.full_name.charAt(0).toUpperCase()}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="truncate text-sm font-bold text-[#2C302E]">{ex.full_name}</span>
                        {current && (
                          <span className="rounded-full bg-[#EFEBE4] px-2 py-0.5 text-[9px] font-bold uppercase tracking-widest text-[#2C302E]/60">
                            Current
                          </span>
                        )}
                      </span>
                      <span className="block text-xs text-[#2C302E]/55">
                        {load
                          ? `${load.open_jobs} open job${load.open_jobs === 1 ? '' : 's'}${
                              load.projected_clear_date
                                ? ` · free around ${formatDateOnly(load.projected_clear_date, { month: 'short', day: 'numeric' })}`
                                : ''
                            }`
                          : 'Free now'}
                      </span>
                    </span>
                    {selected && <Check className="size-4 shrink-0 text-[#B85D43]" />}
                  </button>
                );
              })}
            </div>
          )}
          {changingExpert && item?.assigned_expert && item.expert_started_at && (
            <p className="flex items-start gap-2 rounded-2xl bg-[#D4A373]/15 px-3 py-2.5 text-xs font-medium text-[#2C302E]/75">
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-[#B85D43]" />
              {item.assigned_expert_name} already started this piece. Switching resets its progress and queue spot.
            </p>
          )}
        </div>

        <div className="space-y-2">
          <label className={adminLabelClass} htmlFor="expert-fee">
            Expert pay for this piece
          </label>
          <div className="relative">
            <input
              id="expert-fee"
              type="number"
              inputMode="decimal"
              min={0}
              step="0.01"
              disabled={paid}
              value={fee}
              onChange={(e) => {
                setFee(e.target.value);
                setError('');
              }}
              placeholder="0.00"
              className={cn(adminInputClass, 'pr-14 font-mono disabled:opacity-60')}
            />
            <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-xs font-bold text-[#2C302E]/45">
              ETB
            </span>
          </div>
          {paid ? (
            <p className="flex items-center gap-1.5 text-xs font-medium text-[#52796F]">
              <Lock className="size-3.5" /> Already paid. Undo the payment on Expert Pay to change it.
            </p>
          ) : (
            <p className="text-xs text-[#2C302E]/50">
              Paid once the piece is finished.
              {share !== null && ` That's ${share}% of the line total.`}
            </p>
          )}
        </div>

        <DialogFooter>
          <button type="button" className={adminSecondaryButtonClass} onClick={() => onOpenChange(false)}>
            Cancel
          </button>
          <button
            type="button"
            className={adminPrimaryButtonClass}
            disabled={!canSave || save.isPending || paid}
            onClick={() => {
              setError('');
              save.mutate();
            }}
          >
            {save.isPending && <LoadingSpinner size="sm" className="text-white" />}
            {save.isPending
              ? 'Saving…'
              : item?.assigned_expert && !changingExpert
                ? 'Save pay'
                : 'Assign'}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
