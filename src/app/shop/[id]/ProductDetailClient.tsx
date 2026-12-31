'use client';

import React, { useMemo, useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { ProductCard } from '@/components/ui/ProductCard';
import { Product, ProductSize } from '@/types';
import { productRequiresSize, useCart } from '@/context/CartContext';
import { getProductSizeVariants } from '@/lib/clothing';
import { ArrowLeft, Clock, Ruler, Scale, Scissors, ShoppingBag, Star, PlayCircle, CheckCircle2 } from 'lucide-react';
import {
  deliveryLabel,
  IN_STOCK_MAX_DAYS,
  IN_STOCK_MIN_DAYS,
  isInStock,
} from '@/lib/stock';
import { PriceTag, SaleBadge, isOnSale, saleEndsLabel } from '@/components/shop/PriceTag';
import { WishlistButton } from '@/components/shop/WishlistButton';
import { ProductReviews } from '@/components/shop/ProductReviews';
import { parseTikTokVideoId, tiktokEmbedSrc } from '@/data/tiktokSpotlight';

interface ProductDetailClientProps {
  product: Product;
  relatedProducts: Product[];
}

export default function ProductDetailClient({ product, relatedProducts }: ProductDetailClientProps) {
  const router = useRouter();
  const { addToCart, lastError } = useCart();
  const needsSize = productRequiresSize(product);
  const sizeOptions = useMemo(() => getProductSizeVariants(product), [product]);
  const [selectedSize, setSelectedSize] = useState<ProductSize | null>(null);

  const selectedVariant = useMemo(
    () => sizeOptions.find((v) => v.size === selectedSize) ?? null,
    [sizeOptions, selectedSize]
  );

  // Clothing: stock/availability follows the selected size. Other items use product stock.
  const sizeStockReady = !needsSize || Boolean(selectedVariant);
  const variantInStock = needsSize
    ? Boolean(selectedVariant && selectedVariant.stock > 0)
    : isInStock(product);
  const availabilityTitle = !sizeStockReady
    ? 'Select a size'
    : variantInStock
      ? needsSize && selectedVariant
        ? `In Stock · ${selectedVariant.stock} left in ${selectedVariant.size}`
        : 'In Stock'
      : needsSize && selectedSize
        ? `Pre-Order · ${selectedSize} unavailable now`
        : 'Pre-Order';
  const deliveryText = !sizeStockReady
    ? 'Choose a size to see stock and delivery time'
    : variantInStock
      ? `Ready in ${IN_STOCK_MIN_DAYS}–${IN_STOCK_MAX_DAYS} days`
      : `Made in about ${product.productionDays} days`;
  const availabilityBody = !sizeStockReady
    ? 'Stock is tracked per size. Pick Medium, Large, XL, or XXL to see what’s available.'
    : variantInStock
      ? needsSize
        ? `Size ${selectedSize} is ready. After your 50% deposit is verified, we can deliver in 1–2 days. Pay the rest on delivery.`
        : 'This item is ready. After your 50% deposit is verified, we can deliver in 1–2 days. Pay the rest on delivery.'
      : needsSize
        ? `Size ${selectedSize} is out of stock. You can pre-order it. After your 50% deposit is verified, making takes about ${product.productionDays} days. Pay the rest on delivery.`
        : `This item is out of stock. You can pre-order it. After your 50% deposit is verified, making takes about ${product.productionDays} days. Pay the rest on delivery.`;
  const ctaLabel =
    needsSize && !selectedSize
      ? 'Select a size'
      : variantInStock
        ? 'Add to Cart'
        : 'Pre-Order';

  const handleAddToCart = () => {
    if (needsSize && !selectedSize) return;
    void addToCart(product, 1, selectedSize || undefined);
  };

  const canAdd = !needsSize || Boolean(selectedSize);

  return (
    <main className="relative py-10 sm:py-16 md:py-24 px-4 md:px-12 bg-transparent text-[#2C302E] min-h-screen overflow-x-hidden">
      <div className="max-w-7xl mx-auto relative z-10 space-y-10 sm:space-y-16">
        
        {/* Breadcrumb / Back Navigation */}
        <button 
          onClick={() => router.push('/shop')}
          className="flex items-center space-x-2 text-[#2C302E]/60 hover:text-[#2C302E] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span className="text-[10px] uppercase font-bold tracking-[0.2em] font-mono">Back to Collection</span>
        </button>

        {/* TOP SECTION: Gallery & Details */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-20">
          
          {/* Left: Image Gallery */}
          <div className="space-y-4 animate-in fade-in slide-in-from-bottom-8 duration-700">
            <div className="relative w-full aspect-[4/5] bg-[#EFEBE4] rounded-[2rem] overflow-hidden group">
              <Image 
                src={product.image} 
                alt={product.name}
                fill
                priority
                sizes="(max-width: 1024px) 100vw, 50vw"
                className="object-cover group-hover:scale-105 transition-transform duration-1000"
              />
              <div className="absolute top-4 left-4 flex items-center gap-2">
                <span className="bg-white/80 backdrop-blur-md text-[#2C302E] text-[10px] uppercase tracking-widest px-3 py-1.5 rounded-full font-bold">
                  {product.tag}
                </span>
                {product.discount && isOnSale(product) && (
                  <SaleBadge percent={product.discount.percent} className="py-1.5" />
                )}
              </div>
              <div className="absolute top-4 right-4 z-20">
                <WishlistButton productId={product.id} apiId={product.apiId} className="w-10 h-10" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="relative w-full aspect-square bg-[#EFEBE4] rounded-2xl overflow-hidden">
                <Image src={product.hoverImage} alt={`${product.name} alternate view`} fill sizes="(max-width: 1024px) 50vw, 25vw" className="object-cover hover:scale-110 transition-transform duration-700" />
              </div>
              <div className="relative w-full aspect-square bg-[#EFEBE4]/50 rounded-2xl overflow-hidden flex items-center justify-center border border-[#2C302E]/10">
                <p className="font-serif text-sm text-[#2C302E]/50">More Views Coming</p>
              </div>
            </div>
          </div>

          {/* Right: Product Details */}
          <div className="space-y-10 lg:pt-8 animate-in fade-in slide-in-from-right-8 duration-700">
            
            {/* Header */}
            <div className="space-y-4 border-b border-[#2C302E]/10 pb-8">
              <div className="flex items-center justify-between">
                <span className="text-[10px] uppercase font-bold tracking-[0.2em] text-[#D4A373] font-mono">
                  {product.category.replace('-', ' ')}
                </span>
                {product.reviewsCount > 0 ? (
                  <div className="flex items-center space-x-1 text-[#2C302E]/70">
                    <Star className="w-3.5 h-3.5 fill-[#D4A373] text-[#D4A373]" />
                    <span className="text-xs font-bold">{product.rating}</span>
                    <span className="text-[10px]">({product.reviewsCount})</span>
                  </div>
                ) : (
                  <span className="text-[10px] uppercase tracking-widest font-bold text-[#2C302E]/40">
                    No reviews yet
                  </span>
                )}
              </div>
              
              <h1 className="font-serif text-4xl sm:text-5xl text-[#2C302E] leading-tight">
                {product.name}
              </h1>
              
              <div className="flex flex-wrap items-center gap-3">
                <PriceTag product={product} size="lg" />
                {product.discount && isOnSale(product) && (
                  <SaleBadge percent={product.discount.percent} />
                )}
              </div>
              {product.discount && isOnSale(product) && (
                <p className="text-xs font-bold uppercase tracking-widest text-[#B85D43]">
                  {product.discount.name}
                  {saleEndsLabel(product.discount.endsAt) && ` · ${saleEndsLabel(product.discount.endsAt)}`}
                </p>
              )}
              
              <p className="text-sm text-[#2C302E]/80 leading-relaxed max-w-md font-medium">
                {product.description}
              </p>
              <p className="text-xs sm:text-sm text-[#2C302E]/70 leading-relaxed max-w-md font-medium rounded-2xl border border-[#D4A373]/30 bg-[#EFEBE4]/70 px-4 py-3">
                Each item is unique and handmade with love and care. If this piece is not identical to every
                other item, that difference shows it is authentic.
              </p>
            </div>

            {/* Size — clothing only; stock is per size */}
            {needsSize && (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-xs uppercase font-bold tracking-[0.2em] text-[#2C302E]/60">
                    Select Size
                  </h3>
                  {selectedVariant && (
                    <span
                      className={`text-[10px] uppercase tracking-widest font-bold ${
                        selectedVariant.stock > 0 ? 'text-[#52796F]' : 'text-[#B85D43]'
                      }`}
                    >
                      {selectedVariant.stock > 0
                        ? `${selectedVariant.stock} in stock`
                        : 'Pre-order'}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {sizeOptions.map((variant) => {
                    const active = selectedSize === variant.size;
                    const sizeReady = variant.stock > 0;
                    return (
                      <button
                        key={variant.size}
                        type="button"
                        onClick={() => setSelectedSize(variant.size)}
                        className={`min-w-[4.5rem] px-4 py-3 rounded-2xl text-xs font-bold uppercase tracking-widest border transition-colors ${
                          active
                            ? 'bg-[#2C302E] text-white border-[#2C302E]'
                            : 'bg-[#FDFBF7] text-[#2C302E] border-[#EFEBE4] hover:border-[#D4A373]'
                        }`}
                      >
                        <span className="block">{variant.size}</span>
                        <span
                          className={`mt-1 block text-[9px] tracking-[0.14em] font-bold ${
                            active
                              ? 'text-white/70'
                              : sizeReady
                                ? 'text-[#52796F]'
                                : 'text-[#B85D43]/80'
                          }`}
                        >
                          {sizeReady ? `${variant.stock} left` : 'Pre-order'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Colors — only when admin added colors for this product */}
            {product.colorway.length > 0 && (
              <div className="space-y-4">
                <h3 className="text-xs uppercase font-bold tracking-[0.2em] text-[#2C302E]/60">Available Colors</h3>
                <div className="flex items-center space-x-3">
                  {product.colorway.map((hex, i) => (
                    <button
                      key={`${hex}-${i}`}
                      type="button"
                      className="w-8 h-8 rounded-full border border-black/10 hover:scale-110 transition-transform shadow-sm focus:ring-2 focus:ring-offset-2 focus:ring-[#D4A373] outline-none"
                      style={{ backgroundColor: hex }}
                      aria-label={`Color ${hex}`}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Availability — size-specific when clothing */}
            <div
              className={`rounded-2xl border px-4 py-3 ${
                !sizeStockReady
                  ? 'bg-[#EFEBE4]/80 border-[#2C302E]/10'
                  : variantInStock
                    ? 'bg-[#52796F]/10 border-[#52796F]/20'
                    : 'bg-[#B85D43]/10 border-[#B85D43]/20'
              }`}
            >
              <p
                className={`text-xs font-bold uppercase tracking-widest ${
                  !sizeStockReady
                    ? 'text-[#2C302E]/60'
                    : variantInStock
                      ? 'text-[#52796F]'
                      : 'text-[#B85D43]'
                }`}
              >
                {availabilityTitle} · {deliveryText}
              </p>
              <p className="text-[11px] font-medium text-[#2C302E]/70 mt-1">
                {availabilityBody}
              </p>
            </div>

            {/* Add to Cart */}
            <div className="space-y-4">
              {lastError && (
                <p className="text-xs font-medium text-[#B85D43]">{lastError}</p>
              )}
              <button 
                type="button"
                onClick={handleAddToCart}
                disabled={!canAdd}
                className="w-full bg-[#2C302E] text-white py-5 rounded-full font-bold text-xs uppercase tracking-widest hover:bg-[#1a1c1b] transition-colors flex items-center justify-center space-x-3 shadow-lg shadow-black/10 disabled:opacity-40 disabled:pointer-events-none"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>{ctaLabel}</span>
              </button>
              
              <div className="flex items-center justify-center space-x-2 text-[10px] uppercase tracking-widest text-[#2C302E]/50 font-bold">
                <CheckCircle2 className="w-3 h-3 text-[#52796F]" />
                <span>50% Deposit Required at Checkout</span>
              </div>
            </div>

            {/* Specs Grid */}
            <div className="grid grid-cols-2 gap-4 pt-6">
              <div className="bg-[#EFEBE4]/50 p-4 rounded-2xl border border-white/50 backdrop-blur-sm">
                <Scissors className="w-4 h-4 text-[#D4A373] mb-2" />
                <p className="text-[10px] uppercase tracking-widest font-bold text-[#2C302E]/50 mb-1">Material</p>
                <p className="text-xs font-bold text-[#2C302E]">{product.yarnType || 'Handmade crochet'}</p>
              </div>
              <div className="bg-[#EFEBE4]/50 p-4 rounded-2xl border border-white/50 backdrop-blur-sm">
                <Clock className="w-4 h-4 text-[#D4A373] mb-2" />
                <p className="text-[10px] uppercase tracking-widest font-bold text-[#2C302E]/50 mb-1">
                  {!sizeStockReady
                    ? 'Delivery'
                    : variantInStock
                      ? 'Delivery'
                      : 'Make Time'}
                </p>
                <p className="text-xs font-bold text-[#2C302E]">
                  {!sizeStockReady
                    ? 'Select a size'
                    : variantInStock
                      ? `Ready in ${IN_STOCK_MIN_DAYS}–${IN_STOCK_MAX_DAYS} days`
                      : deliveryLabel({ ...product, stock: 0 })}
                </p>
              </div>
              {product.dimensions && (
                <div className="bg-[#EFEBE4]/50 p-4 rounded-2xl border border-white/50 backdrop-blur-sm">
                  <Ruler className="w-4 h-4 text-[#D4A373] mb-2" />
                  <p className="text-[10px] uppercase tracking-widest font-bold text-[#2C302E]/50 mb-1">Dimensions</p>
                  <p className="text-xs font-medium text-[#2C302E]">{product.dimensions}</p>
                </div>
              )}
              {product.weightGrams && (
                <div className="bg-[#EFEBE4]/50 p-4 rounded-2xl border border-white/50 backdrop-blur-sm">
                  <Scale className="w-4 h-4 text-[#D4A373] mb-2" />
                  <p className="text-[10px] uppercase tracking-widest font-bold text-[#2C302E]/50 mb-1">Weight</p>
                  <p className="text-xs font-medium text-[#2C302E]">{product.weightGrams}g</p>
                </div>
              )}
            </div>
          </div>
        </div>

        {product.videoUrl ? (
          <div className="py-16 border-y border-[#2C302E]/10 my-20">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-12 items-center">
              <div className="space-y-6">
                <h2 className="font-serif text-3xl text-[#2C302E]">See It In Motion.</h2>
                <p className="text-sm text-[#2C302E]/70 max-w-md leading-relaxed font-medium">
                  Watch this piece in motion: studio clips from Addis Ababa, from yarn to the final stitch.
                </p>
                <a
                  href={product.videoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center space-x-2 text-xs font-bold uppercase tracking-widest text-[#B85D43] hover:text-[#2C302E] transition-colors"
                >
                  <PlayCircle className="w-5 h-5" />
                  <span>Watch on TikTok</span>
                </a>
              </div>
              {(() => {
                const videoId = parseTikTokVideoId(product.videoUrl);
                if (videoId) {
                  return (
                    <div className="relative w-full aspect-[9/16] max-h-[520px] md:aspect-[9/16] bg-[#EFEBE4] rounded-3xl overflow-hidden border border-[#2C302E]/5 shadow-sm">
                      <iframe
                        src={tiktokEmbedSrc(videoId, { autoplay: false })}
                        title={`${product.name} on TikTok`}
                        className="absolute inset-0 h-full w-full"
                        allow="encrypted-media; fullscreen; picture-in-picture"
                        allowFullScreen
                        loading="lazy"
                      />
                    </div>
                  );
                }
                return (
                  <a
                    href={product.videoUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="relative w-full aspect-[16/9] md:aspect-video bg-[#EFEBE4] rounded-3xl overflow-hidden group border border-[#2C302E]/5 shadow-sm block"
                  >
                    <Image
                      src={product.image}
                      alt={`${product.name} TikTok`}
                      fill
                      sizes="(max-width: 768px) 100vw, 50vw"
                      className="object-cover opacity-80 group-hover:scale-105 transition-transform duration-700"
                    />
                    <div className="absolute inset-0 flex items-center justify-center bg-black/10 group-hover:bg-black/20 transition-colors">
                      <div className="w-16 h-16 bg-white/90 backdrop-blur-md rounded-full flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform">
                        <PlayCircle className="w-8 h-8 text-[#2C302E]" />
                      </div>
                    </div>
                  </a>
                );
              })()}
            </div>
          </div>
        ) : null}

        <ProductReviews productId={product.id} apiId={product.apiId} />

        {/* BOTTOM SECTION: Related Items */}
        {relatedProducts.length > 0 && (
          <div className="space-y-10">
            <div className="text-center">
              <h2 className="font-serif text-3xl text-[#2C302E]">Related Items</h2>
              <p className="text-xs font-mono tracking-widest uppercase text-[#2C302E]/50 mt-2 font-bold">Explore the Collection</p>
            </div>
            
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8">
              {relatedProducts.map((p, idx) => (
                <ProductCard 
                  key={p.id}
                  product={p}
                  index={idx}
                  onAddToCart={(selected, size) => {
                    void addToCart(selected, 1, size);
                  }}
                  onSelectProduct={(selected) => router.push(`/shop/${selected.id}`)}
                />
              ))}
            </div>
          </div>
        )}

      </div>
    </main>
  );
}

