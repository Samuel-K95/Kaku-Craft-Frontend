'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  Banknote,
  Check,
  Eye,
  Mail,
  MapPin,
  MessageSquare,
  Pencil,
  Phone,
  UserPlus,
} from 'lucide-react';
import { AdminBackLink } from '@/components/admin/AdminBackLink';
import { getInitials } from '@/lib/initials';
import { AssignExpertDialog, ExpertOption } from '@/components/admin/AssignExpertDialog';
import { ConfirmDialog } from '@/components/admin/ConfirmDialog';
import { LineProductionChip } from '@/components/admin/LineProductionChip';
import { MarkExpertPaidDialog, MarkPaidTarget } from '@/components/admin/MarkExpertPaidDialog';
import { RecordPaymentDialog, ReviewProofDialog } from '@/components/admin/OrderPaymentDialogs';
import { PayoutStatusBadge } from '@/components/admin/PayoutStatusBadge';
import { StatusBadge } from '@/components/admin/StatusBadge';
import { adminCardClass, adminLabelClass } from '@/components/admin/formStyles';
import { LoadingSpinner, LoadingState } from '@/components/ui/LoadingSpinner';
import { api, normalizeError } from '@/lib/api';
import { toast } from '@/lib/toast';
import {
  CHANNEL_LABELS,
  ORDER_STEPS,
  OrderAction,
  PAYMENT_METHOD_LABELS,
  lineNeedsExpert,
  nextOrderActions,
  orderNumber,
  orderStepIndex,
} from '@/lib/adminOrders';
import { formatDateOnly } from '@/lib/dates';
import { EXPERT_PAYMENT_METHOD_LABELS } from '@/lib/expertPay';
import { formatEtb } from '@/lib/money';
import { cn } from '@/lib/utils';
import type { OrderStatus } from '@/types';
import type {
  ApiExpertWorkload,
  ApiOrder,
  ApiOrderItem,
  ApiPaymentProof,
  ExpertPaymentMethod,
} from '@/types/orders';

const PROOF_STATUS_STYLES: Record<ApiPaymentProof['status'], string> = {
  pending: 'bg-[#D4A373]/20 text-[#9c6a3c]',
  approved: 'bg-[#52796F]/15 text-[#52796F]',
  rejected: 'bg-[#B85D43]/10 text-[#B85D43]',
};

