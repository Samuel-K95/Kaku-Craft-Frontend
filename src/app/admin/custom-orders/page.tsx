'use client';

import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, X, Eye } from 'lucide-react';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { adminInputClass, adminLabelClass } from '@/components/admin/formStyles';
import { LoadingSpinner, LoadingState } from '@/components/ui/LoadingSpinner';
import { api, normalizeError } from '@/lib/api';
import { asArray } from '@/lib/asArray';
import { toast } from '@/lib/toast';
import { ApiCustomOrder, ApiCustomOrderPaymentProof } from '@/types/orders';
import { formatEtb } from '@/lib/money';

const STATUS_FILTERS: { id: string; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'pending_review', label: 'Pending Review' },
  { id: 'approved', label: 'Approved' },
  { id: 'awaiting_payment', label: 'Awaiting Payment' },
  { id: 'payment_submitted', label: 'Payment Submitted' },
  { id: 'in_progress', label: 'In Progress' },
  { id: 'completed', label: 'Completed' },
  { id: 'rejected', label: 'Rejected' },
];

function statusLabel(status: string) {
  return status.replace(/_/g, ' ');
}

export default function AdminCustomOrdersPage() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState('all');
  const [error, setError] = useState('');
  const [quoteDraft, setQuoteDraft] = useState<Record<number, { price: string; note: string }>>({});
  const [reviewProof, setReviewProof] = useState<{
    order: ApiCustomOrder;
    proof: ApiCustomOrderPaymentProof;
  } | null>(null);
  const [adminNote, setAdminNote] = useState('');
  const [reviewLoading, setReviewLoading] = useState(false);
  const [reviewError, setReviewError] = useState('');

  const { data: orders = [], isLoading } = useQuery<ApiCustomOrder[]>({
    queryKey: ['admin-custom-orders', statusFilter],
    queryFn: async () => {
      const qs = statusFilter !== 'all' ? `?status=${statusFilter}` : '';
      return asArray<ApiCustomOrder>(await api.get(`/orders/custom/${qs}`));
    },
    staleTime: 15 * 1000,
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['admin-custom-orders'] });
    void queryClient.invalidateQueries({ queryKey: ['admin-analytics'] });
  };

  const decisionMutation = useMutation({
    mutationFn: (vars: {
      id: number;
      approve: boolean;
      quoted_price?: number;
      admin_note?: string;
    }) =>
      api.post(`/orders/custom/${vars.id}/decision/`, {
        approve: vars.approve,
        quoted_price: vars.quoted_price,
        admin_note: vars.admin_note || '',
      }),
    onSuccess: (_data, vars) => {
      setError('');
      invalidate();
      toast.success(
        vars.approve ? 'Custom order approved with quote.' : 'Custom order rejected.',
        vars.approve ? 'Approved' : 'Rejected'
      );
    },
    onError: (err) => {
      const msg = normalizeError(err);
      setError(msg);
      toast.error(msg, 'Decision failed');
    },
  });

  const quoteMutation = useMutation({
    mutationFn: (vars: { id: number; quoted_price: number; admin_note?: string }) =>
      api.post(`/orders/custom/${vars.id}/quote/`, {
        quoted_price: vars.quoted_price,
        admin_note: vars.admin_note || '',
      }),
    onSuccess: () => {
      setError('');
      invalidate();
      toast.success('Quote updated for the customer.', 'Quote saved');
    },
    onError: (err) => {
      const msg = normalizeError(err);
      setError(msg);
      toast.error(msg, 'Couldn’t update quote');
    },
  });

  const statusMutation = useMutation({
    mutationFn: (vars: { id: number; status: string }) =>
      api.post(`/orders/custom/${vars.id}/status/`, { status: vars.status }),
    onSuccess: () => {
      setError('');
      invalidate();
      toast.success('Custom order status updated.', 'Updated');
    },
    onError: (err) => {
      const msg = normalizeError(err);
      setError(msg);
      toast.error(msg, 'Status update failed');
    },
  });

  const reviewMutation = useMutation({
    mutationFn: (vars: { proofId: number; approve: boolean; admin_note: string }) =>
      api.post(`/orders/custom/payment-proofs/${vars.proofId}/review/`, {
        approve: vars.approve,
        admin_note: vars.admin_note,
      }),
    onSuccess: (_data, vars) => {
      setReviewProof(null);
      setAdminNote('');
      invalidate();
      toast.success(
        vars.approve ? 'Payment proof approved.' : 'Payment proof rejected.',
        vars.approve ? 'Approved' : 'Rejected'
      );
    },
    onError: (err) => toast.error(normalizeError(err), 'Review failed'),
  });

  const draftFor = (order: ApiCustomOrder) =>
    quoteDraft[order.id] || {
      price: order.quoted_price || '',
      note: order.admin_note || '',
    };

  const pendingCount = useMemo(
    () => orders.filter((o) => o.status === 'pending_review').length,
    [orders]
  );

  return (
    <div>
      <AdminPageHeader
        title="Custom Orders"
        description="Review requests, set quotes, verify deposits, and move custom work through production."
      />

      {error && (
        <div className="mb-4 rounded-2xl bg-[#B85D43]/10 border border-[#B85D43]/20 px-4 py-3 text-xs font-medium text-[#B85D43]">
          {error}
        </div>
      )}

      <div className="flex overflow-x-auto pb-1 mb-6 [&::-webkit-scrollbar]:hidden [scrollbar-width:none]">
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
              {s.id === 'pending_review' && pendingCount > 0 ? ` (${pendingCount})` : ''}
            </button>
          ))}
        </div>
      </div>

      {isLoading && <LoadingState label="Loading custom orders" className="mb-4 py-12" />}

      <div className="space-y-4">
        {!isLoading && orders.length === 0 && (
          <div className="rounded-[28px] border border-[#EFEBE4] bg-[#EFEBE4]/40 p-12 text-center">
            <p className="font-serif text-2xl text-[#2C302E]">No custom orders in this status.</p>
          </div>
        )}

        {orders.map((order) => {
          const draft = draftFor(order);
          const pendingProof = order.payment_proofs?.find((p) => p.status === 'pending');

          return (
            <div
              key={order.id}
              className="rounded-[28px] border border-[#EFEBE4] bg-[#FDFBF7] p-6 sm:p-8 space-y-5 shadow-sm"
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-[#EFEBE4]">
                <div>
                  <p className="font-mono text-xs font-bold uppercase tracking-widest text-[#B85D43]">
                    #CUSTOM-{order.id}
                  </p>
                  <p className="font-serif text-xl font-bold text-[#2C302E] mt-1">
                    {order.customer_name || 'Customer'}
                  </p>
                  <p className="text-xs font-medium text-[#2C302E]/50 mt-1">
                    {order.customer_email || '-'} ·{' '}
                    {order.created_at ? new Date(order.created_at).toLocaleDateString() : 'Recent'}
                  </p>
                </div>
                <span className="inline-flex self-start px-3 py-1.5 rounded-full bg-[#EFEBE4] text-[10px] uppercase tracking-widest font-bold text-[#2C302E]">
                  {statusLabel(order.status)}
                </span>
              </div>

              <p className="text-sm font-medium text-[#2C302E]/80 whitespace-pre-wrap">
                {order.description}
              </p>

              {order.reference_image && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={order.reference_image}
                  alt="Reference"
                  className="max-h-56 rounded-2xl border border-[#EFEBE4] object-contain bg-[#EFEBE4]/40"
                />
              )}

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="rounded-2xl bg-[#EFEBE4]/50 border border-[#EFEBE4] p-4">
                  <p className={adminLabelClass}>Quoted</p>
                  <p className="font-mono font-bold text-lg mt-1">
                    {order.quoted_price ? formatEtb(order.quoted_price) : '-'}
                  </p>
                </div>
                <div className="rounded-2xl bg-[#EFEBE4]/50 border border-[#EFEBE4] p-4">
                  <p className={adminLabelClass}>Paid</p>
                  <p className="font-mono font-bold text-lg mt-1 text-[#52796F]">
                    {formatEtb(order.amount_paid || '0')}
                  </p>
                </div>
                <div className="rounded-2xl bg-[#EFEBE4]/50 border border-[#EFEBE4] p-4">
                  <p className={adminLabelClass}>Remaining</p>
                  <p className="font-mono font-bold text-lg mt-1 text-[#B85D43]">
                    {order.remaining_amount ? formatEtb(order.remaining_amount) : '-'}
                  </p>
                </div>
              </div>

              {(order.status === 'pending_review' || order.status === 'approved') && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className={adminLabelClass}>Quote (ETB)</label>
                    <input
                      className={adminInputClass}
                      type="number"
                      min="0.01"
                      step="0.01"
                      value={draft.price}
                      onChange={(e) =>
                        setQuoteDraft((prev) => ({
                          ...prev,
                          [order.id]: { ...draft, price: e.target.value },
                        }))
                      }
                    />
                  </div>
                  <div className="space-y-2">
                    <label className={adminLabelClass}>Admin note</label>
                    <input
                      className={adminInputClass}
                      value={draft.note}
                      onChange={(e) =>
                        setQuoteDraft((prev) => ({
                          ...prev,
                          [order.id]: { ...draft, note: e.target.value },
                        }))
                      }
                    />
                  </div>
                </div>
              )}

              <div className="flex flex-wrap gap-2 pt-1">
                {order.status === 'pending_review' && (
                  <>
                    <button
                      type="button"
                      disabled={decisionMutation.isPending || !draft.price}
                      onClick={() =>
                        decisionMutation.mutate({
                          id: order.id,
                          approve: true,
                          quoted_price: Number(draft.price),
                          admin_note: draft.note,
                        })
                      }
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#52796F] text-white text-[10px] uppercase tracking-widest font-bold disabled:opacity-50"
                    >
                      {decisionMutation.isPending && (
                        <LoadingSpinner size="sm" className="text-white" />
                      )}
                      Approve + Quote
                    </button>
                    <button
                      type="button"
                      disabled={decisionMutation.isPending}
                      onClick={() =>
                        decisionMutation.mutate({
                          id: order.id,
                          approve: false,
                          admin_note: draft.note,
                        })
                      }
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#B85D43] text-white text-[10px] uppercase tracking-widest font-bold disabled:opacity-50"
                    >
                      {decisionMutation.isPending && (
                        <LoadingSpinner size="sm" className="text-white" />
                      )}
                      Reject
                    </button>
                  </>
                )}

                {order.status === 'approved' && (
                  <button
                    type="button"
                    disabled={quoteMutation.isPending || !draft.price}
                    onClick={() =>
                      quoteMutation.mutate({
                        id: order.id,
                        quoted_price: Number(draft.price),
                        admin_note: draft.note,
                      })
                    }
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#2C302E] text-white text-[10px] uppercase tracking-widest font-bold disabled:opacity-50"
                  >
                    {quoteMutation.isPending && (
                      <LoadingSpinner size="sm" className="text-white" />
                    )}
                    Update Quote
                  </button>
                )}

                {pendingProof && (
                  <button
                    type="button"
                    onClick={() => {
                      setReviewProof({ order, proof: pendingProof });
                      setAdminNote('');
                      setReviewError('');
                    }}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#B85D43] text-white text-[10px] uppercase tracking-widest font-bold"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Review Proof ({formatEtb(pendingProof.amount)})
                  </button>
                )}

                {order.status === 'in_progress' && Number(order.remaining_amount) <= 0 && (
                  <button
                    type="button"
                    onClick={() => statusMutation.mutate({ id: order.id, status: 'completed' })}
                    className="px-5 py-2.5 rounded-full bg-[#52796F] text-white text-[10px] uppercase tracking-widest font-bold"
                  >
                    Mark Completed
                  </button>
                )}
                {order.status === 'in_progress' && Number(order.remaining_amount) > 0 && (
                  <p className="text-[10px] font-medium text-[#2C302E]/50 self-center">
                    Remaining balance {formatEtb(order.remaining_amount)} must clear before completion.
                  </p>
                )}

                {order.status === 'payment_submitted' && (
                  <p className="text-[10px] font-medium text-[#2C302E]/50 self-center">
                    Approve the pending proof to move this commission into production.
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {reviewProof && (
        <div className="fixed inset-0 bg-[#2C302E]/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#FDFBF7] rounded-[32px] max-w-lg w-full p-8 border border-[#EFEBE4] shadow-2xl space-y-6">
            <div className="flex items-center justify-between pb-4 border-b border-[#EFEBE4]">
              <div>
                <h3 className="font-serif text-2xl text-[#2C302E]">Verify Custom Payment</h3>
                <p className="text-xs font-mono text-[#2C302E]/50 mt-1">
                  Custom #{reviewProof.order.id} · Proof #{reviewProof.proof.id}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReviewProof(null)}
                className="p-2 hover:bg-[#EFEBE4] rounded-full"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="relative aspect-[4/3] w-full rounded-2xl overflow-hidden bg-[#EFEBE4] border border-[#2C302E]/10">
              {reviewProof.proof.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={reviewProof.proof.image}
                  alt="Payment proof"
                  className="absolute inset-0 h-full w-full object-contain"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-xs font-mono text-[#2C302E]/40">
                  No receipt image
                </div>
              )}
            </div>

            <p className="font-mono text-sm font-bold">{formatEtb(reviewProof.proof.amount)}</p>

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

            <input
              type="text"
              value={adminNote}
              onChange={(e) => setAdminNote(e.target.value)}
              placeholder="Admin note (optional)"
              className="w-full bg-[#EFEBE4]/50 border border-[#EFEBE4] rounded-2xl px-5 py-3 text-sm outline-none focus:border-[#B85D43]/40"
            />

            {reviewError ? (
              <p className="text-sm font-medium text-[#B85D43]">{reviewError}</p>
            ) : null}

            <div className="flex gap-4">
              <button
                type="button"
                disabled={reviewLoading}
                onClick={async () => {
                  setReviewLoading(true);
                  setReviewError('');
                  try {
                    await reviewMutation.mutateAsync({
                      proofId: reviewProof.proof.id,
                      approve: true,
                      admin_note: adminNote,
                    });
                  } catch (err) {
                    setReviewError(normalizeError(err));
                  } finally {
                    setReviewLoading(false);
                  }
                }}
                className="flex-1 inline-flex items-center justify-center gap-2 bg-[#52796F] text-white py-4 rounded-full font-bold text-xs uppercase tracking-widest disabled:opacity-50"
              >
                {reviewLoading ? (
                  <LoadingSpinner size="sm" className="text-white" />
                ) : (
                  <Check className="w-4 h-4" />
                )}
                Approve
              </button>
              <button
                type="button"
                disabled={reviewLoading}
                onClick={async () => {
                  setReviewLoading(true);
                  setReviewError('');
                  try {
                    await reviewMutation.mutateAsync({
                      proofId: reviewProof.proof.id,
                      approve: false,
                      admin_note: adminNote,
                    });
                  } catch (err) {
                    setReviewError(normalizeError(err));
                  } finally {
                    setReviewLoading(false);
                  }
                }}
                className="flex-1 inline-flex items-center justify-center gap-2 bg-[#B85D43] text-white py-4 rounded-full font-bold text-xs uppercase tracking-widest disabled:opacity-50"
              >
                {reviewLoading ? (
                  <LoadingSpinner size="sm" className="text-white" />
                ) : (
                  <X className="w-4 h-4" />
                )}
                Reject
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
