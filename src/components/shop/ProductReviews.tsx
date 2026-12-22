'use client';

import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Star } from 'lucide-react';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useAuth } from '@/context/AuthContext';
import { api, normalizeError } from '@/lib/api';
import { asArray } from '@/lib/asArray';
import { toast } from '@/lib/toast';
import { ApiOrder } from '@/types/orders';
import { ApiReview } from '@/types/reviews';

export const ProductReviews: React.FC<{
  productId: string;
  apiId?: number;
}> = ({ productId, apiId }) => {
  const { isAuthenticated } = useAuth();
  const queryClient = useQueryClient();
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [orderId, setOrderId] = useState<number | ''>('');
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const numericProductId =
    typeof apiId === 'number' && Number.isFinite(apiId)
      ? apiId
      : Number.isFinite(Number(productId)) && String(Number(productId)) === String(productId).trim()
        ? Number(productId)
        : null;

  const {
    data: reviews = [],
    isLoading: reviewsLoading,
    isError: reviewsError,
    refetch: refetchReviews,
  } = useQuery({
    queryKey: ['reviews', productId],
    queryFn: async () => {
      const data = await api.get<ApiReview[] | { results?: ApiReview[] }>(
        `/reviews/?product=${encodeURIComponent(productId)}`,
        { requiresAuth: false }
      );
      return asArray<ApiReview>(data);
    },
  });

  const { data: ordersData } = useQuery({
    queryKey: ['orders'],
    queryFn: async () => {
      const data = await api.get<ApiOrder[] | { results?: ApiOrder[] }>('/orders/');
      return asArray<ApiOrder>(data);
    },
    enabled: isAuthenticated,
  });
  const orders = ordersData ?? [];

  const eligibleOrders = useMemo(() => {
    if (numericProductId == null) return [];
    return orders.filter(
      (o) =>
        o.status === 'completed' &&
        asArray<{ product: number }>(o.items).some((i) => i.product === numericProductId)
    );
  }, [orders, numericProductId]);

  const createMutation = useMutation({
    mutationFn: () => {
      if (numericProductId == null) {
        throw new Error('Missing product id for review.');
      }
      return api.post<ApiReview>('/reviews/', {
        product: numericProductId,
        order: orderId,
        rating,
        comment,
      });
    },
    onSuccess: () => {
      setMsg('Review submitted for moderation. It will appear once approved.');
      setComment('');
      setError('');
      setSubmitted(true);
      void queryClient.invalidateQueries({ queryKey: ['reviews', productId] });
      toast.success('Your review is awaiting moderation.', 'Review submitted');
    },
    onError: (err) => {
      const msg = normalizeError(err);
      setError(msg);
      toast.error(msg, 'Couldn’t submit review');
    },
  });

  return (
    <section className="space-y-6 border-t border-[#EFEBE4] pt-10">
      <div>
        <h2 className="font-serif text-3xl text-[#2C302E]">Reviews</h2>
        <p className="text-sm text-[#2C302E]/60 mt-1">
          What customers say after receiving their piece.
        </p>
      </div>

      <div className="space-y-4">
        {reviewsLoading ? (
          <div className="flex justify-center py-6">
            <LoadingSpinner />
          </div>
        ) : reviewsError ? (
          <div className="rounded-2xl border border-[#B85D43]/20 bg-[#B85D43]/10 px-5 py-4 space-y-3">
            <p className="text-sm font-medium text-[#B85D43]">Couldn’t load reviews.</p>
            <button
              type="button"
              onClick={() => void refetchReviews()}
              className="text-[10px] uppercase tracking-widest font-bold text-[#2C302E] underline underline-offset-2"
            >
              Try again
            </button>
          </div>
        ) : reviews.length === 0 ? (
          <p className="text-sm text-[#2C302E]/50">No approved reviews yet.</p>
        ) : null}
        {!reviewsError && reviews.map((r) => (
          <div
            key={r.id}
            className="rounded-2xl border border-[#EFEBE4] bg-[#FDFBF7] p-5 space-y-2"
          >
            <div className="flex items-center gap-2">
              {Array.from({ length: 5 }).map((_, i) => (
                <Star
                  key={i}
                  className={`w-3.5 h-3.5 ${
                    i < r.rating ? 'fill-[#D4A373] text-[#D4A373]' : 'text-[#EFEBE4]'
                  }`}
                />
              ))}
              <span className="text-[10px] uppercase tracking-widest font-bold text-[#2C302E]/40">
                {r.user_email}
              </span>
            </div>
            <p className="text-sm font-medium text-[#2C302E]/80">{r.comment}</p>
          </div>
        ))}
      </div>

      {isAuthenticated && eligibleOrders.length > 0 && !submitted && (
        <form
          className="rounded-[28px] border border-[#EFEBE4] bg-[#EFEBE4]/40 p-6 space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!orderId) {
              setError('Select the completed order this review is for.');
              return;
            }
            if (numericProductId == null) {
              setError('This product cannot accept reviews yet.');
              return;
            }
            createMutation.mutate();
          }}
        >
          <h3 className="font-serif text-xl">Write a review</h3>
          {error && <p className="text-xs text-[#B85D43]">{error}</p>}
          <div className="space-y-2">
            <label className="text-[10px] uppercase tracking-widest font-bold">Order</label>
            <Select
              value={orderId === '' ? undefined : String(orderId)}
              onValueChange={(v) => setOrderId(Number(v))}
            >
              <SelectTrigger aria-label="Order">
                <SelectValue placeholder="Select completed order…" />
              </SelectTrigger>
              <SelectContent>
                {eligibleOrders.map((o) => (
                  <SelectItem key={o.id} value={String(o.id)}>
                    Order #{o.id}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <label className="text-[10px] uppercase tracking-widest font-bold">Rating</label>
            <Select value={String(rating)} onValueChange={(v) => setRating(Number(v))}>
              <SelectTrigger aria-label="Rating">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {[5, 4, 3, 2, 1].map((n) => (
                  <SelectItem key={n} value={String(n)}>
                    {n} stars
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <label className="text-[10px] uppercase tracking-widest font-bold">Comment</label>
            <textarea
              required
              rows={3}
              className="w-full rounded-2xl border border-[#EFEBE4] bg-[#FDFBF7] px-4 py-3 text-sm"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
            />
          </div>
          <button
            type="submit"
            disabled={createMutation.isPending}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-[#2C302E] text-white text-[10px] uppercase tracking-widest font-bold disabled:opacity-50"
          >
            {createMutation.isPending ? (
              <>
                <LoadingSpinner size="sm" className="text-white" />
                Submitting…
              </>
            ) : (
              'Submit Review'
            )}
          </button>
        </form>
      )}

      {submitted && msg && (
        <p className="text-sm text-[#52796F] rounded-2xl border border-[#52796F]/20 bg-[#52796F]/10 px-5 py-4">
          {msg}
        </p>
      )}
    </section>
  );
};
