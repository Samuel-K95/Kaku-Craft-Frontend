import Image from 'next/image';
import { cn } from '@/lib/utils';

type BrandLogoProps = {
  className?: string;
  priority?: boolean;
};

export function BrandLogo({ className, priority = false }: BrandLogoProps) {
  return (
    <Image
      src="/images/keku-craft-logo.png"
      alt="ከኩ Craft"
      width={268}
      height={142}
      priority={priority}
      className={cn('h-10 w-auto sm:h-12', className)}
    />
  );
}
