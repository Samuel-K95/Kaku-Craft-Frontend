'use client';

import React, { useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Check, X, Eye } from 'lucide-react';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { StatusBadge } from '@/components/admin/StatusBadge';
import { adminInputClass, adminLabelClass } from '@/components/admin/SlideOverForm';
import { api, normalizeError } from '@/lib/api';
import { ApiExpertWorkload, ApiOrder, ApiOrderItem, ApiPaymentProof } from '@/types/orders';
import { OrderStatus } from '@/types';
import { formatDateOnly } from '@/lib/dates';
import { formatEtb } from '@/lib/money';

function lineProdLabel(status?: string) {
  if (status === 'in_progress') return 'In progress';
  if (status === 'completed') return 'Completed';
  return 'Not started';
}

function LineProdChip({ item }: { item: ApiOrderItem }) {
  const status = item.production_status || 'not_started';
  const styles: Record<string, string> = {
    not_started: 'bg-[#2C302E]/5 text-[#2C302E]/55',
    in_progress: 'bg-[#D4A373]/20 text-[#B85D43]',
    completed: 'bg-[#52796F]/10 text-[#52796F]',
  };
  return (
    <span
      className={`inline-flex px-2.5 py-1 rounded-full text-[9px] font-bold tracking-widest uppercase ${
        styles[status] || styles.not_started
      }`}
    >
      {lineProdLabel(status)}
      {item.queue_position ? ` · #${item.queue_position}` : ''}
    </span>
  );
}

const STATUS_FILTERS: { id: OrderStatus | 'all' | 'cancelled'; label: string }[] = [
  { id: 'all', label: 'All Status' },
  { id: 'pending_payment', label: 'Pending Payment' },
  { id: 'payment_submitted', label: 'Payment Submitted' },
  { id: 'payment_verified', label: 'Verified' },
  { id: 'in_progress', label: 'In Progress' },
  { id: 'delivered', label: 'Delivered' },
  { id: 'completed', label: 'Completed' },
  { id: 'cancelled', label: 'Cancelled' },
];

const TERMINAL = new Set(['completed', 'cancelled']);

