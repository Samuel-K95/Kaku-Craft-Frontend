'use client';

import React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Heart } from 'lucide-react';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { ApiWishlistItem } from '@/types/reviews';

function resolveNumericProductId(productId: string | number): number | null {
  if (typeof productId === 'number' && Number.isFinite(productId)) return productId;
  const asNum = Number(productId);
  if (!Number.isNaN(asNum) && String(asNum) === String(productId).trim()) return asNum;
  return null;
}

export const WishlistButton: React.FC<{
  productId: string | number;
  /** Prefer this when UI `id` is a slug. */
  apiId?: number;
  className?: string;
}> = ({ productId, apiId, className = '' }) => {
  const { isAuthenticated } = useAuth();
  const queryClient = useQueryClient();
  const numericId =
    typeof apiId === 'number' && Number.isFinite(apiId)
      ? apiId
      : resolveNumericProductId(productId);

  const { data: wishlist = [] } = useQuery({
    queryKey: ['wishlist'],
    queryFn: () => api.get<ApiWishlistItem[]>('/reviews/wishlist/'),
    enabled: isAuthenticated && numericId != null,
  });

  const wished = numericId != null && wishlist.some((w) => w.product === numericId);

  const toggle = useMutation({
    mutationFn: async () => {
      if (numericId == null) return;
      if (wished) {
        await api.delete(`/reviews/wishlist/${numericId}/`);
      } else {
        await api.post('/reviews/wishlist/', { product_id: numericId });
      }
    },
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['wishlist'] }),
  });

  if (!isAuthenticated || numericId == null) return null;

  return (
    <button
      type="button"
      aria-label={wished ? 'Remove from wishlist' : 'Add to wishlist'}
      onClick={(e) => {
        e.stopPropagation();
        toggle.mutate();
      }}
      disabled={toggle.isPending}
      className={`inline-flex items-center justify-center rounded-full bg-white/90 text-[#B85D43] shadow-sm hover:bg-white transition-colors disabled:opacity-60 ${className}`}
    >
      {toggle.isPending ? (
        <LoadingSpinner size="sm" />
      ) : (
        <Heart className={`w-4 h-4 ${wished ? 'fill-current' : ''}`} />
      )}
    </button>
  );
};
