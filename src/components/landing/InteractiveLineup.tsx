// ============================================================================
// components/landing/InteractiveLineup.tsx
// ============================================================================
'use client';

import React, { useRef, useState, useEffect, useCallback, useMemo } from 'react';
import Image from 'next/image';
import { Product } from '@/types';
import { formatEtb } from '@/lib/money';
import { useIsMobile } from '@/hooks/useMediaQuery';
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion';

interface InteractiveLineupProps {
  products: Product[];
  onSelectProduct: (product: Product) => void;
}

/** Prefer one product per category so the lineup spans the catalog. */
function pickDiverseProducts(products: Product[], limit = 5): Product[] {
  if (products.length <= limit) return products;

  const byCategory = new Map<string, Product[]>();
  for (const product of products) {
    const key = product.category || 'other';
    const bucket = byCategory.get(key);
    if (bucket) bucket.push(product);
    else byCategory.set(key, [product]);
  }

  const categories = [...byCategory.keys()];
  const picked: Product[] = [];
  const used = new Set<string>();

  let round = 0;
  while (picked.length < limit && categories.length > 0) {
    let addedThisRound = false;
    for (const category of categories) {
      if (picked.length >= limit) break;
      const bucket = byCategory.get(category) || [];
      const candidate = bucket[round];
      if (candidate && !used.has(candidate.id)) {
        picked.push(candidate);
        used.add(candidate.id);
        addedThisRound = true;
      }
    }
    if (!addedThisRound) break;
    round += 1;
  }

  if (picked.length < limit) {
    for (const product of products) {
      if (picked.length >= limit) break;
      if (!used.has(product.id)) {
        picked.push(product);
        used.add(product.id);
      }
    }
  }

  return picked;
}

const TITLE_WORD_1 = 'OUR'.split('');
const TITLE_WORD_2 = 'COLLECTIONS'.split('');
const TOTAL_LETTERS = TITLE_WORD_1.length + TITLE_WORD_2.length;

/** Higher = more glide/lag behind the wheel; lower = snappier. */
const SMOOTHING_MS = 110;
const LETTER_TRAVEL_VH = 55;
const ITEM_TRAVEL_VH = 45;

const clamp01 = (v: number) => Math.min(Math.max(v, 0), 1);
const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
const easeInQuad = (t: number) => t * t;
const easeInOutSine = (t: number) => -(Math.cos(Math.PI * t) - 1) / 2;

/** 0→1 progress of `value` through [start, end]. */
const phase = (value: number, start: number, end: number) =>
  clamp01((value - start) / (end - start));

/**
 * Overlapping stagger: each of `count` elements animates for `duration` of the
 * overall progress, with start times spread evenly so the last ends at `end`.
 */
function staggerWindow(
  index: number,
  count: number,
  start: number,
  end: number,
  duration: number
): [number, number] {
  const spread = Math.max(end - start - duration, 0);
  const s = start + (count > 1 ? (index * spread) / (count - 1) : 0);
  return [s, s + duration];
}

const CONTAINER_PRESETS = [
  {
    shape: 'rounded-t-[100px] rounded-b-[32px]',
    tilt: '-rotate-2',
    aspect: 'aspect-[3/4.2]',
    border: 'border-[#D4A373]/60',
    badge: 'bg-[#D4A373] text-white',
  },
  {
    shape: 'rounded-[90px_32px_90px_32px]',
    tilt: 'rotate-3',
    aspect: 'aspect-[3/4.4]',
    border: 'border-[#52796F]/60',
    badge: 'bg-[#52796F] text-white',
  },
  {
    shape: 'rounded-full',
    tilt: '-rotate-1',
    aspect: 'aspect-square',
    border: 'border-[#B85D43]/60',
    badge: 'bg-[#B85D43] text-white',
  },
  {
    shape: 'rounded-b-[100px] rounded-t-[32px]',
    tilt: 'rotate-2',
    aspect: 'aspect-[3/4.3]',
    border: 'border-[#2C302E]/50',
    badge: 'bg-[#2C302E] text-white',
  },
  {
    shape: 'rounded-[48px_100px_48px_100px]',
    tilt: '-rotate-3',
    aspect: 'aspect-[3/4.2]',
    border: 'border-[#D4A373]/70',
    badge: 'bg-[#D4A373] text-white',
  },
];

