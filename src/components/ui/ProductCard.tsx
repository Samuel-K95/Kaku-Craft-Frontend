// ============================================================================
// components/ui/ProductCard.tsx
// ============================================================================
'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import { ArrowUpRight } from 'lucide-react';
import { Product } from '@/types';
import { getProductSizeVariants, productUsesSizes } from '@/lib/clothing';
import { deliveryLabel, isInStock } from '@/lib/stock';
import { WishlistButton } from '@/components/shop/WishlistButton';
import { PriceTag, SaleBadge, isOnSale } from '@/components/shop/PriceTag';

interface ProductCardProps {
  product: Product;
  onAddToCart: (product: Product, size?: string) => void;
  onSelectProduct: (product: Product) => void;
  /** Kept for call-site compatibility (stagger animations, etc.). */
  index?: number;
}

function shortSizeLabel(size: string) {
  if (size === 'Medium') return 'M';
  if (size === 'Large') return 'L';
  return size;
}

export const ProductCard: React.FC<ProductCardProps> = ({
  product,
  onAddToCart,
  onSelectProduct,
}) => {
  const [isHovered, setIsHovered] = useState(false);
  const needsSize = productUsesSizes(product);
  const sizes = needsSize ? getProductSizeVariants(product) : [];
  const sizeLine = sizes.map((v) => shortSizeLabel(v.size)).join(' · ');

  const maskClass = 'rounded-t-[80px] rounded-b-[24px]';
  const ctaLabel = isInStock(product) ? 'Add to Cart' : 'Pre-Order';

  return (
    <div
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className="group flex flex-col justify-between p-3 sm:p-5 rounded-[24px] sm:rounded-[36px] bg-[#FDFBF7] border border-[#EFEBE4] hover:border-[#D4A373] transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] hover:shadow-[0_25px_50px_rgba(212,163,115,0.14)] h-full"
    >
      <div>
        <div className="flex items-center justify-between gap-2 mb-4">
          <span
            className={`text-[9px] uppercase tracking-widest font-bold px-2.5 py-1 rounded-full ${
              isInStock(product)
                ? 'bg-[#52796F]/15 text-[#52796F]'
                : 'bg-[#B85D43]/10 text-[#B85D43]'
            }`}
          >
            {isInStock(product) ? 'In stock' : 'Pre-order'}
          </span>
          <span className="text-[10px] font-mono text-[#2C302E]/60 uppercase tracking-widest font-medium">
            {deliveryLabel(product)}
          </span>
        </div>

        <div
          className={`relative aspect-[3/3.8] w-full ${maskClass} overflow-hidden bg-[#EFEBE4] border-2 border-[#EFEBE4] group-hover:border-[#D4A373]/80 transition-all duration-700 shadow-inner`}
        >
          <button
            type="button"
            onClick={() => onSelectProduct(product)}
            className="absolute inset-0 z-[1] cursor-pointer"
            aria-label={`View details for ${product.name}`}
          />

          <div className="absolute inset-0 bg-[#D4A373]/10 mix-blend-multiply pointer-events-none z-10" />

          <Image
            src={isHovered ? product.hoverImage : product.image}
            alt={product.name}
            fill
            sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
            className="object-cover transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-105 pointer-events-none"
          />

          <div className="absolute inset-0 bg-gradient-to-t from-[#2C302E]/65 via-transparent to-transparent pointer-events-none z-10" />

          <div className="absolute top-4 left-4 z-20">
            <WishlistButton productId={product.id} apiId={product.apiId} className="w-8 h-8" />
          </div>

          {product.discount && isOnSale(product) && (
            <SaleBadge percent={product.discount.percent} className="absolute bottom-4 left-4 z-20 pointer-events-none" />
          )}

          <div className="absolute top-4 right-4 z-20 w-8 h-8 rounded-full bg-[#FDFBF7]/90 text-[#2C302E] flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all duration-500 shadow-sm pointer-events-none">
            <ArrowUpRight className="w-4 h-4 text-[#B85D43]" />
          </div>
        </div>

        <div className="mt-3 sm:mt-5 space-y-2 text-left">
          <button
            type="button"
            onClick={() => onSelectProduct(product)}
            className="w-full text-left"
          >
            <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-0.5 sm:gap-2">
              <h3 className="font-serif text-base sm:text-lg leading-tight text-[#2C302E] font-bold group-hover:text-[#B85D43] transition-colors line-clamp-2 flex-1">
                {product.name}
              </h3>
              <PriceTag product={product} className="sm:mt-0.5 sm:flex-col sm:items-end sm:gap-0" />
            </div>
          </button>

          {needsSize && (
            <p
              className="text-[10px] uppercase tracking-[0.18em] font-bold text-[#2C302E]/45 whitespace-nowrap overflow-hidden"
              title={sizeLine}
            >
              {sizeLine}
            </p>
          )}
        </div>
      </div>

      <div className="pt-3 sm:pt-4 mt-3 sm:mt-4 border-t border-[#EFEBE4]">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (needsSize) {
              onSelectProduct(product);
              return;
            }
            onAddToCart(product);
          }}
          className="w-full px-3 sm:px-4 py-2.5 sm:py-3 rounded-full bg-[#2C302E] hover:bg-[#B85D43] text-white text-[10px] sm:text-[11px] uppercase tracking-widest font-bold transition-all duration-300"
        >
          {needsSize ? 'Choose size' : ctaLabel}
        </button>
      </div>
    </div>
  );
};
