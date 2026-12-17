import React from 'react';
import type { Product } from '@/types';
import { formatEtb } from '@/lib/money';

type PriceSource = Pick<Product, 'price' | 'originalPrice' | 'discount'>;

const SIZES = {
  sm: { price: 'text-xs sm:text-sm', original: 'text-[10px] sm:text-xs' },
  md: { price: 'text-sm', original: 'text-xs' },
  lg: { price: 'text-2xl sm:text-3xl', original: 'text-base sm:text-lg' },
} as const;

export function isOnSale(product: PriceSource): boolean {
  return !!product.discount && !!product.originalPrice && product.originalPrice > product.price;
}

export function formatPercent(percent: number): string {
  return `${Number.isInteger(percent) ? percent : percent.toFixed(1)}%`;
}

/** "Ends today" / "Ends in 3 days" / "Ends Dec 24"; empty when unknown. */
export function saleEndsLabel(endsAt: string): string {
  if (!endsAt) return '';
  const end = new Date(endsAt);
  if (Number.isNaN(end.getTime())) return '';
  const days = Math.ceil((end.getTime() - Date.now()) / 86_400_000);
  if (days <= 1) return 'Ends today';
  if (days <= 7) return `Ends in ${days} days`;
  return `Ends ${end.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`;
}

export const SaleBadge: React.FC<{ percent: number; className?: string }> = ({
  percent,
  className = '',
}) => (
  <span
    className={`inline-flex items-center px-2.5 py-1 rounded-full bg-[#B85D43] text-white text-[10px] font-bold tracking-widest uppercase shadow-sm ${className}`}
  >
    −{formatPercent(percent)}
  </span>
);

export const PriceTag: React.FC<{
  product: PriceSource;
  quantity?: number;
  size?: keyof typeof SIZES;
  className?: string;
}> = ({ product, quantity = 1, size = 'sm', className = '' }) => {
  const s = SIZES[size];
  const sale = isOnSale(product);
  return (
    <span className={`inline-flex items-baseline gap-2 whitespace-nowrap ${className}`}>
      <span className={`font-mono font-bold ${s.price} ${sale ? 'text-[#B85D43]' : 'text-[#2C302E]'}`}>
        {formatEtb(product.price * quantity)}
      </span>
      {sale && (
        <span className={`font-mono line-through text-[#2C302E]/40 ${s.original}`}>
          {formatEtb((product.originalPrice ?? product.price) * quantity)}
        </span>
      )}
    </span>
  );
};
