'use client';

import React from 'react';
import Link from 'next/link';
import { MessageCircle } from 'lucide-react';
import {
  AccountEmptyState,
  AccountErrorState,
} from '@/components/account/AccountEmptyState';
import { getStatusDisplay } from '@/components/account/status';
import { LoadingState } from '@/components/ui/LoadingSpinner';
import { formatDateOnly } from '@/lib/dates';
import { formatEtb } from '@/lib/money';
import type { ApiOrder } from '@/types/orders';

export function OrdersSection({
  orders,
  loading,
  error,
  onRetry,
  onUploadProof,
}: {
  orders: ApiOrder[];
  loading: boolean;
  error: boolean;
  onRetry: () => void;
  onUploadProof: (order: ApiOrder) => void;
}) {
  return (
    <div className="space-y-6 sm:space-y-8">
      <div>
        <h2 className="font-serif text-2xl sm:text-3xl text-[#2C302E]">My Orders</h2>
        <p className="text-sm font-medium text-[#2C302E]/60 mt-1">
          Live updates on deposits, making, and delivery.
        </p>
      </div>

      {loading ? (
        <LoadingState label="Loading orders" className="py-10" />
      ) : error ? (
        <AccountErrorState message="Couldn’t load orders." onRetry={onRetry} />
      ) : orders.length === 0 ? (
        <AccountEmptyState
          title="No orders yet."
          description="Browse the collection to find pieces you love."
          actionHref="/shop"
          actionLabel="Go to Shop"
        />
      ) : (
        <div className="space-y-4 sm:space-y-5">
          {orders.map((order) => {
            const status = getStatusDisplay(order.status);
            const listPrice = (item: (typeof order.items)[number]) => {
              const unit = parseFloat(item.unit_price);
              const list = item.list_price ? parseFloat(item.list_price) : unit;
              const onSale = !!item.discount_percent && list > unit;
              return { unit, list, onSale };
            };

            return (
              <article
                key={order.id}
                className="rounded-[24px] sm:rounded-[28px] border border-[#EFEBE4] bg-[#FDFBF7] p-5 sm:p-7 lg:p-8 hover:border-[#D4A373]/50 transition-colors"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between mb-5 pb-5 border-b border-[#EFEBE4]">
                  <div className="min-w-0">
                    <p className="font-mono text-xs font-bold tracking-widest uppercase text-[#B85D43]">
                      #ORD-KAKU-{order.id}
                    </p>
                    <p className="text-xs font-medium text-[#2C302E]/50 mt-1">
                      {new Date(order.created_at).toLocaleDateString('en-US', {
                        year: 'numeric',
                        month: 'long',
                        day: 'numeric',
                      })}
                    </p>
                  </div>
                  <div
                    className={`inline-flex self-start items-center gap-2 px-3.5 py-2 rounded-full ${status.bg} ${status.color}`}
                  >
                    <status.icon className="w-3.5 h-3.5" />
                    <span className="text-[10px] font-bold tracking-widest uppercase">
                      {status.label}
                    </span>
                  </div>
                </div>

                <ul className="space-y-3">
                  {order.items.map((item) => {
                    const prod = item.production_status || 'not_started';
                    const prodLabel =
                      prod === 'in_progress'
                        ? 'In progress'
                        : prod === 'completed'
                          ? 'Completed'
                          : 'Not started';
                    const prodStyle =
                      prod === 'in_progress'
                        ? 'bg-[#D4A373]/20 text-[#B85D43]'
                        : prod === 'completed'
                          ? 'bg-[#52796F]/10 text-[#52796F]'
                          : 'bg-[#2C302E]/5 text-[#2C302E]/55';
                    const price = listPrice(item);

                    return (
                      <li
                        key={item.id}
                        className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between py-3 border-b border-[#EFEBE4]/60 last:border-none last:pb-0"
                      >
                        <div className="min-w-0 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-serif text-base sm:text-lg font-bold text-[#2C302E]">
                              {item.product_name}
                              {item.size ? ` · ${item.size}` : ''}
                            </h3>
                            <span
                              className={`inline-flex px-2.5 py-1 rounded-full text-[9px] font-bold tracking-widest uppercase ${prodStyle}`}
                            >
                              {prodLabel}
                            </span>
                          </div>
                          <p className="text-[10px] uppercase tracking-widest font-bold text-[#2C302E]/50">
                            Qty {item.quantity}
                            {price.onSale ? (
                              <>
                                {' '}
                                ·{' '}
                                <span className="text-[#B85D43]">{formatEtb(price.unit)}</span>
                                <span className="line-through text-[#2C302E]/35 ml-1.5">
                                  {formatEtb(price.list)}
                                </span>
                                {item.discount_percent
                                  ? ` · −${item.discount_percent}%`
                                  : ''}
                              </>
                            ) : (
                              <> · {formatEtb(price.unit)} each</>
                            )}
                          </p>
                          {(item.estimated_ready_at ||
                            typeof item.estimated_days_remaining === 'number') && (
                            <p className="text-xs font-medium text-[#52796F]">
                              {item.estimated_ready_at
                                ? `ETA ~ ${formatDateOnly(item.estimated_ready_at, {
                                    month: 'short',
                                    day: 'numeric',
                                    year: 'numeric',
                                  })}`
                                : 'In production queue'}
                              {typeof item.estimated_days_remaining === 'number'
                                ? ` · ~${item.estimated_days_remaining}d left`
                                : ''}
                            </p>
                          )}
                        </div>
                        <p className="font-mono text-sm font-bold text-[#2C302E] sm:text-right shrink-0">
                          {formatEtb(parseFloat(item.line_total))}
                        </p>
                      </li>
                    );
                  })}
                </ul>

                <div className="mt-5 pt-5 border-t border-[#EFEBE4] flex flex-col gap-4">
                  <div className="font-mono text-sm font-bold flex flex-wrap gap-x-3 gap-y-1">
                    <span>
                      <span className="text-[#2C302E]/50 font-medium">Total </span>
                      <span className="text-[#2C302E]">
                        {formatEtb(parseFloat(order.total_price))}
                      </span>
                    </span>
                    <span className="text-[#EFEBE4] hidden sm:inline">·</span>
                    <span>
                      <span className="text-[#2C302E]/50 font-medium">Paid </span>
                      <span className="text-[#B85D43]">
                        {formatEtb(parseFloat(order.amount_paid))}
                      </span>
                    </span>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2.5 sm:gap-3">
                    {(order.status === 'pending_payment' ||
                      order.status === 'payment_submitted') && (
                      <button
                        type="button"
                        onClick={() => onUploadProof(order)}
                        className="w-full sm:w-auto bg-[#B85D43] text-white px-6 py-3.5 rounded-full text-[10px] font-bold tracking-widest uppercase hover:bg-[#9c4d37] transition-colors"
                      >
                        {order.status === 'payment_submitted'
                          ? 'Replace Deposit Proof'
                          : 'Upload 50% Deposit Proof'}
                      </button>
                    )}

                    {(order.status === 'delivered' || order.status === 'in_progress') &&
                      !order.is_fully_paid && (
                        <button
                          type="button"
                          onClick={() => onUploadProof(order)}
                          className="w-full sm:w-auto bg-[#52796F] text-white px-6 py-3.5 rounded-full text-[10px] font-bold tracking-widest uppercase hover:bg-[#43645c] transition-colors"
                        >
                          Upload Final Payment Proof
                        </button>
                      )}

                    <Link
                      href="/contact"
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2 border border-[#2C302E]/15 px-5 py-3.5 rounded-full text-[10px] font-bold tracking-widest uppercase hover:bg-[#EFEBE4] transition-colors text-[#2C302E]"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      Support
                    </Link>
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