function ProductTile({
  product,
  idx,
  onSelect,
  hoveredIdx,
  setHoveredIdx,
  style,
}: {
  product: Product;
  idx: number;
  onSelect: (product: Product) => void;
  hoveredIdx: number | null;
  setHoveredIdx: (idx: number | null) => void;
  style?: React.CSSProperties;
}) {
  const preset = CONTAINER_PRESETS[idx % CONTAINER_PRESETS.length];
  const isHovered = hoveredIdx === idx;

  return (
    <div
      style={style}
      onMouseEnter={() => setHoveredIdx(idx)}
      onMouseLeave={() => setHoveredIdx(null)}
      onClick={() => onSelect(product)}
      className={`relative group cursor-pointer flex flex-col items-center ${preset.tilt}`}
    >
      <div className="absolute -top-3 z-30 flex items-center space-x-1 shadow-md">
        <span
          className={`text-[9px] uppercase tracking-wider font-bold px-2.5 py-0.5 rounded-full ${preset.badge}`}
        >
          {product.tag.split(' ')[0]}
        </span>
      </div>

      <div
        className={`relative w-full ${preset.aspect} ${preset.shape} ${preset.border} border-2 overflow-hidden bg-[#FDFBF7] shadow-[0_12px_28px_rgba(44,48,46,0.14)]`}
      >
        <div className="absolute inset-0 bg-[#D4A373]/10 mix-blend-multiply pointer-events-none z-10" />
        <Image
          src={isHovered ? product.hoverImage : product.image}
          alt={product.name}
          fill
          sizes="(max-width: 768px) 45vw, 20vw"
          className="object-cover object-center transition-opacity duration-500"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#2C302E]/75 via-transparent to-transparent z-10" />
        <div className="absolute bottom-3 left-3 right-3 text-white z-20 text-center">
          <p className="font-serif text-sm font-medium leading-tight truncate drop-shadow-md">
            {product.name}
          </p>
          <p className="text-[10px] font-mono text-[#D4A373] tracking-widest mt-0.5 font-bold">
            {formatEtb(product.price)}
            {product.originalPrice && product.originalPrice > product.price && (
              <span className="ml-1.5 line-through opacity-60 font-normal">{formatEtb(product.originalPrice)}</span>
            )}
          </p>
        </div>
      </div>

      <div className="mt-2.5 text-center px-1">
        <span className="text-[10px] tracking-widest uppercase font-mono text-[#2C302E]/80 font-bold">
          {product.handcraftedHours}h · {product.category}
        </span>
      </div>
    </div>
  );
}

