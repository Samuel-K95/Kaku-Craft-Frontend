'use client';

import Image from 'next/image';
import { getInitials, isUploadedAvatar } from '@/lib/initials';
import { cn } from '@/lib/utils';

type UserAvatarProps = {
  name?: string | null;
  src?: string | null;
  size?: number;
  className?: string;
  textClassName?: string;
};

export function UserAvatar({
  name,
  src,
  size = 40,
  className,
  textClassName,
}: UserAvatarProps) {
  const photo = isUploadedAvatar(src) ? src : null;
  const initials = getInitials(name);

  return (
    <div
      className={cn(
        'relative shrink-0 overflow-hidden rounded-full border border-[#D4A373]/30 bg-[#EFEBE4]',
        className
      )}
      style={{ width: size, height: size }}
      aria-hidden={!name}
    >
      {photo ? (
        <Image
          src={photo}
          alt={name || 'Profile'}
          fill
          sizes={`${size}px`}
          className="object-cover"
          unoptimized={photo.startsWith('blob:')}
        />
      ) : (
        <span
          className={cn(
            'flex h-full w-full items-center justify-center font-serif font-bold text-[#2C302E]',
            size <= 20 ? 'text-[8px]' : size <= 40 ? 'text-xs' : 'text-lg',
            textClassName
          )}
        >
          {initials}
        </span>
      )}
    </div>
  );
}
