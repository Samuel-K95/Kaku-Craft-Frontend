'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { MessageCircle, UploadCloud } from 'lucide-react';
import {
  AccountEmptyState,
  AccountErrorState,
} from '@/components/account/AccountEmptyState';
import { getStatusDisplay } from '@/components/account/status';
import { LoadingSpinner, LoadingState } from '@/components/ui/LoadingSpinner';
import { formatEtb } from '@/lib/money';
import type { ApiCustomOrder } from '@/types/orders';

export function CustomOrdersSection({
  orders,
  loading,
  error,
  onRetry,
  onConfirmQuote,
  confirmPending,
  quoteError,
  onUploadProof,
}: {
  orders: ApiCustomOrder[];
  loading: boolean;
  error: boolean;
  onRetry: () => void;
  onConfirmQuote: (orderId: number) => void;
  confirmPending: boolean;
  quoteError: string;
  onUploadProof: (order: ApiCustomOrder, kind: 'deposit' | 'remaining') => void;
}) {
  const [expandedId, setExpandedId] = useState<number | null>(null);

  return (
    <div className="space-y-6 sm:space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-serif text-2xl sm:text-3xl text-[#2C302E]">Custom Orders</h2>
          <p className="text-sm font-medium text-[#2C302E]/60 mt-1">
            Made-to-order crochet from your sketches and references.
          </p>
        </div>
        <Link
          href="/contact"
          className="inline-flex items-center justify-center w-full sm:w-auto bg-[#2C302E] text-white px-6 py-3.5 rounded-full text-[10px] font-bold tracking-widest uppercase hover:bg-[#B85D43] transition-colors"
        >
          Request Custom Piece
        </Link>
      </div>

      {loading ? (
        <LoadingState label="Loading custom orders" className="py-10" />
      ) : error ? (
        <AccountErrorState message="Couldn’t load custom orders." onRetry={onRetry} />
      ) : orders.length === 0 ? (
        <AccountEmptyState
          title="No custom requests yet."
          description="Send us your vision or photo, and our Addis Ababa artisan will quote and make it."
          actionHref="/contact"
          actionLabel="Start a Custom Piece"
        />
      ) : (
        <div className="space-y-4 sm:space-y-5">
          {orders.map((order) => {
            const status = getStatusDisplay(order.status);
            const expanded = expandedId === order.id;
            const longDesc = (order.description || '').length > 160;

            return (
              <article
                key={order.id}
                className="rounded-[24px] sm:rounded-[28px] border border-[#EFEBE4] bg-[#FDFBF7] overflow-hidden hover:border-[#D4A373]/50 transition-colors"
              >
                <div className="grid grid-cols-1 md:grid-cols-5">
                  <div className="relative aspect-[4/3] md:aspect-auto md:min-h-[220px] md:col-span-2 bg-[#EFEBE4]">
                    {order.reference_image ? (
                      <Image
                        src={order.reference_image}
                        alt="Reference"
                        fill
                        sizes="(max-width: 768px) 100vw, 40vw"
                        className="object-cover"
                      />
                    ) : (
                      <div className="w-full h-full min-h-[160px] flex items-center justify-center text-xs font-mono text-[#2C302E]/40 uppercase tracking-widest">
                        No Image
                      </div>
                    )}
                    <div className="absolute top-3 left-3 bg-[#FDFBF7]/95 backdrop-blur px-3 py-1.5 rounded-full text-[10px] font-bold uppercase tracking-widest text-[#B85D43]">
                      Custom #{order.id}
                    </div>
                  </div>

                  <div className="md:col-span-3 p-5 sm:p-7 lg:p-8 flex flex-col justify-between gap-5">
                    <div className="space-y-4">
                      <div
                        className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-full ${status.bg} ${status.color}`}
                      >
                        <status.icon className="w-3.5 h-3.5" />
                        <span className="text-[10px] font-bold tracking-widest uppercase">
                          {status.label}
                        </span>
                      </div>

                      <div>
                        <h3 className="text-[10px] uppercase tracking-widest font-bold text-[#D4A373] mb-2">
                          Your Vision
                        </h3>
                        <p
                          className={`font-serif text-base sm:text-lg leading-relaxed text-[#2C302E] font-medium ${
                            !expanded && longDesc ? 'line-clamp-3 sm:line-clamp-4' : ''
                          }`}
                        >
                          {order.description}
                        </p>
                        {longDesc ? (
                          <button
                            type="button"
                            onClick={() => setExpandedId(expanded ? null : order.id)}
                            className="mt-2 text-[10px] uppercase tracking-widest font-bold text-[#B85D43] hover:underline"
                          >
                            {expanded ? 'Show less' : 'Read more'}
                          </button>
                        ) : null}
                      </div>

                      {order.quoted_price ? (
                        <div className="inline-block bg-[#EFEBE4]/70 px-5 py-3 rounded-2xl border border-[#EFEBE4]">
                          <p className="text-[10px] uppercase tracking-widest font-bold text-[#2C302E]/50 mb-1">
                            Quoted Price
                          </p>
                          <p className="font-mono font-bold text-xl text-[#2C302E]">
                            {formatEtb(parseFloat(order.quoted_price))}
                          </p>
                        </div>
                      ) : null}
                    </div>

                    <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2.5 sm:gap-3">
                      {order.status === 'approved' && !order.customer_confirmed ? (
                        <button
                          type="button"
                          onClick={() => onConfirmQuote(order.id)}
                          disabled={confirmPending}
                          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-[#B85D43] text-white px-6 py-3.5 rounded-full text-[10px] font-bold tracking-widest uppercase hover:bg-[#9c4d37] transition-colors disabled:opacity-50"
                        >
                          {confirmPending && (
                            <LoadingSpinner size="sm" className="text-white" />
                          )}
                          Accept & Confirm Quote
                        </button>
                      ) : null}
                      {quoteError &&
                      order.status === 'approved' &&
                      !order.customer_confirmed ? (
                        <p className="w-full text-sm text-[#B85D43] font-medium">{quoteError}</p>
                      ) : null}
                      {(order.status === 'awaiting_payment' ||
                        order.status === 'payment_submitted') && (
                        <button
                          type="button"
                          onClick={() => onUploadProof(order, 'deposit')}
                          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-[#2C302E] text-white px-6 py-3.5 rounded-full text-[10px] font-bold tracking-widest uppercase hover:bg-[#1a1c1b] transition-colors"
                        >
                          <UploadCloud className="w-3.5 h-3.5" />
                          Upload Deposit Proof
                        </button>
                      )}
                      {order.status === 'in_progress' &&
                        Number(order.remaining_amount || 0) > 0 && (
                          <button
                            type="button"
                            onClick={() => onUploadProof(order, 'remaining')}
                            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-[#52796F] text-white px-6 py-3.5 rounded-full text-[10px] font-bold tracking-widest uppercase hover:bg-[#43645c] transition-colors"
                          >
                            <UploadCloud className="w-3.5 h-3.5" />
                            Upload Remaining Payment
                          </button>
                        )}
                      <Link
                        href="/contact"
                        className="w-full sm:w-auto inline-flex items-center justify-center gap-2 border border-[#2C302E]/15 text-[#2C302E] px-6 py-3.5 rounded-full text-[10px] font-bold tracking-widest uppercase hover:bg-[#EFEBE4] transition-colors"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        Discuss Order
                      </Link>
                    </div>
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
