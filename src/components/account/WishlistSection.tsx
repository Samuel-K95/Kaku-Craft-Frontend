'use client';

import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  AccountEmptyState,
  AccountErrorState,
} from '@/components/account/AccountEmptyState';
import { PriceTag } from '@/components/shop/PriceTag';
import { LoadingSpinner, LoadingState } from '@/components/ui/LoadingSpinner';
import type { ApiWishlistItem } from '@/types/reviews';

function wishlistPrice(item: ApiWishlistItem) {
  const p = item.product_detail;
  const raw = typeof p?.price === 'string' ? parseFloat(p.price) : Number(p?.price || 0);
  const saleRaw =
    p?.sale_price != null
      ? typeof p.sale_price === 'string'
        ? parseFloat(p.sale_price)
        : Number(p.sale_price)
      : null;
  const onSale = saleRaw != null && Number.isFinite(saleRaw) && saleRaw < raw;
  const percent =
    p?.discount?.percent != null
      ? typeof p.discount.percent === 'string'
        ? parseFloat(p.discount.percent)
        : Number(p.discount.percent)
      : onSale && raw > 0
        ? Math.round(((raw - (saleRaw as number)) / raw) * 100)
        : undefined;
  return {
    price: onSale ? (saleRaw as number) : raw,
    originalPrice: onSale ? raw : undefined,
    discount: percent
      ? { percent, endsAt: '', name: '' }
      : undefined,
  };
}

export function WishlistSection({
  items,
  loading,
  error,
  onRetry,
  onRemove,
  removingId,
}: {
  items: ApiWishlistItem[];
  loading: boolean;
  error: boolean;
  onRetry: () => void;
  onRemove: (productId: number) => void;
  removingId?: number | null;
}) {
  return (
    <div className="space-y-6 sm:space-y-8">
      <div>
        <h2 className="font-serif text-2xl sm:text-3xl text-[#2C302E]">Wishlist</h2>
        <p className="text-sm font-medium text-[#2C302E]/60 mt-1">
          Pieces you’ve saved for later.
        </p>
      </div>

      {loading ? (
        <LoadingState label="Loading wishlist" className="py-10" />
      ) : error ? (
        <AccountErrorState message="Couldn’t load wishlist." onRetry={onRetry} />
      ) : items.length === 0 ? (
        <AccountEmptyState
          title="Your wishlist is empty."
          description="Save pieces from the shop and they’ll show up here."
          actionHref="/shop"
          actionLabel="Browse Shop"
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
          {items.map((item) => {
            const p = item.product_detail;
            const image =
              p?.images?.find((img) => img.is_primary)?.image ||
              p?.images?.[0]?.image ||
              'https://images.unsplash.com/photo-1620799140408-edc6dcb6d633?auto=format&fit=crop&w=800&q=80';
            const price = wishlistPrice(item);
            const busy = removingId === item.product;

            return (
              <article
                key={item.id}
                className="rounded-[24px] sm:rounded-[28px] border border-[#EFEBE4] bg-[#FDFBF7] overflow-hidden flex flex-col hover:border-[#D4A373]/50 transition-colors"
              >
                <div className="relative aspect-[4/5] bg-[#EFEBE4]">
                  <Image
                    src={image}
                    alt={p?.name || 'Product'}
                    fill
                    className="object-cover"
                    sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                  />
                </div>
                <div className="p-5 flex flex-col flex-1 gap-4">
                  <div className="min-w-0 space-y-1.5">
                    <p className="font-serif text-lg font-bold text-[#2C302E] line-clamp-2">
                      {p?.name || `Product #${item.product}`}
                    </p>
                    <PriceTag product={price} size="md" />
                  </div>
                  <div className="mt-auto grid grid-cols-2 gap-2">
                    <Link
                      href={`/shop/${p?.slug || item.product}`}
                      className="inline-flex items-center justify-center px-4 py-3 rounded-full bg-[#2C302E] text-white text-[10px] uppercase tracking-widest font-bold hover:bg-[#B85D43] transition-colors"
                    >
                      View
                    </Link>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onRemove(item.product)}
                      className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-full border border-[#B85D43]/30 text-[#B85D43] text-[10px] uppercase tracking-widest font-bold hover:bg-[#B85D43]/10 transition-colors disabled:opacity-50"
                    >
                      {busy ? <LoadingSpinner size="sm" /> : null}
                      Remove
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
