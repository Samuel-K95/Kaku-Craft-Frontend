'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Check, Minus, Plus, Search, Trash2, UserPlus, Users } from 'lucide-react';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { adminInputClass, adminLabelClass } from '@/components/admin/formStyles';
import { Checkbox } from '@/components/ui/checkbox';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { api, normalizeError } from '@/lib/api';
import { toast } from '@/lib/toast';
import { FALLBACK_PRODUCT_IMAGE } from '@/lib/adminProducts';
import {
  ADMIN_ORDER_CHANNELS,
  ADMIN_PAYMENT_METHODS,
  AdminCreateOrderPayload,
  CHANNEL_LABELS,
  PAYMENT_METHOD_LABELS,
} from '@/lib/adminOrders';
import { formatEtb } from '@/lib/money';
import type { ApiManagedUser } from '@/types/discounts';
import type { ApiOrder } from '@/types/orders';
import type { ApiPaginated, ApiProduct } from '@/types/products';

type Channel = AdminCreateOrderPayload['channel'];
type Method = (typeof ADMIN_PAYMENT_METHODS)[number];

interface Line {
  key: string;
  product: ApiProduct;
  size: string;
  quantity: number;
}

const cardClass = 'rounded-[28px] border border-[#EFEBE4] bg-[#FDFBF7] p-6 sm:p-8';
const pillClass = (active: boolean) =>
  `inline-flex items-center gap-2 px-4 py-2 rounded-full text-[10px] uppercase tracking-widest font-bold transition-colors ${
    active ? 'bg-[#B85D43] text-white' : 'text-[#2C302E]/70 hover:bg-[#FDFBF7]'
  }`;

function useDebounced<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

function isShoppable(p: ApiProduct) {
  return p.is_active && (p.status === 'active' || p.status === 'out_of_stock');
}

/** What the customer pays per unit, after any running sale. */
function unitPrice(p: ApiProduct): number {
  return Number(p.sale_price ?? p.price);
}

function isMadeToOrder(p: ApiProduct) {
  return p.status === 'out_of_stock' || p.stock_quantity <= 0;
}

/** Units available for a product/size, or null when made-to-order (no cap). */
function availableUnits(p: ApiProduct, size: string): number | null {
  if (isMadeToOrder(p)) return null;
  if (size && p.size_variants.length > 0) {
    return p.size_variants.find((v) => v.size === size)?.stock_quantity ?? 0;
  }
  return p.stock_quantity;
}

function lineError(line: Line): string | null {
  if (line.product.size_variants.length > 0 && !line.size) return 'Pick a size';
  const available = availableUnits(line.product, line.size);
  if (available !== null && line.quantity > available) return `Only ${available} available`;
  return null;
}