function formatDateTime(iso?: string | null) {
  if (!iso) return '';
  return new Date(iso).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function OrderProgress({ status }: { status: ApiOrder['status'] }) {
  const reached = orderStepIndex(status);
  if (reached < 0) {
    return (
      <div className="rounded-2xl bg-[#2C302E]/5 px-5 py-4 text-sm font-medium text-[#2C302E]/60">
        This order was cancelled.
      </div>
    );
  }
  return (
    <ol className="grid grid-cols-5 gap-2">
      {ORDER_STEPS.map((label, i) => {
        const done = i <= reached;
        const current = i === reached;
        return (
          <li key={label} className="space-y-2">
            <div className={cn('h-1.5 rounded-full', done ? 'bg-[#52796F]' : 'bg-[#EFEBE4]')} />
            <p
              className={cn(
                'text-[9px] font-bold uppercase tracking-widest leading-tight',
                current ? 'text-[#2C302E]' : done ? 'text-[#52796F]' : 'text-[#2C302E]/35'
              )}
            >
              {label}
            </p>
          </li>
        );
      })}
    </ol>
  );
}

function ExpertSlot({
  order,
  item,
  onAssign,
  onMarkPaid,
}: {
  order: ApiOrder;
  item: ApiOrderItem;
  onAssign: () => void;
  onMarkPaid: () => void;
}) {
  const orderLocked = ['delivered', 'completed', 'cancelled'].includes(order.status);
  const payout = item.expert_payout_status;
  const due = payout === 'due';
  const paidOut = payout === 'paid';

  if (!item.assigned_expert) {
    if (orderLocked) {
      return <p className="text-xs font-medium text-[#2C302E]/45">No expert was assigned.</p>;
    }
    return (
      <button
        type="button"
        onClick={onAssign}
        className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-[#B85D43]/40 bg-[#B85D43]/5 px-4 py-3 text-[10px] font-bold uppercase tracking-widest text-[#B85D43] transition-colors hover:bg-[#B85D43]/10"
      >
        <UserPlus className="size-4" /> Assign expert & set pay
      </button>
    );
  }

  const methodLabel =
    item.expert_payment_method && item.expert_payment_method in EXPERT_PAYMENT_METHOD_LABELS
      ? EXPERT_PAYMENT_METHOD_LABELS[item.expert_payment_method as ExpertPaymentMethod]
      : null;

  return (
    <div className="flex flex-col gap-3 rounded-2xl bg-[#EFEBE4]/45 px-4 py-3 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#52796F]/15 font-serif text-sm font-bold text-[#52796F]">
          {getInitials(item.assigned_expert_name)}
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-bold text-[#2C302E]">{item.assigned_expert_name}</p>
          <p className="text-xs text-[#2C302E]/55">
            {paidOut && item.expert_paid_at
              ? `Paid ${formatDateTime(item.expert_paid_at)}${methodLabel ? ` · ${methodLabel}` : ''}`
              : item.queue_position
                ? `Queue #${item.queue_position}`
                : item.production_status === 'completed'
                  ? 'Finished'
                  : 'Waiting for deposit'}
            {!paidOut &&
              item.estimated_ready_at &&
              ` · ready ~${formatDateOnly(item.estimated_ready_at, { month: 'short', day: 'numeric' })}`}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
        <div className="text-left sm:text-right">
          <p className="font-mono text-sm font-bold text-[#2C302E]">
            {item.expert_fee != null ? formatEtb(item.expert_fee) : '—'}
          </p>
          {payout && <PayoutStatusBadge status={payout} className="mt-0.5" />}
        </div>
        {due && (
          <button
            type="button"
            onClick={onMarkPaid}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#52796F] px-3 py-2 text-[10px] font-bold uppercase tracking-widest text-white hover:bg-[#43645c]"
          >
            <Banknote className="size-3" /> Mark paid
          </button>
        )}
        {!paidOut && !orderLocked && (
          <button
            type="button"
            onClick={onAssign}
            aria-label="Change expert or pay"
            className="inline-flex items-center gap-1.5 rounded-full border border-[#2C302E]/10 bg-[#FDFBF7] px-3 py-2 text-[10px] font-bold uppercase tracking-widest hover:border-[#D4A373]"
          >
            <Pencil className="size-3" /> Edit
          </button>
        )}
        {paidOut && (
          <Link
            href="/admin/expert-pay?status=paid"
            className="inline-flex items-center gap-1.5 rounded-full border border-[#2C302E]/10 bg-[#FDFBF7] px-3 py-2 text-[10px] font-bold uppercase tracking-widest hover:border-[#D4A373]"
          >
            Undo on Expert Pay
          </Link>
        )}
      </div>
    </div>
  );
}

export default function AdminOrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const [assignItem, setAssignItem] = useState<ApiOrderItem | null>(null);
  const [markPaidTarget, setMarkPaidTarget] = useState<MarkPaidTarget | null>(null);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [reviewProof, setReviewProof] = useState<ApiPaymentProof | null>(null);
  const [confirmAction, setConfirmAction] = useState<OrderAction | null>(null);
  const [actionError, setActionError] = useState('');

  const { data: order, isLoading, isError, error } = useQuery({
    queryKey: ['admin-order', id],
    queryFn: () => api.get<ApiOrder>(`/orders/${id}/`),
  });
  const { data: experts = [] } = useQuery({
    queryKey: ['admin-experts'],
    queryFn: () => api.get<ExpertOption[]>('/users/manage/?role=expert'),
  });
  const { data: workload = [] } = useQuery({
    queryKey: ['experts-workload'],
    queryFn: () => api.get<ApiExpertWorkload[]>('/orders/experts/workload/'),
    staleTime: 30 * 1000,
  });
  const workloadById = useMemo(() => new Map(workload.map((w) => [w.expert_id, w])), [workload]);

  const statusMutation = useMutation({
    mutationFn: (status: string) => api.post(`/orders/${id}/status/`, { status }),
    onSuccess: () => {
      setActionError('');
      void queryClient.invalidateQueries({ queryKey: ['admin-order', id] });
      void queryClient.invalidateQueries({ queryKey: ['admin-orders'] });
      void queryClient.invalidateQueries({ queryKey: ['experts-workload'] });
      toast.success('Order status updated.', 'Updated');
    },
    onError: (err) => {
      const msg = normalizeError(err);
      setActionError(msg);
      toast.error(msg, 'Status update failed');
    },
  });

  const runAction = (action: OrderAction) => {
    if (action.confirm) setConfirmAction(action);
    else statusMutation.mutate(action.status);
  };

  if (isLoading) {
    return <LoadingState label="Loading order" />;
  }
  if (isError || !order) {
    return (
      <div>
        <AdminBackLink href="/admin/orders">Back to orders</AdminBackLink>
        <p className="text-sm font-medium text-[#B85D43]">{normalizeError(error) || 'Order not found.'}</p>
      </div>
    );
  }

  const actions = nextOrderActions(order);
  const pendingProof = order.payment_proofs?.find((p) => p.status === 'pending') ?? null;
  const total = Number(order.total_price || 0);
  const paid = Number(order.amount_paid || 0);
  const paidPct = total > 0 ? Math.min(100, Math.round((paid / total) * 100)) : 0;
  const depositPct = total > 0 ? Math.min(100, (Number(order.deposit_required) / total) * 100) : 50;
  const unassigned = order.items.filter((item) => lineNeedsExpert(order, item)).length;
  const dueItems = order.items.filter((item) => item.expert_payout_status === 'due');
  const dueTotal = dueItems.reduce((sum, item) => sum + Number(item.expert_fee || 0), 0);
  const expertCost = order.items.reduce((sum, item) => sum + Number(item.expert_fee || 0), 0);
  const canRecordPayment = order.status !== 'cancelled' && Number(order.remaining_amount) > 0;

  return (
    <div>
      <AdminBackLink href="/admin/orders">Back to orders</AdminBackLink>

      <div className="mb-8 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center rounded-full border border-[#EFEBE4] bg-[#EFEBE4]/80 px-4 py-1.5 text-[10px] font-bold uppercase tracking-[0.3em] text-[#D4A373]">
              Order
            </span>
            <StatusBadge status={order.status as OrderStatus} />
            {order.channel && order.channel !== 'online' && (
              <span
                title={order.placed_by_name ? `Entered by ${order.placed_by_name}` : undefined}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#D4A373]/15 px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-[#B85D43]"
              >
                <Phone className="size-3" />
                {CHANNEL_LABELS[order.channel]}
              </span>
            )}
          </div>
          <h1 className="font-serif text-3xl text-[#2C302E] sm:text-4xl">{orderNumber(order.id)}</h1>
          <p className="text-sm font-medium text-[#2C302E]/55">
            Placed {formatDateTime(order.created_at)}
            {order.placed_by_name ? ` by ${order.placed_by_name}` : ''}
          </p>
        </div>
        {actions.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {actions.map((action) => (
              <button
                key={action.status}
                type="button"
                disabled={statusMutation.isPending}
                onClick={() => runAction(action)}
                className={cn(
                  'inline-flex items-center gap-2 rounded-full px-5 py-3 text-[10px] font-bold uppercase tracking-widest transition-colors disabled:opacity-50',
                  action.tone === 'danger'
                    ? 'border border-[#B85D43]/25 text-[#B85D43] hover:bg-[#B85D43]/10'
                    : 'bg-[#52796F] text-white hover:bg-[#43645c]'
                )}
              >
                {statusMutation.isPending ? (
                  <LoadingSpinner
                    size="sm"
                    className={action.tone === 'go' ? 'text-white' : undefined}
                  />
                ) : (
                  action.tone === 'go' && <Check className="size-3.5" />
                )}
                {action.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {actionError && (
        <div className="mb-6 rounded-2xl border border-[#B85D43]/20 bg-[#B85D43]/10 px-4 py-3 text-xs font-medium text-[#B85D43]">
          {actionError}
        </div>
      )}

      <div className={cn(adminCardClass, 'mb-6 py-5 sm:py-6')}>
        <OrderProgress status={order.status} />
      </div>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <section className={cn(adminCardClass, 'space-y-5')}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-serif text-2xl text-[#2C302E]">Pieces & experts</h2>
            {unassigned > 0 ? (
              <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-[#B85D43]">
                <AlertCircle className="size-3.5" /> {unassigned} need{unassigned === 1 ? 's' : ''} an expert
              </span>
            ) : expertCost > 0 ? (
              <span className="text-xs font-medium text-[#2C302E]/55">
                Expert pay {formatEtb(expertCost)} · margin {formatEtb(total - expertCost)}
              </span>
            ) : null}
          </div>
          {dueItems.length > 0 && (
            <div className="flex flex-col gap-3 rounded-2xl border border-[#B85D43]/20 bg-[#B85D43]/5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm font-medium text-[#2C302E]">
                <span className="font-bold text-[#B85D43]">
                  {dueItems.length} piece{dueItems.length === 1 ? '' : 's'} due
                </span>{' '}
                · {formatEtb(dueTotal)} owed to experts
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setMarkPaidTarget({
                      itemIds: dueItems.map((i) => i.id),
                      label:
                        dueItems.length === 1
                          ? dueItems[0].product_name
                          : `${dueItems.length} finished pieces on this order`,
                      totalFee: dueTotal,
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#52796F] px-4 py-2 text-[10px] font-bold uppercase tracking-widest text-white hover:bg-[#43645c]"
                >
                  <Banknote className="size-3.5" /> Mark all due paid
                </button>
                <Link
                  href="/admin/expert-pay?status=due"
                  className="inline-flex items-center rounded-full border border-[#2C302E]/10 bg-[#FDFBF7] px-4 py-2 text-[10px] font-bold uppercase tracking-widest hover:border-[#D4A373]"
                >
                  Open Expert Pay
                </Link>
              </div>
            </div>
          )}
          <ul className="divide-y divide-[#EFEBE4]">
            {order.items.map((item) => {
              const onSale = Number(item.discount_percent || 0) > 0 && item.list_price;
              return (
                <li key={item.id} className="space-y-3 py-5 first:pt-0 last:pb-0">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 space-y-1.5">
                      <p className="font-serif text-lg font-bold leading-tight text-[#2C302E]">
                        {item.product_name}
                        {item.size ? <span className="font-sans text-sm font-medium text-[#2C302E]/55"> · {item.size}</span> : null}
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <LineProductionChip item={item} />
                        <span className="text-xs font-medium text-[#2C302E]/55">Qty {item.quantity}</span>
                        {onSale && (
                          <span className="text-[10px] font-bold uppercase tracking-widest text-[#B85D43]">
                            Sale −{Number(item.discount_percent)}%
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="shrink-0 text-left sm:text-right">
                      <p className="font-mono text-base font-bold">{formatEtb(item.line_total)}</p>
                      {onSale && (
                        <p className="font-mono text-xs text-[#2C302E]/40 line-through">
                          {formatEtb(Number(item.list_price) * item.quantity)}
                        </p>
                      )}
                    </div>
                  </div>
                  <ExpertSlot
                    order={order}
                    item={item}
                    onAssign={() => setAssignItem(item)}
                    onMarkPaid={() =>
                      setMarkPaidTarget({
                        itemIds: [item.id],
                        label: item.product_name,
                        totalFee: Number(item.expert_fee || 0),
                      })
                    }
                  />
                </li>
              );
            })}
          </ul>
        </section>

        <div className="space-y-6">
          <section className={cn(adminCardClass, 'space-y-5')}>
            <h2 className="font-serif text-2xl text-[#2C302E]">Payment</h2>
            <div className="space-y-2">
              <div className="flex items-baseline justify-between font-mono">
                <span className="text-2xl font-bold text-[#52796F]">{formatEtb(paid)}</span>
                <span className="text-sm text-[#2C302E]/55">of {formatEtb(total)}</span>
              </div>
              <div className="relative h-2.5 overflow-hidden rounded-full bg-[#EFEBE4]">
                <div className="h-full rounded-full bg-[#52796F] transition-all" style={{ width: `${paidPct}%` }} />
                {!order.has_minimum_deposit && (
                  <div
                    className="absolute top-0 h-full w-0.5 bg-[#B85D43]"
                    style={{ left: `${depositPct}%` }}
                    title="50% deposit"
                  />
                )}
              </div>
              <p className="text-xs font-medium text-[#2C302E]/55">
                {order.is_fully_paid
                  ? 'Paid in full.'
                  : order.has_minimum_deposit
                    ? `Deposit covered · ${formatEtb(order.remaining_amount)} due on delivery.`
                    : `${formatEtb(Math.max(0, Number(order.deposit_required) - paid))} more needed for the 50% deposit.`}
              </p>
            </div>

            {pendingProof && (
              <button
                type="button"
                onClick={() => setReviewProof(pendingProof)}
                className="flex w-full items-center justify-between gap-3 rounded-2xl bg-[#B85D43] px-4 py-3 text-left text-white transition-colors hover:bg-[#9c4d37]"
              >
                <span>
                  <span className="block text-[10px] font-bold uppercase tracking-widest opacity-80">Receipt to review</span>
                  <span className="font-mono text-sm font-bold">{formatEtb(pendingProof.amount)}</span>
                </span>
                <Eye className="size-4" />
              </button>
            )}
            {canRecordPayment && (
              <button
                type="button"
                onClick={() => setPaymentOpen(true)}
                className="flex w-full items-center justify-center gap-2 rounded-full border border-[#2C302E]/15 px-5 py-3 text-[10px] font-bold uppercase tracking-widest text-[#2C302E] transition-colors hover:border-[#52796F] hover:text-[#52796F]"
              >
                <Banknote className="size-3.5" /> Record payment
              </button>
            )}

            {order.payment_proofs.length > 0 && (
              <div className="space-y-2 border-t border-[#EFEBE4] pt-4">
                <p className={adminLabelClass}>History</p>
                <ul className="space-y-2">
                  {order.payment_proofs.map((proof) => (
                    <li key={proof.id} className="flex items-center justify-between gap-3 text-sm">
                      <div className="min-w-0">
                        <p className="font-mono font-bold">{formatEtb(proof.amount)}</p>
                        <p className="truncate text-xs text-[#2C302E]/50">
                          {PAYMENT_METHOD_LABELS[proof.method ?? 'receipt']} · {formatDateTime(proof.created_at)}
                        </p>
                      </div>
                      <span
                        className={cn(
                          'rounded-full px-2.5 py-1 text-[9px] font-bold uppercase tracking-widest',
                          PROOF_STATUS_STYLES[proof.status]
                        )}
                      >
                        {proof.status}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          <section className={cn(adminCardClass, 'space-y-4')}>
            <h2 className="font-serif text-2xl text-[#2C302E]">Customer</h2>
            {order.customer ? (
              <div className="space-y-2.5 text-sm">
                <p className="font-bold text-[#2C302E]">{order.customer.full_name}</p>
                {order.customer.phone && (
                  <a href={`tel:${order.customer.phone}`} className="flex items-center gap-2 text-[#2C302E]/70 hover:text-[#B85D43]">
                    <Phone className="size-3.5" /> {order.customer.phone}
                  </a>
                )}
                {order.customer.email && (
                  <a href={`mailto:${order.customer.email}`} className="flex items-center gap-2 break-all text-[#2C302E]/70 hover:text-[#B85D43]">
                    <Mail className="size-3.5 shrink-0" /> {order.customer.email}
                  </a>
                )}
              </div>
            ) : (
              <p className="text-sm text-[#2C302E]/50">No customer details.</p>
            )}
            <div className="space-y-2.5 border-t border-[#EFEBE4] pt-4 text-sm">
              <p className="flex items-start gap-2 text-[#2C302E]/75">
                <MapPin className="mt-0.5 size-3.5 shrink-0" />
                <span className="whitespace-pre-wrap">{order.shipping_address || 'Pickup / no address'}</span>
              </p>
              {order.notes && (
                <p className="flex items-start gap-2 text-[#2C302E]/75">
                  <MessageSquare className="mt-0.5 size-3.5 shrink-0" />
                  <span className="whitespace-pre-wrap">{order.notes}</span>
                </p>
              )}
            </div>
          </section>
        </div>
      </div>

      <AssignExpertDialog
        key={assignItem?.id ?? 'none'}
        item={assignItem}
        experts={experts}
        workloadById={workloadById}
        onOpenChange={(open) => !open && setAssignItem(null)}
      />
      <MarkExpertPaidDialog
        key={markPaidTarget?.itemIds.join('-') ?? 'mark-closed'}
        target={markPaidTarget}
        onOpenChange={(open) => !open && setMarkPaidTarget(null)}
      />
      <RecordPaymentDialog
        key={paymentOpen ? `pay-${order.id}` : 'pay-closed'}
        order={paymentOpen ? order : null}
        onOpenChange={setPaymentOpen}
      />
      <ReviewProofDialog
        key={reviewProof?.id ?? 'review-closed'}
        target={reviewProof ? { order, proof: reviewProof } : null}
        onOpenChange={(open) => !open && setReviewProof(null)}
      />
      <ConfirmDialog
        open={!!confirmAction}
        title={confirmAction?.label ?? ''}
        message={confirmAction?.confirm ?? ''}
        confirmLabel={confirmAction?.label}
        onCancel={() => setConfirmAction(null)}
        onConfirm={() => {
          if (confirmAction) statusMutation.mutate(confirmAction.status);
          setConfirmAction(null);
        }}
      />
    </div>
  );
}
