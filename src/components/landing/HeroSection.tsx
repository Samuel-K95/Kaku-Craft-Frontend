// ============================================================================
// components/landing/HeroSection.tsx
// ============================================================================
'use client';

import React, { useEffect, useRef } from 'react';
import Image from 'next/image';
import { Scissors, ArrowRight } from 'lucide-react';
import { useIsMobile } from '@/hooks/useMediaQuery';
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion';

interface HeroSectionProps {
  onExploreClick: () => void;
  yarnAssetSrc?: string;
}

export const HeroSection: React.FC<HeroSectionProps> = ({ 
  onExploreClick,
  yarnAssetSrc = '/images/crochet_yarn_needles.png'
}) => {
  const isMobile = useIsMobile();
  const prefersReducedMotion = usePrefersReducedMotion();
  const heroRef = useRef<HTMLElement>(null);

  // Parallax writes CSS variables (--mx/--my/--tx/--ty) straight to the section,
  // at most once per frame, so mouse movement never re-renders React.
  useEffect(() => {
    const el = heroRef.current;
    if (!el) return;

    const setVars = (x: number, y: number, tiltX: number, tiltY: number) => {
      el.style.setProperty('--mx', x.toFixed(2));
      el.style.setProperty('--my', y.toFixed(2));
      el.style.setProperty('--tx', tiltX.toFixed(2));
      el.style.setProperty('--ty', tiltY.toFixed(2));
    };

    if (isMobile || prefersReducedMotion) {
      setVars(0, 0, 0, 0);
      return;
    }

    let inView = true;
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
    });
    observer.observe(el);

    let raf = 0;
    let lastX = 0;
    let lastY = 0;

    const apply = () => {
      raf = 0;
      const { innerWidth, innerHeight } = window;
      const rawX = lastX - innerWidth / 2;
      const rawY = lastY - innerHeight / 2;
      setVars(
        rawX / 18,
        rawY / 18,
        -(rawY / innerHeight) * 24,
        (rawX / innerWidth) * 24
      );
    };

    const handleMouseMove = (e: MouseEvent) => {
      if (!inView) return;
      lastX = e.clientX;
      lastY = e.clientY;
      if (!raf) raf = requestAnimationFrame(apply);
    };

    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      observer.disconnect();
      if (raf) cancelAnimationFrame(raf);
    };
  }, [isMobile, prefersReducedMotion]);

  return (
    <section 
      ref={heroRef}
      className="relative min-h-[100svh] md:min-h-[95vh] flex flex-col justify-between items-center px-4 sm:px-6 md:px-12 overflow-hidden bg-[#FDFBF7]/85 select-none pt-2 md:pt-4 border-b border-[#EFEBE4]/80"
    >
      {/* Micro-grain & Organic Tactile Grid Overlay */}
      <div className="absolute inset-0 opacity-[0.035] pointer-events-none bg-[radial-gradient(#2C302E_1px,transparent_1px)] [background-size:16px_16px]" />

      {/* --- TOP BRAND EDITORIAL BANNER --- */}
      <div className="relative z-10 w-full max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-start md:items-center pt-4 pb-2">
        <div className="flex items-center space-x-3 mb-4 md:mb-0">
          <div className="w-11 h-11 rounded-full border border-[#2C302E]/20 bg-[#EFEBE4]/80 backdrop-blur-md flex items-center justify-center p-2 shadow-sm">
            <Scissors className="w-5 h-5 text-[#2C302E] -rotate-45" />
          </div>
          <div className="text-[11px] uppercase tracking-[0.2em] font-medium leading-tight">
            <p className="text-[#2C302E] font-bold">Handmade Products</p>
            <p className="text-[#D4A373]">Made in Ethiopia</p>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          <span className="w-2 h-2 rounded-full bg-[#1C4E4F] animate-ping" />
          <p className="max-w-xs text-xs md:text-sm text-[#2C302E]/80 tracking-wide font-medium leading-relaxed text-left md:text-right">
            Beautiful crochet clothes and dolls made by local artisans.
          </p>
        </div>
      </div>

      {/* --- MAIN HERO STAGE --- */}
      <div className="relative w-full max-w-7xl mx-auto flex-1 flex items-center justify-center py-2 md:py-4 min-h-[360px] sm:min-h-[480px] md:min-h-[640px]">
        
        {/* Layer 1: Giant Backdrop Typography */}
        <div 
          className="absolute inset-0 flex items-center justify-center text-center pointer-events-none z-0 overflow-hidden will-change-transform"
          style={{
            transform:
              'translate3d(calc(var(--mx, 0) * -0.45px), calc(var(--my, 0) * -0.45px), 0) perspective(1000px) rotateX(calc(var(--tx, 0) * -0.35deg)) rotateY(calc(var(--ty, 0) * -0.35deg))',
            transformStyle: 'preserve-3d',
            transition: prefersReducedMotion
              ? undefined
              : 'transform 0.18s cubic-bezier(0.16, 1, 0.3, 1)',
          }}
        >
          <h1 className="font-serif font-black text-[17vw] lg:text-[18vw] leading-[0.88] text-[#B85D43] opacity-95 uppercase drop-shadow-md flex flex-col items-center justify-center select-none will-change-transform">
            <span className="block tracking-[-0.04em]">KAKU</span>
            <span className="block tracking-[-0.02em] -mt-[1.5vw] md:-mt-[2vw] lg:-mt-[2.2vw]">
              CRAFT
            </span>
          </h1>
        </div>

        {/* Layer 2: Editorial Floating Badge — lg+ so it doesn’t collide with type mid-width */}
        <div 
          className="absolute left-4 md:left-12 lg:left-16 top-1/4 -translate-y-1/2 z-10 hidden lg:flex flex-col items-center justify-center pointer-events-none will-change-transform"
          style={{
            transform:
              'translate3d(calc(var(--mx, 0) * -1.2px), calc(var(--my, 0) * -1.2px), 0) rotate(calc(var(--mx, 0) * -0.3deg - 12deg))',
            transition: prefersReducedMotion
              ? undefined
              : 'transform 0.22s cubic-bezier(0.16, 1, 0.3, 1)',
          }}
        >
          <div className="w-24 h-24 md:w-28 md:h-28 rounded-full border-2 border-[#1C4E4F] p-1 flex items-center justify-center bg-[#FDFBF7]/90 backdrop-blur-md shadow-2xl">
            <div className="w-full h-full rounded-full border border-dashed border-[#1C4E4F]/40 flex flex-col items-center justify-center p-2 text-center">
              <span className="font-serif font-black text-2xl text-[#1C4E4F] leading-none">ከኩ</span>
              <span className="text-[7px] tracking-[0.25em] font-sans uppercase font-bold text-[#2C302E] mt-1">100% PURE</span>
              <span className="text-[6px] tracking-widest uppercase font-mono text-[#D4A373]">ARTISAN SPUN</span>
            </div>
          </div>
        </div>

        {/* Layer 3: Lowered 3D Yarn Spools & Crochet Hooks Cutout Asset */}
        <div 
          className="absolute inset-x-0 bottom-[-2%] md:bottom-[0%] flex items-end justify-center pointer-events-none z-20 will-change-transform"
          style={{
            transform:
              'translate3d(calc(var(--mx, 0) * 1.3px), calc(var(--my, 0) * 1.3px), 0) perspective(1000px) rotateX(calc(var(--tx, 0) * 1deg)) rotateY(calc(var(--ty, 0) * 1deg))',
            transformStyle: 'preserve-3d',
            transition: prefersReducedMotion
              ? undefined
              : 'transform 0.15s cubic-bezier(0.16, 1, 0.3, 1)',
          }}
        >
          <div className="relative w-[min(280px,78vw)] h-[min(280px,78vw)] sm:w-[440px] sm:h-[440px] md:w-[540px] md:h-[540px] lg:w-[620px] lg:h-[620px]">
            <div 
              className="absolute bottom-4 sm:bottom-8 left-1/2 w-[85%] h-12 bg-[#2C302E]/35 rounded-[100%] filter blur-2xl transform scale-y-50 -z-10 transition-transform duration-150"
              style={{
                transform: 'translateX(-50%) translate3d(calc(var(--mx, 0) * 0.4px), 0, 0)',
              }}
            />
            
            <Image
              src={yarnAssetSrc}
              alt="Hand-spun vibrant crochet yarn spools with metallic and ergonomic crochet needles"
              fill
              priority
              sizes="(max-width: 640px) 320px, (max-width: 1024px) 540px, 620px"
              className="object-contain object-bottom filter drop-shadow-[0_25px_35px_rgba(44,48,46,0.35)] pointer-events-none hover:scale-[1.03] transition-transform duration-500"
            />
          </div>
        </div>

        {/* Layer 4: Editorial Floating Feature Tag — lg+ to avoid type collision */}
        <div 
          className="absolute right-4 md:right-12 lg:right-16 top-1/3 z-10 hidden lg:block pointer-events-none will-change-transform"
          style={{
            transform: 'translate3d(calc(var(--mx, 0) * 0.85px), calc(var(--my, 0) * 0.85px), 0)',
            transition: prefersReducedMotion
              ? undefined
              : 'transform 0.22s cubic-bezier(0.16, 1, 0.3, 1)',
          }}
        >
          <div className="bg-[#FDFBF7]/90 backdrop-blur-md border border-[#EFEBE4] p-4 rounded-2xl shadow-xl max-w-[200px] space-y-1">
            <div className="flex items-center space-x-1.5 text-[#D4A373]">
              <span className="text-[9px] uppercase font-bold tracking-widest font-mono">Organic Fibers</span>
            </div>
            <p className="text-[11px] text-[#2C302E] leading-snug font-medium">
              Vibrant silk-spun spools with hand-finished ergonomic aluminum & bamboo needles.
            </p>
          </div>
        </div>
      </div>

      {/* --- BOTTOM CALL-TO-ACTION & METADATA BAR --- */}
      <div className="relative z-20 w-full max-w-7xl mx-auto flex flex-col sm:flex-row justify-between items-center pb-6 md:pb-8 border-t border-[#EFEBE4] pt-5 md:pt-6 gap-4 sm:gap-0">
        <div className="flex items-center space-x-3 text-center sm:text-left">
          <span className="inline-block w-2.5 h-2.5 rounded-full bg-[#52796F] shrink-0" />
          <p className="text-[10px] sm:text-xs tracking-wider uppercase font-semibold text-[#2C302E]">
            Hand-crocheted in Addis Ababa · Global Dispatch
          </p>
        </div>

        <div className="flex items-center w-full sm:w-auto justify-center">
          <button 
            onClick={onExploreClick} 
            className="w-full sm:w-auto justify-center px-7 sm:px-8 py-3.5 rounded-full bg-[#2C302E] text-[#FDFBF7] text-xs uppercase tracking-[0.2em] font-medium hover:bg-[#D4A373] transition-all duration-300 shadow-lg hover:shadow-xl flex items-center space-x-3 group"
          >
            <span>Explore Collection</span>
            <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
          </button>
        </div>
      </div>
    </section>
  );
};