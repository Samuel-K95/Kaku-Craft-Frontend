'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { DollarSign, Package, Clock, AlertTriangle, ShoppingBag } from 'lucide-react';
import { LoadingState } from '@/components/ui/LoadingSpinner';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { StatCard } from '@/components/admin/StatCard';
import { PeriodFilter, PeriodKey, getPeriodRange } from '@/components/admin/PeriodFilter';
import { StatusBadge } from '@/components/admin/StatusBadge';
import { api } from '@/lib/api';
import { asArray } from '@/lib/asArray';
import { ApiOrder } from '@/types/orders';
import { ApiProduct } from '@/types/products';
import { OrderStatus } from '@/types';
import { formatEtb } from '@/lib/money';

type AnalyticsPayload = {
  totals: {
    orders: number;
    completed_orders: number;
    revenue: string;
    pending_custom_orders: number;
  };
};

export default function AdminOverviewPage() {
  const [period, setPeriod] = useState<PeriodKey>('1m');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');

  const { from, to } = getPeriodRange(period, customFrom, customTo);
  const analyticsParams = useMemo(() => {
    if (period === '7d') return 'range=weekly';
    if (period === '1m') return 'range=monthly';
    if (period === '3m') {
      return `start=${from.toISOString().slice(0, 10)}&end=${to.toISOString().slice(0, 10)}`;
    }
    if (period === 'custom' && customFrom && customTo) {
      return `start=${customFrom}&end=${customTo}`;
    }
    return 'range=monthly';
  }, [period, customFrom, customTo, from, to]);

  const { data: analytics, isLoading: analyticsLoading } = useQuery<AnalyticsPayload>({
    queryKey: ['admin-analytics', analyticsParams],
    queryFn: () => api.get<AnalyticsPayload>(`/cms/analytics/?${analyticsParams}`),
    staleTime: 30 * 1000,
  });

  const { data: orders = [], isLoading: ordersLoading } = useQuery<ApiOrder[]>({
    queryKey: ['admin-orders'],
    queryFn: async () => asArray<ApiOrder>(await api.get('/orders/')),
    staleTime: 15 * 1000,
  });

  const { data: serverProducts = [], isLoading: productsLoading } = useQuery<ApiProduct[]>({
    queryKey: ['admin-products'],
    queryFn: async () => asArray<ApiProduct>(await api.get('/products/items/')),
    staleTime: 30 * 1000,
  });

  const { data: experts = [] } = useQuery({
    queryKey: ['admin-experts'],
    queryFn: async () => asArray<{ id: number }>(await api.get('/users/manage/?role=expert')),
  });

  const filteredOrders = useMemo(
    () =>
      orders.filter((o) => {
        const d = new Date(o.created_at);
        return d >= from && d <= to;
      }),
    [orders, from, to]
  );

  const deposits = filteredOrders.reduce((s, o) => {
    const val = parseFloat(o.amount_paid);
    return s + (Number.isNaN(val) ? 0 : val);
  }, 0);

  const activeOrdersCount = orders.filter((o) =>
    ['payment_verified', 'in_progress'].includes(o.status)
  ).length;

  const lowStockItems = useMemo(() => {
    return serverProducts
      .filter((p) => {
        const qty = typeof p.stock_quantity === 'number' ? p.stock_quantity : 0;
        return p.status === 'out_of_stock' || qty <= 2;
      })
      .map((p) => ({
        id: String(p.id),
        name: p.name,
        stockNote:
          p.status === 'out_of_stock' || (p.stock_quantity ?? 0) <= 0
            ? 'Out of stock'
            : `Stock: ${p.stock_quantity}`,
      }));
  }, [serverProducts]);

  const activeProductsCount = serverProducts.filter(
    (p) => p.is_active && p.status === 'active'
  ).length;

  const statusBreakdown = useMemo(() => {
    const map: Record<string, number> = {};
    filteredOrders.forEach((o) => {
      map[o.status] = (map[o.status] || 0) + 1;
    });
    return map;
  }, [filteredOrders]);

  const maxStatus = Math.max(1, ...Object.values(statusBreakdown));
  const needsAttention = orders.filter((o) =>
    ['pending_payment', 'payment_submitted'].includes(o.status)
  );

  const revenue = parseFloat(analytics?.totals.revenue || '0') || 0;
  const isLoading = (analyticsLoading || ordersLoading || productsLoading) && !analytics;

  return (
    <div>
      <AdminPageHeader
        title="Overview"
        description="Platform activity across a customizable time period."
        actions={
          <PeriodFilter
            value={period}
            onChange={setPeriod}
            customFrom={customFrom}
            customTo={customTo}
            onCustomFromChange={setCustomFrom}
            onCustomToChange={setCustomTo}
          />
        }
      />

      {isLoading ? (
        <LoadingState label="Loading overview" className="py-20" />
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-8">
            <StatCard
              label="Completed Revenue"
              value={formatEtb(revenue)}
              hint={`${analytics?.totals.completed_orders ?? 0} completed · ${analytics?.totals.orders ?? filteredOrders.length} orders`}
              icon={DollarSign}
            />
            <StatCard
              label="Deposits Received"
              value={formatEtb(deposits)}
              hint="Amount paid on orders in period"
              icon={ShoppingBag}
            />
            <StatCard
              label="Active Orders"
              value={String(activeOrdersCount)}
              hint="Verified or in progress (open)"
              icon={Clock}
            />
            <StatCard
              label="Low / Out of Stock"
              value={String(lowStockItems.length)}
              hint={
                analytics?.totals.pending_custom_orders
                  ? `${analytics.totals.pending_custom_orders} custom pending review`
                  : 'Stock ≤ 2 or out of stock'
              }
              icon={Package}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-[28px] border border-[#EFEBE4] bg-[#FDFBF7] p-6 sm:p-8">
              <h3 className="font-serif text-2xl text-[#2C302E] mb-6">Orders by Status</h3>
              <div className="space-y-4">
                {Object.keys(statusBreakdown).length === 0 && (
                  <p className="text-sm font-medium text-[#2C302E]/50">No orders in this period.</p>
                )}
                {Object.entries(statusBreakdown).map(([status, count]) => (
                  <div key={status} className="space-y-2">
                    <div className="flex items-center justify-between gap-3">
                      <StatusBadge status={status as OrderStatus} />
                      <span className="font-mono text-sm font-bold text-[#2C302E]">{count}</span>
                    </div>
                    <div className="h-2 rounded-full bg-[#EFEBE4] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#B85D43]"
                        style={{ width: `${(count / maxStatus) * 100}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
              <p className="mt-6 text-xs font-medium text-[#2C302E]/50">
                {experts.length} experts · {activeProductsCount} active products
                {analytics?.totals.pending_custom_orders
                  ? ` · ${analytics.totals.pending_custom_orders} custom pending`
                  : ''}
              </p>
            </div>

            <div className="rounded-[28px] border border-[#EFEBE4] bg-[#FDFBF7] p-6 sm:p-8 space-y-6">
              <div className="flex items-center justify-between">
                <h3 className="font-serif text-2xl text-[#2C302E]">Needs Attention</h3>
                <AlertTriangle className="w-5 h-5 text-[#B85D43]" />
              </div>

              <div className="space-y-3">
                {needsAttention.length === 0 && (
                  <p className="text-sm font-medium text-[#2C302E]/50">All clear for now.</p>
                )}
                {needsAttention.map((order) => (
                  <div
                    key={order.id}
                    className="flex items-center justify-between gap-3 p-4 rounded-2xl bg-[#EFEBE4]/50 border border-[#EFEBE4]"
                  >
                    <div>
                      <p className="font-mono text-xs font-bold uppercase tracking-widest">
                        #{order.id}
                      </p>
                      <p className="text-xs font-medium text-[#2C302E]/50 mt-1">
                        {formatEtb(order.amount_paid)} paid of {formatEtb(order.total_price)}
                      </p>
                    </div>
                    <StatusBadge status={order.status as OrderStatus} />
                  </div>
                ))}
              </div>

              {lowStockItems.length > 0 && (
                <div className="pt-4 border-t border-[#EFEBE4] space-y-3">
                  <p className="text-[10px] uppercase tracking-widest font-bold text-[#D4A373]">
                    Attention / Low Stock
                  </p>
                  {lowStockItems.slice(0, 4).map((p) => (
                    <div key={p.id} className="flex items-center justify-between text-sm font-medium">
                      <span className="truncate pr-3">{p.name}</span>
                      <span className="font-mono font-bold text-[#B85D43]">{p.stockNote}</span>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap gap-4">
                <Link
                  href="/admin/orders"
                  className="inline-flex text-[10px] uppercase tracking-widest font-bold text-[#B85D43] hover:underline"
                >
                  Open Orders →
                </Link>
                <Link
                  href="/admin/custom-orders"
                  className="inline-flex text-[10px] uppercase tracking-widest font-bold text-[#B85D43] hover:underline"
                >
                  Custom Orders →
                </Link>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
