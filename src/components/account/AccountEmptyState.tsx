import React from 'react';
import Link from 'next/link';

export function AccountEmptyState({
  title,
  description,
  actionHref,
  actionLabel,
}: {
  title: string;
  description?: string;
  actionHref?: string;
  actionLabel?: string;
}) {
  return (
    <div className="rounded-[24px] sm:rounded-[28px] border border-[#EFEBE4] bg-[#EFEBE4]/40 px-6 py-12 sm:p-12 text-center space-y-3">
      <p className="font-serif text-2xl text-[#2C302E]">{title}</p>
      {description ? (
        <p className="text-sm font-medium text-[#2C302E]/60 max-w-md mx-auto">{description}</p>
      ) : null}
      {actionHref && actionLabel ? (
        <Link
          href={actionHref}
          className="inline-flex items-center justify-center mt-3 bg-[#2C302E] text-white px-6 py-3.5 rounded-full text-[10px] font-bold tracking-widest uppercase hover:bg-[#B85D43] transition-colors"
        >
          {actionLabel}
        </Link>
      ) : null}
    </div>
  );
}

export function AccountErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div className="rounded-[24px] sm:rounded-[28px] border border-[#B85D43]/20 bg-[#B85D43]/10 px-6 py-10 text-center space-y-3">
      <p className="text-sm font-medium text-[#B85D43]">{message}</p>
      <button
        type="button"
        onClick={onRetry}
        className="text-[10px] uppercase tracking-widest font-bold text-[#B85D43] underline underline-offset-4"
      >
        Retry
      </button>
    </div>
  );
}