export default function AdminNewOrderPage() {
  const router = useRouter();
  const queryClient = useQueryClient();

  // Customer
  const [customerMode, setCustomerMode] = useState<'existing' | 'new'>('existing');
  const [customerSearch, setCustomerSearch] = useState('');
  const [selectedCustomer, setSelectedCustomer] = useState<ApiManagedUser | null>(null);
  const [newCustomer, setNewCustomer] = useState({ full_name: '', phone: '', email: '' });
  const debouncedCustomerSearch = useDebounced(customerSearch.trim());

  // Items
  const [productSearch, setProductSearch] = useState('');
  const [lines, setLines] = useState<Line[]>([]);
  const debouncedProductSearch = useDebounced(productSearch.trim());

  // Details + payment
  const [channel, setChannel] = useState<Channel>('phone');
  const [shippingAddress, setShippingAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [recordPayment, setRecordPayment] = useState(false);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<Method>('cash');
  const [paymentNote, setPaymentNote] = useState('');
  const [submitError, setSubmitError] = useState('');

  const { data: customers = [], isFetching: customersLoading } = useQuery({
    queryKey: ['admin-order-customers', debouncedCustomerSearch],
    queryFn: () => {
      const q = new URLSearchParams({ role: 'customer' });
      if (debouncedCustomerSearch) q.set('search', debouncedCustomerSearch);
      return api.get<ApiManagedUser[]>(`/users/manage/?${q.toString()}`);
    },
    enabled: customerMode === 'existing' && !selectedCustomer,
    placeholderData: keepPreviousData,
  });

  const { data: productPage, isFetching: productsLoading } = useQuery({
    queryKey: ['admin-order-products', debouncedProductSearch],
    queryFn: () => {
      const q = new URLSearchParams({ page: '1', page_size: '10' });
      if (debouncedProductSearch) q.set('search', debouncedProductSearch);
      return api.get<ApiPaginated<ApiProduct>>(`/products/items/?${q.toString()}`);
    },
    placeholderData: keepPreviousData,
  });
  const products = productPage?.results ?? [];

  const subtotal = useMemo(
    () => lines.reduce((sum, l) => sum + unitPrice(l.product) * l.quantity, 0),
    [lines]
  );
  const deposit = Math.round(subtotal * 50) / 100;

  const addProduct = (product: ApiProduct) => {
    setLines((prev) => {
      const needsSize = product.size_variants.length > 0;
      const existing = !needsSize && prev.find((l) => l.product.id === product.id);
      if (existing) {
        return prev.map((l) => (l.key === existing.key ? { ...l, quantity: l.quantity + 1 } : l));
      }
      return [...prev, { key: `${product.id}-${Date.now()}`, product, size: '', quantity: 1 }];
    });
  };

  const updateLine = (key: string, patch: Partial<Line>) =>
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  const removeLine = (key: string) => setLines((prev) => prev.filter((l) => l.key !== key));

  const customerReady =
    customerMode === 'existing' ? !!selectedCustomer : newCustomer.full_name.trim().length > 0;
  const linesReady = lines.length > 0 && lines.every((l) => !lineError(l));
  const paymentValue = Number(paymentAmount);
  const paymentReady =
    !recordPayment || (Number.isFinite(paymentValue) && paymentValue > 0 && paymentValue <= subtotal);
  const canSubmit = customerReady && linesReady && paymentReady;

  const createOrder = useMutation({
    mutationFn: (payload: AdminCreateOrderPayload) =>
      api.post<ApiOrder>('/orders/admin-create/', payload),
    onSuccess: (order) => {
      void queryClient.invalidateQueries({ queryKey: ['admin-orders'] });
      void queryClient.invalidateQueries({ queryKey: ['admin-products'] });
      void queryClient.invalidateQueries({ queryKey: ['products'] });
      toast.success(`Order #${order.id} created.`, 'Order placed');
      router.push('/admin/orders');
    },
    onError: (err) => {
      const msg = normalizeError(err);
      setSubmitError(msg);
      toast.error(msg, 'Couldn’t create order');
    },
  });

  const handleSubmit = () => {
    if (!canSubmit) return;
    setSubmitError('');
    const payload: AdminCreateOrderPayload = {
      items: lines.map((l) => ({
        product_id: l.product.id,
        size: l.size || undefined,
        quantity: l.quantity,
      })),
      channel,
      shipping_address: shippingAddress.trim(),
      notes: notes.trim(),
    };
    if (customerMode === 'existing' && selectedCustomer) {
      payload.customer_id = selectedCustomer.id;
    } else {
      payload.new_customer = {
        full_name: newCustomer.full_name.trim(),
        phone: newCustomer.phone.trim(),
        email: newCustomer.email.trim(),
      };
    }
    if (recordPayment) {
      payload.payment = {
        amount: paymentValue.toFixed(2),
        method: paymentMethod,
        note: paymentNote.trim(),
      };
    }
    createOrder.mutate(payload);
  };

  return (
    <div>
      <Link
        href="/admin/orders"
        className="inline-flex items-center gap-1.5 mb-6 text-[10px] uppercase tracking-widest font-bold text-[#2C302E]/60 hover:text-[#B85D43] transition-colors group"
      >
        <ArrowLeft className="w-3.5 h-3.5 transition-transform group-hover:-translate-x-1" />
        Back to orders
      </Link>

      <AdminPageHeader
        eyebrow="Orders"
        title="New Order"
        description="Enter an order taken by phone, social media or in person. It follows the same stock, deposit and production rules as online orders."
      />

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] gap-6 items-start">
        <div className="space-y-6">
          {/* CUSTOMER */}
          <section className={cardClass}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
              <h2 className="font-serif text-2xl text-[#2C302E]">Customer</h2>
              <div className="inline-flex items-center gap-1 p-1 rounded-full bg-[#EFEBE4]/85">
                <button
                  type="button"
                  className={pillClass(customerMode === 'existing')}
                  onClick={() => setCustomerMode('existing')}
                >
                  <Users className="w-3.5 h-3.5" /> Existing
                </button>
                <button
                  type="button"
                  className={pillClass(customerMode === 'new')}
                  onClick={() => setCustomerMode('new')}
                >
                  <UserPlus className="w-3.5 h-3.5" /> New
                </button>
              </div>
            </div>

            {customerMode === 'existing' ? (
              selectedCustomer ? (
                <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#52796F]/30 bg-[#52796F]/5 px-5 py-4">
                  <div className="min-w-0">
                    <p className="font-bold text-[#2C302E] truncate">{selectedCustomer.full_name}</p>
                    <p className="text-xs text-[#2C302E]/60 truncate">
                      {[
                        selectedCustomer.phone,
                        selectedCustomer.has_placeholder_email ? null : selectedCustomer.email,
                      ]
                        .filter(Boolean)
                        .join(' · ') || 'No contact details'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedCustomer(null)}
                    className="text-[10px] uppercase tracking-widest font-bold text-[#B85D43] hover:underline"
                  >
                    Change
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="relative">
                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-[#2C302E]/40" />
                    <input
                      value={customerSearch}
                      onChange={(e) => setCustomerSearch(e.target.value)}
                      placeholder="Search by name, email or phone"
                      className={`${adminInputClass} pl-11`}
                    />
                  </div>
                  <div
                    className={`max-h-72 overflow-y-auto rounded-2xl border border-[#EFEBE4] divide-y divide-[#EFEBE4] transition-opacity ${
                      customersLoading ? 'opacity-60' : ''
                    }`}
                  >
                    {customers.length === 0 ? (
                      <p className="px-5 py-4 text-sm text-[#2C302E]/50">
                        {customersLoading ? (
                          <LoadingSpinner size="sm" />
                        ) : (
                          'No customers found. Switch to “New” to add one.'
                        )}
                      </p>
                    ) : (
                      customers.slice(0, 20).map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setSelectedCustomer(c)}
                          className="w-full text-left px-5 py-3 hover:bg-[#EFEBE4]/50 transition-colors"
                        >
                          <p className="text-sm font-bold text-[#2C302E]">{c.full_name}</p>
                          <p className="text-xs text-[#2C302E]/55">
                            {[c.phone, c.has_placeholder_email ? null : c.email]
                              .filter(Boolean)
                              .join(' · ') || 'No contact details'}
                          </p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className={adminLabelClass}>Full name *</label>
                  <input
                    value={newCustomer.full_name}
                    onChange={(e) => setNewCustomer((c) => ({ ...c, full_name: e.target.value }))}
                    className={adminInputClass}
                    placeholder="e.g. Hanna Bekele"
                  />
                </div>
                <div>
                  <label className={adminLabelClass}>Phone</label>
                  <input
                    value={newCustomer.phone}
                    onChange={(e) => setNewCustomer((c) => ({ ...c, phone: e.target.value }))}
                    className={adminInputClass}
                    placeholder="+251 9…"
                    inputMode="tel"
                  />
                </div>
                <div>
                  <label className={adminLabelClass}>Email (optional)</label>
                  <input
                    type="email"
                    value={newCustomer.email}
                    onChange={(e) => setNewCustomer((c) => ({ ...c, email: e.target.value }))}
                    className={adminInputClass}
                    placeholder="Leave blank if they don't have one"
                  />
                </div>
                <p className="sm:col-span-2 text-xs text-[#2C302E]/55">
                  A customer account is created for them. Without an email they won&apos;t receive
                  email notifications or be able to sign in.
                </p>
              </div>
            )}
          </section>

          {/* ITEMS */}
          <section className={cardClass}>
            <h2 className="font-serif text-2xl text-[#2C302E] mb-5">Items</h2>

            {lines.length > 0 && (
              <div className="mb-6 space-y-3">
                {lines.map((line) => {
                  const error = lineError(line);
                  const available = availableUnits(line.product, line.size);
                  return (
                    <div
                      key={line.key}
                      className={`flex flex-col sm:flex-row sm:items-center gap-3 rounded-2xl border px-4 py-3 ${
                        error ? 'border-[#B85D43]/40 bg-[#B85D43]/5' : 'border-[#EFEBE4]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <div className="relative w-12 h-12 rounded-xl overflow-hidden bg-[#EFEBE4] shrink-0">
                          <Image
                            src={line.product.images?.[0]?.image || FALLBACK_PRODUCT_IMAGE}
                            alt={line.product.name}
                            fill
                            sizes="48px"
                            className="object-cover"
                          />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[#2C302E] truncate">{line.product.name}</p>
                          <p className="text-xs text-[#2C302E]/55">
                            {formatEtb(unitPrice(line.product))} each
                            {line.product.discount && (
                              <span className="text-[#B85D43] font-bold">
                                {' '}
                                (−{Number(line.product.discount.percent)}% from {formatEtb(line.product.price)})
                              </span>
                            )}
                            {available === null ? ' · Made to order' : ` · ${available} in stock`}
                          </p>
                          {error && <p className="text-xs font-bold text-[#B85D43] mt-0.5">{error}</p>}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {line.product.size_variants.length > 0 && (
                          <Select
                            value={line.size || undefined}
                            onValueChange={(size) => updateLine(line.key, { size })}
                          >
                            <SelectTrigger className="w-40" aria-label="Size">
                              <SelectValue placeholder="Size…" />
                            </SelectTrigger>
                            <SelectContent>
                              {line.product.size_variants.map((v) => (
                                <SelectItem key={v.size} value={v.size}>
                                  {v.size}
                                  {isMadeToOrder(line.product) ? '' : ` · ${v.stock_quantity} left`}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )}
                        <div className="inline-flex items-center rounded-full border border-[#EFEBE4] bg-white">
                          <button
                            type="button"
                            aria-label="Decrease quantity"
                            onClick={() =>
                              updateLine(line.key, { quantity: Math.max(1, line.quantity - 1) })
                            }
                            className="p-2 text-[#2C302E]/60 hover:text-[#2C302E]"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-8 text-center font-mono text-sm font-bold">{line.quantity}</span>
                          <button
                            type="button"
                            aria-label="Increase quantity"
                            onClick={() => updateLine(line.key, { quantity: line.quantity + 1 })}
                            className="p-2 text-[#2C302E]/60 hover:text-[#2C302E]"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <span className="w-28 text-right font-mono text-sm font-bold">
                          {formatEtb(unitPrice(line.product) * line.quantity)}
                        </span>
                        <button
                          type="button"
                          aria-label="Remove item"
                          onClick={() => removeLine(line.key)}
                          className="p-2 rounded-full text-[#2C302E]/40 hover:text-[#B85D43] hover:bg-[#B85D43]/10"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="relative mb-3">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-[#2C302E]/40" />
              <input
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                placeholder="Search products to add"
                className={`${adminInputClass} pl-11`}
              />
            </div>
            <div
              className={`grid grid-cols-1 sm:grid-cols-2 gap-2 transition-opacity ${
                productsLoading ? 'opacity-60' : ''
              }`}
            >
              {products.length === 0 && (
                <p className="text-sm text-[#2C302E]/50 py-3">
                  {productsLoading ? (
                    <LoadingSpinner size="sm" />
                  ) : (
                    'No products match.'
                  )}
                </p>
              )}
              {products.map((p) => {
                const shoppable = isShoppable(p);
                return (
                  <button
                    key={p.id}
                    type="button"
                    disabled={!shoppable}
                    onClick={() => addProduct(p)}
                    className="flex items-center gap-3 rounded-2xl border border-[#EFEBE4] px-3 py-2.5 text-left hover:border-[#D4A373] hover:bg-[#EFEBE4]/40 transition-colors disabled:opacity-45 disabled:hover:border-[#EFEBE4] disabled:hover:bg-transparent disabled:cursor-not-allowed"
                  >
                    <div className="relative w-10 h-10 rounded-lg overflow-hidden bg-[#EFEBE4] shrink-0">
                      <Image
                        src={p.images?.[0]?.image || FALLBACK_PRODUCT_IMAGE}
                        alt={p.name}
                        fill
                        sizes="40px"
                        className="object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-[#2C302E] truncate">{p.name}</p>
                      <p className="text-xs text-[#2C302E]/55">
                        {formatEtb(unitPrice(p))}
                        {p.discount && (
                          <span className="text-[#B85D43] font-bold"> −{Number(p.discount.percent)}%</span>
                        )}{' '}
                        ·{' '}
                        {!shoppable
                          ? 'Not for sale'
                          : isMadeToOrder(p)
                            ? 'Made to order'
                            : `${p.stock_quantity} in stock`}
                      </p>
                    </div>
                    {shoppable && <Plus className="w-4 h-4 text-[#B85D43] shrink-0" />}
                  </button>
                );
              })}
            </div>
          </section>

          {/* DETAILS */}
          <section className={cardClass}>
            <h2 className="font-serif text-2xl text-[#2C302E] mb-5">Details</h2>
            <div className="space-y-4">
              <div>
                <label className={adminLabelClass}>Order came in via</label>
                <div className="flex flex-wrap gap-2">
                  {ADMIN_ORDER_CHANNELS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setChannel(c)}
                      className={`px-4 py-2 rounded-full border text-[10px] uppercase tracking-widest font-bold transition-colors ${
                        channel === c
                          ? 'border-[#B85D43] bg-[#B85D43] text-white'
                          : 'border-[#EFEBE4] text-[#2C302E]/70 hover:border-[#D4A373]'
                      }`}
                    >
                      {CHANNEL_LABELS[c]}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className={adminLabelClass}>Delivery address</label>
                <textarea
                  value={shippingAddress}
                  onChange={(e) => setShippingAddress(e.target.value)}
                  rows={2}
                  className={adminInputClass}
                  placeholder="Leave blank for pickup"
                />
              </div>
              <div>
                <label className={adminLabelClass}>Notes</label>
                <input
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className={adminInputClass}
                  placeholder="Colors, measurements, gift wrap…"
                />
              </div>
            </div>
          </section>
        </div>

        {/* SUMMARY */}
        <aside className={`${cardClass} lg:sticky lg:top-6 space-y-5`}>
          <h2 className="font-serif text-2xl text-[#2C302E]">Summary</h2>

          <div className="space-y-2 font-mono text-sm">
            <div className="flex justify-between">
              <span className="text-[#2C302E]/60">
                Subtotal ({lines.reduce((n, l) => n + l.quantity, 0)} items)
              </span>
              <span className="font-bold">{formatEtb(subtotal)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#2C302E]/60">50% deposit</span>
              <span className="font-bold text-[#B85D43]">{formatEtb(deposit)}</span>
            </div>
            <p className="text-xs font-sans text-[#2C302E]/50">
              Running sales are applied automatically.
            </p>
          </div>

          <div className="border-t border-[#EFEBE4] pt-5 space-y-4">
            <label className="flex items-center gap-3 cursor-pointer select-none">
              <Checkbox
                checked={recordPayment}
                onCheckedChange={(checked) => setRecordPayment(checked === true)}
                aria-label="Payment already received"
              />
              <span className="text-sm font-bold text-[#2C302E]">Payment already received</span>
            </label>

            {recordPayment && (
              <div className="space-y-3">
                <div>
                  <label className={adminLabelClass}>Amount (ETB)</label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={paymentAmount}
                    onChange={(e) => setPaymentAmount(e.target.value)}
                    className={adminInputClass}
                  />
                  <div className="flex gap-2 mt-2">
                    <button
                      type="button"
                      onClick={() => setPaymentAmount(deposit.toFixed(2))}
                      disabled={subtotal <= 0}
                      className="px-3 py-1.5 rounded-full border border-[#EFEBE4] text-[10px] uppercase tracking-widest font-bold text-[#2C302E]/70 hover:border-[#D4A373] disabled:opacity-40"
                    >
                      Deposit
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentAmount(subtotal.toFixed(2))}
                      disabled={subtotal <= 0}
                      className="px-3 py-1.5 rounded-full border border-[#EFEBE4] text-[10px] uppercase tracking-widest font-bold text-[#2C302E]/70 hover:border-[#D4A373] disabled:opacity-40"
                    >
                      Full
                    </button>
                  </div>
                  {paymentAmount && !paymentReady && (
                    <p className="text-xs font-bold text-[#B85D43] mt-1.5">
                      Enter an amount between 0 and {formatEtb(subtotal)}.
                    </p>
                  )}
                </div>
                <div>
                  <label className={adminLabelClass}>Method</label>
                  <Select
                    value={paymentMethod}
                    onValueChange={(v) => setPaymentMethod(v as Method)}
                  >
                    <SelectTrigger aria-label="Payment method">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {ADMIN_PAYMENT_METHODS.map((m) => (
                        <SelectItem key={m} value={m}>
                          {PAYMENT_METHOD_LABELS[m]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <label className={adminLabelClass}>Reference / note</label>
                  <input
                    value={paymentNote}
                    onChange={(e) => setPaymentNote(e.target.value)}
                    className={adminInputClass}
                    placeholder="e.g. Telebirr ref 8XK29…"
                  />
                </div>
                <p className="text-xs text-[#2C302E]/55">
                  Recorded payments count immediately. Once the deposit is covered the order is
                  ready for production.
                </p>
              </div>
            )}
          </div>

          {submitError && (
            <div className="rounded-2xl bg-[#B85D43]/10 border border-[#B85D43]/20 px-4 py-3 text-xs font-medium text-[#B85D43]">
              {submitError}
            </div>
          )}

          <button
            type="button"
            onClick={handleSubmit}
            disabled={!canSubmit || createOrder.isPending}
            className="w-full inline-flex items-center justify-center gap-2 py-4 rounded-full bg-[#2C302E] text-white text-xs uppercase tracking-widest font-bold hover:bg-[#B85D43] transition-colors disabled:opacity-40 disabled:hover:bg-[#2C302E]"
          >
            {createOrder.isPending ? (
              <LoadingSpinner size="sm" className="text-white" />
            ) : (
              <Check className="w-4 h-4" />
            )}
            {createOrder.isPending ? 'Creating…' : 'Create Order'}
          </button>
          {!canSubmit && (
            <p className="text-xs text-center text-[#2C302E]/50">
              {!customerReady
                ? 'Choose or add a customer.'
                : lines.length === 0
                  ? 'Add at least one product.'
                  : !linesReady
                    ? 'Fix the highlighted items.'
                    : 'Check the payment amount.'}
            </p>
          )}
        </aside>
      </div>
    </div>
  );
}