export const InteractiveLineup: React.FC<InteractiveLineupProps> = ({
  products,
  onSelectProduct,
}) => {
  const isMobile = useIsMobile();
  const prefersReducedMotion = usePrefersReducedMotion();
  const useStaticLayout = isMobile || prefersReducedMotion;
  const containerRef = useRef<HTMLDivElement>(null);
  const [totalProgress, setTotalProgress] = useState(0);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const displayProducts = useMemo(() => pickDiverseProducts(products, 5), [products]);
  const totalItems = displayProducts.length;

  const measureProgress = useCallback(() => {
    const el = containerRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    // Map progress to the pinned range only: 0 = panel just stuck, 1 = about to unstick.
    const sticky = el.firstElementChild as HTMLElement | null;
    const stickyTop = sticky ? parseFloat(getComputedStyle(sticky).top) || 0 : 0;
    const pinnedDistance = rect.height - (sticky?.offsetHeight ?? window.innerHeight);
    if (pinnedDistance <= 0) return null;
    return clamp01((stickyTop - rect.top) / pinnedDistance);
  }, []);

  useEffect(() => {
    if (useStaticLayout) return;

    // Ease the rendered progress toward the scroll position so wheel steps glide
    // instead of jumping (frame-rate independent exponential smoothing).
    let target = measureProgress() ?? 0;
    let current = target;
    let raf = 0;
    let last = 0;

    const tick = (now: number) => {
      const dt = last ? Math.min(now - last, 64) : 16;
      last = now;
      current += (target - current) * (1 - Math.exp(-dt / SMOOTHING_MS));
      if (Math.abs(target - current) < 0.0004) {
        current = target;
        raf = 0;
        last = 0;
      } else {
        raf = requestAnimationFrame(tick);
      }
      setTotalProgress(current);
    };

    const onScroll = () => {
      const next = measureProgress();
      if (next == null) return;
      target = next;
      if (!raf) raf = requestAnimationFrame(tick);
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    // First frame snaps to the current position (current === target).
    raf = requestAnimationFrame(tick);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [measureProgress, useStaticLayout]);

  const getLetterStyle = (index: number) => {
    const enter = phase(totalProgress, ...staggerWindow(index, TOTAL_LETTERS, 0, 0.3, 0.12));
    const exit = phase(totalProgress, ...staggerWindow(index, TOTAL_LETTERS, 0.85, 0.99, 0.07));
    const pIn = easeOutCubic(enter);
    const pOut = easeInQuad(exit);

    // No CSS transition on scrubbed props — avoids fighting the wheel.
    return {
      transform: `translate3d(0, ${(1 - pIn) * LETTER_TRAVEL_VH - pOut * LETTER_TRAVEL_VH}vh, 0)`,
      opacity: pIn * (1 - pOut),
    };
  };

  const getItemStyle = (index: number) => {
    const enter = phase(totalProgress, ...staggerWindow(index, totalItems, 0.32, 0.56, 0.14));
    const exit = phase(totalProgress, ...staggerWindow(index, totalItems, 0.7, 0.84, 0.08));
    const pIn = easeOutCubic(enter);
    const pOut = easeInQuad(exit);
    const scale = 0.9 + 0.1 * pIn - 0.1 * pOut;

    return {
      transform: `translate3d(0, ${(1 - pIn) * ITEM_TRAVEL_VH - pOut * ITEM_TRAVEL_VH}vh, 0) scale(${scale})`,
      opacity: pIn * (1 - pOut),
    };
  };

  // Title softens behind the tiles while they're on stage, then sharpens again.
  const blurIn = easeInOutSine(phase(totalProgress, 0.32, 0.52));
  const blurOut = easeInOutSine(phase(totalProgress, 0.7, 0.84));
  const blurAmount = blurIn * (1 - blurOut);
  const textBlur = blurAmount * 7;
  const textOpacity = 0.85 - blurAmount * 0.45;

  // ——— Mobile / reduced-motion: static grid, no sticky scroll theater ———
  if (useStaticLayout) {
    return (
      <section className="relative w-full bg-[#EFEBE4]/70 border-y border-[#EFEBE4] py-12 px-4 overflow-x-hidden">
        <div className="text-center mb-8 space-y-1">
          <p className="text-[10px] uppercase font-bold tracking-[0.28em] text-[#B85D43]">
            Lookbook
          </p>
          <h2 className="font-serif text-4xl text-[#2C302E] leading-none tracking-tight">
            Our <span className="italic text-[#B85D43]">Collections</span>
          </h2>
          <p className="text-xs text-[#2C302E]/55 max-w-xs mx-auto pt-1">
            Tap a piece to open the full product story.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-x-3 gap-y-8 max-w-lg mx-auto">
          {displayProducts.map((product, idx) => (
            <div
              key={product.id}
              className={idx === displayProducts.length - 1 && displayProducts.length % 2 === 1 ? 'col-span-2 max-w-[55%] mx-auto w-full' : ''}
            >
              <ProductTile
                product={product}
                idx={idx}
                onSelect={onSelectProduct}
                hoveredIdx={hoveredIdx}
                setHoveredIdx={setHoveredIdx}
              />
            </div>
          ))}
        </div>
      </section>
    );
  }

  // ——— Desktop: sticky scroll theater ———
  return (
    <section
      ref={containerRef}
      className="relative w-full h-[500vh] bg-[#EFEBE4]/70 border-y border-[#EFEBE4]"
    >
      <div className="sticky top-16 sm:top-20 h-[calc(100svh-4rem)] sm:h-[calc(100svh-5rem)] w-full flex flex-col justify-between items-center overflow-hidden px-4 md:px-12 py-8 select-none z-10">
        <div
          className="absolute inset-0 z-0 flex flex-col items-center justify-center pointer-events-none"
          style={{
            filter: `blur(${textBlur}px)`,
            opacity: textOpacity,
          }}
        >
          <div className="flex justify-center space-x-4 md:space-x-8 text-[18vw] md:text-[14vw] font-serif font-black leading-none text-[#B85D43] tracking-tighter drop-shadow-sm">
            {TITLE_WORD_1.map((char, i) => (
              <span key={`w1-${i}`} style={getLetterStyle(i)} className="inline-block will-change-transform">
                {char}
              </span>
            ))}
          </div>
          <div className="flex justify-center space-x-1.5 md:space-x-4 text-[13vw] md:text-[10.5vw] font-serif font-black leading-none text-[#2C302E] tracking-tighter -mt-2 md:-mt-6 drop-shadow-sm">
            {TITLE_WORD_2.map((char, i) => (
              <span
                key={`w2-${i}`}
                style={getLetterStyle(TITLE_WORD_1.length + i)}
                className="inline-block will-change-transform"
              >
                {char}
              </span>
            ))}
          </div>
        </div>

        <div className="relative z-20 w-full max-w-7xl mx-auto flex items-center justify-center my-auto">
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3 md:gap-5 lg:gap-6 w-full items-center">
            {displayProducts.map((product, idx) => (
              <ProductTile
                key={product.id}
                product={product}
                idx={idx}
                onSelect={onSelectProduct}
                hoveredIdx={hoveredIdx}
                setHoveredIdx={setHoveredIdx}
                style={getItemStyle(idx)}
              />
            ))}
          </div>
        </div>

        <div className="relative z-30 flex flex-col items-center space-y-2 mb-2">
          <div className="w-48 h-1.5 bg-[#2C302E]/15 rounded-full overflow-hidden relative">
            <div
              className="h-full bg-[#B85D43] rounded-full"
              style={{ width: `${Math.round(totalProgress * 100)}%` }}
            />
          </div>
        </div>
      </div>
    </section>
  );
};