export default function AdminOrdersPage() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<OrderStatus | 'all' | 'cancelled'>('all');
  const [reviewProof, setReviewProof] = useState<{ order: ApiOrder; proof: ApiPaymentProof } | null>(null);
  const [adminNote, setAdminNote] = useState('');
  const [reviewLoading, setReviewLoading] = useState(false);
  const [reviewError, setReviewError] = useState('');
  const [actionError, setActionError] = useState('');

  const { data: orders = [], isLoading } = useQuery<ApiOrder[]>({
    queryKey: ['admin-orders'],
    queryFn: () => api.get<ApiOrder[]>('/orders/'),
    staleTime: 15 * 1000,
  });

  const { data: experts = [] } = useQuery({
    queryKey: ['admin-experts'],
    queryFn: () => api.get<{ id: number; full_name: string; role: string }[]>('/users/manage/?role=expert'),
  });

  const { data: workload = [] } = useQuery({
    queryKey: ['experts-workload'],
    queryFn: () => api.get<ApiExpertWorkload[]>('/orders/experts/workload/'),
    staleTime: 30 * 1000,
  });

  const workloadById = useMemo(() => {
    const map = new Map<number, ApiExpertWorkload>();
    for (const row of workload) map.set(row.expert_id, row);
    return map;
  }, [workload]);

  const assignMutation = useMutation({
    mutationFn: (vars: { itemId: number; expertId: number }) =>
      api.post(`/orders/items/${vars.itemId}/assign-expert/`, { expert_id: vars.expertId }),
    onSuccess: () => {
      setActionError('');
      void queryClient.invalidateQueries({ queryKey: ['admin-orders'] });
      void queryClient.invalidateQueries({ queryKey: ['experts-workload'] });
    },
    onError: (err) => setActionError(normalizeError(err)),
  });

  const reviewMutation = useMutation({
    mutationFn: (vars: { proofId: number; approve: boolean; adminNote: string }) =>
      api.post(`/orders/payment-proofs/${vars.proofId}/review/`, {
        approve: vars.approve,
        admin_note: vars.adminNote,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin-orders'] });
      void queryClient.invalidateQueries({ queryKey: ['experts-workload'] });
      setReviewProof(null);
      setAdminNote('');
    },
  });

  const statusMutation = useMutation({
    mutationFn: (vars: { orderId: number; status: string }) =>
      api.post(`/orders/${vars.orderId}/status/`, {
        status: vars.status,
      }),
    onSuccess: () => {
      setActionError('');
      void queryClient.invalidateQueries({ queryKey: ['admin-orders'] });
      void queryClient.invalidateQueries({ queryKey: ['experts-workload'] });
    },
    onError: (err) => setActionError(normalizeError(err)),
  });

  const filtered = orders.filter((o) => {
    if (statusFilter !== 'all' && o.status !== statusFilter) return false;
    return true;
  });

  const handleReviewDecision = async (approve: boolean) => {
    if (!reviewProof) return;
    setReviewLoading(true);
    setReviewError('');

    try {
      await reviewMutation.mutateAsync({
        proofId: reviewProof.proof.id,
        approve,
        adminNote,
      });
    } catch (err) {
      setReviewError(normalizeError(err));
    } finally {
      setReviewLoading(false);
    }
  };

  const handleStatus = (order: ApiOrder, nextStatus: string) => {
    void statusMutation.mutateAsync({ orderId: order.id, status: nextStatus });
  };

  const nextActions = (order: ApiOrder): { label: string; status: string }[] => {
    const actions: { label: string; status: string }[] = [];
    if (order.status === 'payment_verified' && order.has_minimum_deposit) {
      actions.push({ label: 'Start Production', status: 'in_progress' });
    }
    if (order.status === 'in_progress') {
      actions.push({ label: 'Mark Delivered', status: 'delivered' });
    }
    // Backend rejects complete until fully paid; remaining balance is settled via proof.
    if (order.status === 'delivered' && order.is_fully_paid) {
      actions.push({ label: 'Complete Order', status: 'completed' });
    }
    if (
      ['pending_payment', 'payment_submitted', 'payment_verified', 'in_progress'].includes(
        order.status
      )
    ) {
      actions.push({ label: 'Cancel Order', status: 'cancelled' });
    }
    return actions;
  };

  return (
    <div>
      <AdminPageHeader
        title="Orders Desk"
        description="Review customer payment proofs, approve deposits, and track production status."
      />

      {/* Filter Tabs */}
      <div className="space-y-3 mb-6">
        <div className="flex overflow-x-auto pb-1 [&::-webkit-scrollbar]:hidden [scrollbar-width:none]">
          <div className="inline-flex items-center gap-1.5 p-1.5 rounded-full bg-[#EFEBE4]/85 border border-[#EFEBE4] min-w-max">
            {STATUS_FILTERS.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setStatusFilter(s.id)}
                className={`px-4 py-2 rounded-full text-[10px] uppercase tracking-widest font-bold whitespace-nowrap transition-colors ${
                  statusFilter === s.id
                    ? 'bg-[#B85D43] text-white shadow-sm'
                    : 'text-[#2C302E]/70 hover:bg-[#FDFBF7]'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {isLoading && (
        <p className="text-sm text-[#2C302E]/60 animate-pulse mb-4">Syncing live orders...</p>
      )}

      {actionError && (
        <div className="mb-4 rounded-2xl bg-[#B85D43]/10 border border-[#B85D43]/20 px-4 py-3 text-xs font-medium text-[#B85D43]">
          {actionError}
        </div>
      )}

      {/* Orders List */}
      <div className="space-y-4">
        {filtered.length === 0 && (
          <div className="rounded-[28px] border border-[#EFEBE4] bg-[#EFEBE4]/40 p-12 text-center">
            <p className="font-serif text-2xl text-[#2C302E]">No orders in this status.</p>
          </div>
        )}

        {filtered.map((order) => {
          const pendingProof = order.payment_proofs?.find((p) => p.status === 'pending');
          const isTerminal = TERMINAL.has(order.status);
          const actions = nextActions(order);

          return (
            <div
              key={order.id}
              className="rounded-[28px] border border-[#EFEBE4] bg-[#FDFBF7] p-6 sm:p-8 hover:border-[#D4A373]/50 transition-all shadow-sm"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5 pb-5 border-b border-[#EFEBE4]">
                <div>
                  <p className="font-mono text-xs font-bold uppercase tracking-widest text-[#B85D43]">
                    #ORD-KAKU-{order.id}
                  </p>
                  <p className="text-sm font-medium text-[#2C302E]/60 mt-1">
                    {order.shipping_address || 'Customer Order'} ·{' '}
                    {order.created_at ? new Date(order.created_at).toLocaleDateString() : 'Recent'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={order.status as OrderStatus} />
                </div>
              </div>

              {/* Line Items + per-line expert assign */}
              <div className="space-y-3 mb-5">
                {order.items?.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-col gap-2 py-3 border-b border-[#EFEBE4]/60 last:border-0"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm font-medium">
                      <div className="min-w-0 flex flex-wrap items-center gap-2">
                        <span className="font-bold text-[#2C302E]">
                          {item.product_name}
                          {item.size ? ` · ${item.size}` : ''}
                        </span>
                        <span className="text-[#2C302E]/50"> × {item.quantity}</span>
                        <LineProdChip item={item} />
                      </div>
                      <span className="font-mono font-bold shrink-0">
                        {formatEtb(item.line_total || '0')}
                      </span>
                    </div>
                    {!isTerminal && item.production_status !== 'completed' && (
                      <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                        <label className="text-[10px] uppercase tracking-widest font-bold text-[#2C302E]/50">
                          Expert
                        </label>
                        <select
                          className={`${adminInputClass} max-w-md`}
                          value={item.assigned_expert ?? ''}
                          onChange={(e) => {
                            const expertId = Number(e.target.value);
                            if (!expertId) return;
                            assignMutation.mutate({ itemId: item.id, expertId });
                          }}
                        >
                          <option value="">Select expert…</option>
                          {experts.map((ex) => {
                            const load = workloadById.get(ex.id);
                            const clearLabel = load?.projected_clear_date
                              ? ` · clear ~${formatDateOnly(load.projected_clear_date)}`
                              : '';
                            return (
                              <option key={ex.id} value={ex.id}>
                                {ex.full_name}
                                {load ? ` · ${load.open_jobs} in queue${clearLabel}` : ''}
                                {item.assigned_expert === ex.id ? ' (current)' : ''}
                              </option>
                            );
                          })}
                        </select>
                      </div>
                    )}
                    {(item.queue_position || item.estimated_ready_at) && (
                      <p className="text-xs font-medium text-[#52796F]">
                        {item.assigned_expert_name ? `${item.assigned_expert_name} · ` : ''}
                        {item.queue_position ? `Queue #${item.queue_position}` : 'Queued'}
                        {item.estimated_ready_at
                          ? ` · ETA ${formatDateOnly(item.estimated_ready_at)}`
                          : ''}
                        {typeof item.estimated_days_remaining === 'number'
                          ? ` · ~${item.estimated_days_remaining}d left`
                          : ''}
                      </p>
                    )}
                  </div>
                ))}
              </div>

              {/* Financial Metrics */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-5">
                <div className="rounded-2xl bg-[#EFEBE4]/50 border border-[#EFEBE4] p-4">
                  <p className={adminLabelClass}>Total Price</p>
                  <p className="font-mono font-bold text-lg mt-1 text-[#2C302E]">
                    {formatEtb(order.total_price || '0')}
                  </p>
                </div>
                <div className="rounded-2xl bg-[#EFEBE4]/50 border border-[#EFEBE4] p-4">
                  <p className={adminLabelClass}>Amount Paid</p>
                  <p className="font-mono font-bold text-lg mt-1 text-[#52796F]">
                    {formatEtb(order.amount_paid || '0')}
                  </p>
                </div>
                <div className="rounded-2xl bg-[#EFEBE4]/50 border border-[#EFEBE4] p-4">
                  <p className={adminLabelClass}>Remaining Balance</p>
                  <p className="font-mono font-bold text-lg mt-1 text-[#B85D43]">
                    {formatEtb(order.remaining_amount || '0')}
                  </p>
                </div>
              </div>

              {/* Actions & Proof Review */}
              <div className="flex flex-wrap items-center gap-3 pt-2">
                {pendingProof && (
                  <button
                    type="button"
                    onClick={() => setReviewProof({ order, proof: pendingProof })}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#B85D43] text-white text-[10px] uppercase tracking-widest font-bold hover:bg-[#9c4d37] transition-colors shadow-sm"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Review Pending Proof ({formatEtb(pendingProof.amount)})
                  </button>
                )}

                {actions.map((action) => (
                  <button
                    key={action.status}
                    type="button"
                    onClick={() => handleStatus(order, action.status)}
                    className={`px-5 py-2.5 rounded-full text-white text-[10px] uppercase tracking-widest font-bold transition-colors ${
                      action.status === 'cancelled'
                        ? 'bg-[#B85D43] hover:bg-[#9c4d37]'
                        : 'bg-[#52796F] hover:bg-[#43645c]'
                    }`}
                  >
                    {action.label}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {/* PAYMENT PROOF REVIEW MODAL */}
      {reviewProof && (
        <div className="fixed inset-0 bg-[#2C302E]/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#FDFBF7] rounded-[32px] max-w-lg w-full p-8 border border-[#EFEBE4] shadow-2xl space-y-6 animate-in zoom-in-95 duration-300">
            <div className="flex items-center justify-between pb-4 border-b border-[#EFEBE4]">
              <div>
                <h3 className="font-serif text-2xl text-[#2C302E]">Verify Payment Receipt</h3>
                <p className="text-xs font-mono text-[#2C302E]/50 mt-1">
                  Order #{reviewProof.order.id} · Proof #{reviewProof.proof.id}
                </p>
              </div>
              <button
                onClick={() => setReviewProof(null)}
                className="p-2 hover:bg-[#EFEBE4] rounded-full transition-colors"
              >
                <X className="w-5 h-5 text-[#2C302E]" />
              </button>
            </div>

            {reviewError && (
              <div className="rounded-2xl bg-[#B85D43]/10 border border-[#B85D43]/20 px-4 py-3 text-xs font-bold text-[#B85D43]">
                {reviewError}
              </div>
            )}

            {/* Receipt Image Display — plain img so staging/Cloudinary hosts work without next/image allowlist gaps */}
            <div className="relative aspect-[4/3] w-full rounded-2xl overflow-hidden bg-[#EFEBE4] border border-[#2C302E]/10">
              {reviewProof.proof.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={reviewProof.proof.image}
                  alt="Customer Payment Receipt"
                  className="absolute inset-0 h-full w-full object-contain"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-xs font-mono text-[#2C302E]/40">
                  No Receipt Image
                </div>
              )}
            </div>

            <div className="space-y-2">
              <div className="flex justify-between font-mono text-sm">
                <span className="text-[#2C302E]/60">Claimed Amount:</span>
                <span className="font-bold text-[#B85D43]">
                  {formatEtb(reviewProof.proof.amount)}
                </span>
              </div>
              <div className="flex justify-between font-mono text-sm">
                <span className="text-[#2C302E]/60">Payment Kind:</span>
                <span className="font-bold capitalize text-[#2C302E]">
                  {reviewProof.proof.kind}
                </span>
              </div>
              {reviewProof.proof.customer_note ? (
                <div className="rounded-2xl bg-[#EFEBE4]/60 border border-[#EFEBE4] px-4 py-3">
                  <p className="text-[10px] uppercase tracking-widest font-bold text-[#2C302E]/50">
                    Customer payment note
                  </p>
                  <p className="text-sm font-medium text-[#2C302E] mt-1 whitespace-pre-wrap">
                    {reviewProof.proof.customer_note}
                  </p>
                </div>
              ) : null}
            </div>

            <div className="space-y-2">
              <label className="text-xs uppercase tracking-widest font-bold text-[#2C302E]/60">
                Admin Note (Optional)
              </label>
              <input
                type="text"
                value={adminNote}
                onChange={(e) => setAdminNote(e.target.value)}
                placeholder="e.g. Verified transaction reference CBE-109283"
                className="w-full bg-[#EFEBE4]/50 border border-[#EFEBE4] rounded-2xl px-5 py-3 text-sm outline-none focus:border-[#B85D43]/40"
              />
            </div>

            {/* Decision Buttons */}
            <div className="flex gap-4 pt-2">
              <button
                type="button"
                disabled={reviewLoading}
                onClick={() => handleReviewDecision(true)}
                className="flex-1 inline-flex items-center justify-center gap-2 bg-[#52796F] text-white py-4 rounded-full font-bold text-xs uppercase tracking-widest hover:bg-[#43645c] transition-colors disabled:opacity-50"
              >
                <Check className="w-4 h-4" />
                {reviewLoading ? 'Processing...' : 'Approve Proof'}
              </button>
              <button
                type="button"
                disabled={reviewLoading}
                onClick={() => handleReviewDecision(false)}
                className="flex-1 inline-flex items-center justify-center gap-2 bg-[#B85D43] text-white py-4 rounded-full font-bold text-xs uppercase tracking-widest hover:bg-[#9c4d37] transition-colors disabled:opacity-50"
              >
                <X className="w-4 h-4" />
                Reject Proof
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
