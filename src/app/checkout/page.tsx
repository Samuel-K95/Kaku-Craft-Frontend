'use client';

import React, { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { UploadCloud, CheckCircle, Info } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { useCart, LocalCartItem } from '@/context/CartContext';
import { useAuth } from '@/context/AuthContext';
import { ApiError, api, normalizeError } from '@/lib/api';
import { ApiOrder, ApiPaymentProof } from '@/types/orders';
import {
  availabilityLabel,
  cartFulfillmentNote,
  cartMaxWaitDays,
  deliveryLabel,
  isInStock,
} from '@/lib/stock';
import { formatEtb } from '@/lib/money';
import { getPaymentMethod, PaymentMethodId } from '@/lib/payment-methods';
import { PaymentMethodPicker } from '@/components/checkout/PaymentMethodPicker';

const CHECKOUT_PENDING_KEY = 'kaku_checkout_pending_v1';

type PendingCheckout = {
  orderId: number;
  snapshot: LocalCartItem[];
};

function readPendingCheckout(): PendingCheckout | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(CHECKOUT_PENDING_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PendingCheckout;
    if (!parsed?.orderId || !Array.isArray(parsed.snapshot)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writePendingCheckout(payload: PendingCheckout | null) {
  if (typeof window === 'undefined') return;
  try {
    if (!payload) {
      window.sessionStorage.removeItem(CHECKOUT_PENDING_KEY);
      return;
    }
    window.sessionStorage.setItem(CHECKOUT_PENDING_KEY, JSON.stringify(payload));
  } catch {
    // ignore quota / private mode
  }
}

export default function CheckoutPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const {
    items: cartItems,
    totalPrice,
    depositRequired,
    isCartLoading,
    hasUnsyncedGuestLines,
    retryGuestCartMerge,
    emptyCartAfterCheckout,
  } = useCart();
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [createdOrder, setCreatedOrder] = useState<ApiOrder | null>(null);
  const [orderSnapshot, setOrderSnapshot] = useState<LocalCartItem[]>([]);
  const [restoring, setRestoring] = useState(true);
  const mergeRetryRef = useRef(false);

  // Form State
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [email, setEmail] = useState(user?.email || '');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodId>('telebirr');
  const [transactionRef, setTransactionRef] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [discountCode, setDiscountCode] = useState('');
  const [discountPreview, setDiscountPreview] = useState<{
    savings: number;
    total: number;
    code: string;
  } | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user) return;
    setFullName((prev) => prev || user.fullName || '');
    setEmail((prev) => prev || user.email || '');
  }, [user]);

  // Guests must sign in first; keep cart in localStorage and return here after auth.
  useEffect(() => {
    if (authLoading) return;
    if (isAuthenticated) return;
    router.replace(`/signin?next=${encodeURIComponent('/checkout')}`);
  }, [authLoading, isAuthenticated, router]);

  // One-shot retry if a prior guest→server cart merge failed (e.g. trailing-slash 500).
  useEffect(() => {
    if (!isAuthenticated || isCartLoading || !hasUnsyncedGuestLines || mergeRetryRef.current) {
      return;
    }
    mergeRetryRef.current = true;
    retryGuestCartMerge();
  }, [isAuthenticated, isCartLoading, hasUnsyncedGuestLines, retryGuestCartMerge]);

  // Resume deposit step after refresh (order create already cleared the cart).
  useEffect(() => {
    if (authLoading) return;
    if (!isAuthenticated) {
      setRestoring(false);
      return;
    }
    const pending = readPendingCheckout();
    if (!pending) {
      setRestoring(false);
      return;
    }
    let cancelled = false;
    setRestoring(true);
    void (async () => {
      try {
        const order = await api.get<ApiOrder>(`/orders/${pending.orderId}/`);
        if (cancelled) return;
        if (
          order.status === 'pending_payment' ||
          order.status === 'payment_submitted'
        ) {
          setCreatedOrder(order);
          setOrderSnapshot(pending.snapshot);
          setStep(2);
        } else {
          writePendingCheckout(null);
        }
      } catch (err) {
        // Drop resume only on terminal missing order; keep key on transient network errors.
        if (err instanceof ApiError && (err.status === 404 || err.status === 403)) {
          writePendingCheckout(null);
        }
      } finally {
        if (!cancelled) setRestoring(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authLoading, isAuthenticated]);

  const summaryItems = step === 1 ? cartItems : orderSnapshot.length ? orderSnapshot : cartItems;
  const snapshotTotal = summaryItems.reduce(
    (sum, item) => sum + item.product.price * item.quantity,
    0
  );
  const subtotal =
    createdOrder != null
      ? Number(createdOrder.total_price)
      : step === 1
        ? totalPrice
        : snapshotTotal;
  const payableTotal =
    createdOrder != null
      ? Number(createdOrder.total_price)
      : discountPreview?.total ?? subtotal;
  const payableDeposit =
    createdOrder != null
      ? Number(createdOrder.deposit_required)
      : payableTotal * 0.5;
  const { maxDays, hasPreOrder } = cartMaxWaitDays(summaryItems);

  const applyDiscount = async () => {
    setError('');
    if (!discountCode.trim()) {
      setDiscountPreview(null);
      return;
    }
    try {
      const resolveId = (id: string | number | undefined, apiId?: number) => {
        if (typeof apiId === 'number' && Number.isFinite(apiId)) return apiId;
        const n = Number(id);
        if (!Number.isNaN(n) && String(n) === String(id).trim()) return n;
        return null;
      };
      const productIds = cartItems
        .map((i) => resolveId(i.product.id, i.product.apiId))
        .filter((id): id is number => id != null);
      const quantities = cartItems
        .filter((i) => resolveId(i.product.id, i.product.apiId) != null)
        .map((i) => i.quantity);
      const res = await api.post<{
        savings?: string | number;
        total?: string | number;
        code: string;
        valid?: boolean;
      }>(
        '/discounts/validate/',
        { code: discountCode.trim(), product_ids: productIds, quantities },
        { requiresAuth: false }
      );
      if (res.total !== undefined && res.savings !== undefined) {
        setDiscountPreview({
          code: res.code,
          savings: typeof res.savings === 'string' ? parseFloat(res.savings) : res.savings,
          total: typeof res.total === 'string' ? parseFloat(res.total) : res.total,
        });
      } else {
        setDiscountPreview(null);
        setError('Discount is valid but needs cart products to preview.');
      }
    } catch (err) {
      setDiscountPreview(null);
      setError(normalizeError(err));
    }
  };

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!isAuthenticated) {
      router.replace(`/signin?next=${encodeURIComponent('/checkout')}`);
      return;
    }

    if (isCartLoading) {
      setError('Your bag is still syncing. Please wait a moment and try again.');
      return;
    }

    if (hasUnsyncedGuestLines) {
      setError(
        'Some bag items are not synced to your account yet. Remove them or re-add from the shop before checkout.'
      );
      return;
    }

    if (cartItems.length === 0) {
      setError('Your cart is empty.');
      return;
    }

    setLoading(true);
    try {
      const snapshot = [...cartItems];
      const order = await api.post<ApiOrder>('/orders/', {
        shipping_address: `${fullName} — ${address}`,
        notes: notes ? `${notes} (Contact: ${email})` : `Contact: ${email}`,
        discount_code: discountCode.trim() || undefined,
      });
      // Backend already deleted cart lines — mirror immediately so the bag is empty
      // while we keep `snapshot` for the deposit step UI.
      emptyCartAfterCheckout();
      setCreatedOrder(order);
      setOrderSnapshot(snapshot);
      writePendingCheckout({ orderId: order.id, snapshot });
      void queryClient.invalidateQueries({ queryKey: ['orders'] });
      setStep(2);
    } catch (err) {
      setError(normalizeError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setFile(e.target.files[0]);
    }
  };

  const handleSubmitProof = async () => {
    if (!createdOrder) {
      setError('No order found. Please return to shipping details.');
      return;
    }
    if (!file) {
      setError('Please upload a screenshot of your Telebirr or CBE payment confirmation.');
      return;
    }
    if (!file.type.startsWith('image/')) {
      setError('Payment proof must be an image (JPG, PNG, or WebP).');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Payment proof must be 5MB or smaller.');
      return;
    }

    setError('');
    setLoading(true);

    try {
      const method = getPaymentMethod(paymentMethod);
      const noteParts = [
        `Paid via ${method.label}`,
        `${method.accountLabel}: ${method.accountValue}`,
      ];
      if (transactionRef.trim()) {
        noteParts.push(`Ref: ${transactionRef.trim()}`);
      }

      const formData = new FormData();
      formData.append('image', file);
      formData.append(
        'amount',
        (createdOrder
          ? Number(createdOrder.deposit_required ?? payableDeposit)
          : payableDeposit
        ).toFixed(2)
      );
      formData.append('kind', 'deposit');
      formData.append('note', noteParts.join(' · '));

      await api.upload<ApiPaymentProof>(`/orders/${createdOrder.id}/payment-proofs/`, formData);

      // Cart was emptied at order create. Do not clear again — items added while
      // waiting on deposit proof must stay in the bag.
      writePendingCheckout(null);
      void queryClient.invalidateQueries({ queryKey: ['orders'] });
      setStep(3);
    } catch (err) {
      setError(normalizeError(err));
    } finally {
      setLoading(false);
    }
  };

  if (
    (authLoading || !isAuthenticated || isCartLoading || restoring) &&
    step === 1 &&
    !createdOrder
  ) {
    const signingIn = !authLoading && !isAuthenticated;
    return (
      <main className="min-h-[70vh] flex flex-col items-center justify-center text-center space-y-4 px-4">
        <h1 className="font-serif text-3xl sm:text-4xl text-[#2C302E]">
          {signingIn
            ? 'Sign in to continue'
            : authLoading || restoring
              ? 'Restoring checkout…'
              : 'Loading cart…'}
        </h1>
        <p className="text-sm text-[#2C302E]/60 max-w-sm">
          {signingIn
            ? 'You need an account to place an order. Taking you to sign in — your cart stays intact.'
            : authLoading || restoring
              ? 'Looking for an open deposit step from this session.'
              : 'Pulling your bag from the studio.'}
        </p>
        {signingIn && (
          <Link
            href={`/signin?next=${encodeURIComponent('/checkout')}`}
            className="mt-2 bg-[#2C302E] text-white px-8 py-3.5 rounded-full font-serif text-xs uppercase tracking-widest hover:bg-[#B85D43] transition-colors"
          >
            Sign in or create account
          </Link>
        )}
      </main>
    );
  }

  if (!authLoading && !restoring && cartItems.length === 0 && step === 1 && !createdOrder) {
    return (
      <main className="min-h-[70vh] flex flex-col items-center justify-center text-center space-y-4 px-4">
        <h1 className="font-serif text-3xl sm:text-4xl text-[#2C302E]">Your Cart is Empty</h1>
        <p className="text-sm text-[#2C302E]/60 max-w-sm">
          Select handcrafted items from our collection before proceeding to checkout.
        </p>
        <Link
          href="/shop"
          className="mt-4 bg-[#2C302E] text-white px-8 py-3.5 rounded-full font-serif text-xs uppercase tracking-widest hover:bg-[#B85D43] transition-colors"
        >
          Explore Collection
        </Link>
      </main>
    );
  }

  return (
    <main className="min-h-screen py-24 px-4 sm:px-6 max-w-6xl mx-auto flex flex-col lg:flex-row gap-12">
      {/* Left Column: Form Flow */}
      <div className="flex-1 space-y-8">
        {/* Progress Tracker */}
        <div className="flex items-center space-x-4 text-xs font-mono tracking-widest uppercase text-[#2C302E]/40 mb-12">
          <span className={step >= 1 ? 'text-[#D4A373] font-bold' : ''}>01. Shipping</span>
          <span className="w-8 h-px bg-[#2C302E]/20" />
          <span className={step >= 2 ? 'text-[#D4A373] font-bold' : ''}>02. Deposit Proof</span>
          <span className="w-8 h-px bg-[#2C302E]/20" />
          <span className={step === 3 ? 'text-[#D4A373] font-bold' : ''}>03. Confirmed</span>
        </div>

        {error && (
          <div className="rounded-2xl bg-[#B85D43]/10 border border-[#B85D43]/20 px-5 py-3.5 text-xs font-medium text-[#B85D43]">
            {error}
          </div>
        )}

        {/* STEP 1: Shipping Details */}
        {step === 1 && (
          <form
            onSubmit={handleCreateOrder}
            className="bg-[#EFEBE4]/80 backdrop-blur-md p-8 md:p-12 rounded-3xl border border-white/20 shadow-sm space-y-8 animate-in fade-in duration-500"
          >
            <div>
              <h1 className="font-serif text-4xl text-[#2C302E] mb-2">Shipping Details</h1>
              <p className="text-sm text-[#2C302E]/60 font-medium">
                Where should we send your order? Timing depends on in-stock vs pre-order items.
              </p>
            </div>

            {!isAuthenticated && (
              <div className="p-4 rounded-2xl bg-[#D4A373]/15 border border-[#D4A373]/30 flex items-center justify-between text-xs">
                <span className="text-[#2C302E] font-medium">Already have an account?</span>
                <Link
                  href="/signin?next=%2Fcheckout"
                  className="font-bold uppercase tracking-wider text-[#B85D43] hover:underline"
                >
                  Sign In
                </Link>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2 md:col-span-2">
                <label className="text-xs uppercase tracking-widest font-bold text-[#2C302E]/60">
                  Full Name
                </label>
                <input
                  required
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full bg-white/50 border border-[#2C302E]/10 rounded-lg px-4 py-3 focus:outline-none focus:border-[#D4A373] transition-colors"
                  placeholder="e.g. Sara Tekle"
                />
              </div>

              <div className="space-y-2 md:col-span-2">
                <label className="text-xs uppercase tracking-widest font-bold text-[#2C302E]/60">
                  Email Address
                </label>
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full bg-white/50 border border-[#2C302E]/10 rounded-lg px-4 py-3 focus:outline-none focus:border-[#D4A373] transition-colors"
                  placeholder="sara@example.com"
                />
              </div>

              <div className="space-y-2 md:col-span-2">
                <label className="text-xs uppercase tracking-widest font-bold text-[#2C302E]/60">
                  Shipping Address
                </label>
                <textarea
                  required
                  rows={3}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full bg-white/50 border border-[#2C302E]/10 rounded-lg px-4 py-3 focus:outline-none focus:border-[#D4A373] transition-colors"
                  placeholder="Street, District, City, Country"
                />
              </div>

              <div className="space-y-2 md:col-span-2">
                <label className="text-xs uppercase tracking-widest font-bold text-[#2C302E]/60">
                  Delivery Notes / Phone
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full bg-white/50 border border-[#2C302E]/10 rounded-lg px-4 py-3 focus:outline-none focus:border-[#D4A373] transition-colors"
                  placeholder="+251 91 123 4567, apartment gate code, etc."
                />
              </div>

              <div className="space-y-2 md:col-span-2">
                <label className="text-xs uppercase tracking-widest font-bold text-[#2C302E]/60">
                  Discount Code
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={discountCode}
                    onChange={(e) => setDiscountCode(e.target.value)}
                    className="flex-1 bg-white/50 border border-[#2C302E]/10 rounded-lg px-4 py-3 focus:outline-none focus:border-[#D4A373] transition-colors"
                    placeholder="e.g. spring-10"
                  />
                  <button
                    type="button"
                    onClick={() => void applyDiscount()}
                    className="px-5 rounded-full bg-[#EFEBE4] border border-[#EFEBE4] text-[10px] uppercase tracking-widest font-bold hover:border-[#D4A373]"
                  >
                    Apply
                  </button>
                </div>
                {discountPreview && (
                  <p className="text-xs font-medium text-[#52796F]">
                    {discountPreview.code}: save {formatEtb(discountPreview.savings)} · new total{' '}
                    {formatEtb(discountPreview.total)}
                  </p>
                )}
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-[#2C302E] text-white rounded-full py-4 font-bold text-sm tracking-widest uppercase hover:bg-[#1a1c1b] transition-colors disabled:opacity-50"
            >
              {loading ? 'Creating Order...' : 'Continue to Payment (50% Deposit)'}
            </button>
          </form>
        )}

        {/* STEP 2: Payment Proof */}
        {step === 2 && (
          <div className="bg-[#EFEBE4]/80 backdrop-blur-md p-8 md:p-12 rounded-3xl border border-white/20 shadow-sm space-y-8 animate-in fade-in slide-in-from-right-8 duration-500">
            <div>
              <h1 className="font-serif text-4xl text-[#2C302E] mb-2">Secure Deposit</h1>
              <p className="text-sm text-[#2C302E]/60 font-medium">
                Pay a 50% deposit now (
                <strong className="text-[#B85D43]">
                  {formatEtb(
                    Number(createdOrder?.deposit_required ?? payableDeposit)
                  )}
                </strong>
                ). After we verify it, in-stock items ship in 1–2 days
                {hasPreOrder ? `; pre-order items start making and take up to about ${maxDays} days` : ''}
                . The remaining 50% is paid on delivery.
              </p>
            </div>

            <PaymentMethodPicker
              value={paymentMethod}
              onChange={setPaymentMethod}
              orderRef={createdOrder?.id}
            />

            <div className="space-y-2">
              <label className="text-xs uppercase tracking-widest font-bold text-[#2C302E]/60">
                Transaction / Reference Number (Optional)
              </label>
              <input
                type="text"
                value={transactionRef}
                onChange={(e) => setTransactionRef(e.target.value)}
                placeholder={
                  paymentMethod === 'telebirr'
                    ? 'e.g. Telebirr txn id from SMS'
                    : 'e.g. CBE FT reference'
                }
                className="w-full bg-white/50 border border-[#2C302E]/10 rounded-lg px-4 py-3 focus:outline-none focus:border-[#D4A373] transition-colors"
              />
            </div>

            <div className="space-y-4">
              <label className="text-xs uppercase tracking-widest font-bold text-[#2C302E]/60">
                Upload Payment Proof <span className="text-[#B85D43]">(required)</span>
              </label>
              <p className="text-xs text-[#2C302E]/55 font-medium -mt-2">
                After you pay with {getPaymentMethod(paymentMethod).shortLabel}, screenshot the
                confirmation and upload it here — same flow as Nalack-style deposit checkout.
              </p>

              <div className="relative border-2 border-dashed border-[#2C302E]/20 rounded-2xl p-8 hover:bg-white/50 hover:border-[#D4A373] transition-colors group cursor-pointer text-center flex flex-col items-center justify-center">
                <input
                  type="file"
                  accept="image/png, image/jpeg, image/jpg"
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  onChange={handleFileUpload}
                />

                {file ? (
                  <div className="space-y-2">
                    <CheckCircle className="w-8 h-8 text-green-600 mx-auto" />
                    <p className="font-mono text-sm text-[#2C302E]">{file.name}</p>
                    <p className="text-xs text-[#2C302E]/50">Click to replace</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="w-12 h-12 rounded-full bg-[#EFEBE4] flex items-center justify-center mx-auto group-hover:scale-110 transition-transform">
                      <UploadCloud className="w-5 h-5 text-[#2C302E]/60" />
                    </div>
                    <div>
                      <p className="font-medium text-[#2C302E]">Click to upload or drag and drop</p>
                      <p className="text-xs text-[#2C302E]/50 mt-1">PNG, JPG up to 5MB</p>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <button
              onClick={handleSubmitProof}
              disabled={!file || loading}
              className="w-full bg-[#B85D43] text-white rounded-full py-4 font-bold text-sm tracking-widest uppercase hover:bg-[#9c4d37] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? 'Submitting Receipt...' : 'Submit Deposit Proof'}
            </button>
            {createdOrder ? (
              <p className="w-full text-center text-xs font-medium text-[#2C302E]/50">
                Order #{createdOrder.id} is ready for deposit — shipping details are locked.
              </p>
            ) : (
              <button
                onClick={() => setStep(1)}
                className="w-full text-center text-xs font-bold uppercase tracking-widest text-[#2C302E]/50 hover:text-[#2C302E] transition-colors"
              >
                Back to Shipping
              </button>
            )}
          </div>
        )}

        {/* STEP 3: Success Confirmation */}
        {step === 3 && (
          <div className="bg-[#EFEBE4]/80 backdrop-blur-md p-12 rounded-3xl border border-white/20 shadow-sm text-center space-y-8 animate-in zoom-in-95 duration-500">
            <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mx-auto">
              <CheckCircle className="w-10 h-10 text-green-600" />
            </div>
            <div>
              <h1 className="font-serif text-4xl text-[#2C302E] mb-4">Order Received</h1>
              <p className="text-[#2C302E]/70 max-w-md mx-auto leading-relaxed font-medium">
                Your deposit proof is under review by our Addis Ababa studio. Once verified,
                in-stock items ship in 1–2 days
                {hasPreOrder ? `, and pre-order pieces will be made (about ${maxDays} days)` : ''}
                . The remaining balance ({formatEtb(payableTotal - payableDeposit)}) is paid upon delivery.
              </p>
            </div>

            <div className="bg-white/50 rounded-2xl p-6 inline-block text-left border border-[#2C302E]/10">
              <p className="text-xs uppercase tracking-widest font-bold text-[#2C302E]/40 mb-1">
                Order Number
              </p>
              <p className="font-mono text-xl text-[#B85D43] font-bold">
                #ORD-KAKU-{createdOrder?.id ?? '—'}
              </p>
            </div>

            <div className="pt-4 flex flex-col sm:flex-row items-center justify-center gap-4">
              <Link
                href="/account"
                className="inline-block bg-[#2C302E] text-white rounded-full px-8 py-4 font-bold text-sm tracking-widest uppercase hover:bg-[#1a1c1b] transition-colors"
              >
                View in Client Portal
              </Link>
              <Link
                href="/shop"
                className="inline-block bg-transparent text-[#2C302E] border border-[#2C302E]/20 rounded-full px-8 py-4 font-bold text-sm tracking-widest uppercase hover:bg-white/50 transition-colors"
              >
                Continue Shopping
              </Link>
            </div>
          </div>
        )}
      </div>

      {/* Right Column: Order Summary (Sticky) */}
      <div className="lg:w-[400px]">
        <div className="sticky top-32 bg-white/70 backdrop-blur-md rounded-3xl border border-[#EFEBE4] p-8 shadow-sm">
          <h3 className="font-serif text-2xl text-[#2C302E] mb-6 border-b border-[#2C302E]/10 pb-4">
            Order Summary
          </h3>

          <div className="space-y-6 mb-8 max-h-80 overflow-y-auto pr-1">
            {summaryItems.map((item) => (
              <div key={`${item.product.id}::${item.size || ''}`} className="flex gap-4">
                <div className="relative w-16 h-20 bg-[#EFEBE4] rounded-md overflow-hidden shrink-0">
                  <Image
                    src={item.product.image}
                    alt={item.product.name}
                    fill
                    className="object-cover"
                  />
                </div>
                <div className="flex-1">
                  <h4 className="font-serif text-[#2C302E] leading-tight mb-1">
                    {item.product.name}
                  </h4>
                  <p className="text-xs text-[#2C302E]/60 font-mono mb-1">
                    QTY: {item.quantity}
                    {item.size ? ` · Size ${item.size}` : ''}
                  </p>
                  <p
                    className={`text-[10px] uppercase tracking-widest font-bold mb-2 ${
                      isInStock(item.product) ? 'text-[#52796F]' : 'text-[#B85D43]'
                    }`}
                  >
                    {availabilityLabel(item.product)} · {deliveryLabel(item.product)}
                  </p>
                  <p className="font-mono font-bold text-sm">
                    {formatEtb(item.product.price * item.quantity)}
                  </p>
                </div>
              </div>
            ))}
          </div>

          <div className="space-y-3 font-mono text-sm text-[#2C302E] border-t border-[#2C302E]/10 pt-6">
            <div className="flex justify-between">
              <span className="text-[#2C302E]/60">Total Value</span>
              <span>{formatEtb(subtotal)}</span>
            </div>
            <div className="flex justify-between font-bold text-lg pt-2">
              <span>50% Deposit Due Now</span>
              <span className="text-[#B85D43]">{formatEtb(payableDeposit)}</span>
            </div>
          </div>

          <div className="mt-8 bg-[#EFEBE4]/50 p-4 rounded-xl flex gap-3 items-start border border-[#EFEBE4]">
            <Info className="w-5 h-5 text-[#B85D43] shrink-0 mt-0.5" />
            <p className="text-xs text-[#2C302E]/70 leading-relaxed font-medium">
              {cartFulfillmentNote(summaryItems)} Remaining 50% (
              {formatEtb(payableTotal - payableDeposit)}) is paid on delivery.
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}
