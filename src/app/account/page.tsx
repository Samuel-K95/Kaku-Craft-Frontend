'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Heart, MessageCircle, Package, Scissors, Settings } from 'lucide-react';
import { AccountShell } from '@/components/account/AccountShell';
import { CustomOrdersSection } from '@/components/account/CustomOrdersSection';
import { OrdersSection } from '@/components/account/OrdersSection';
import { PaymentProofModal } from '@/components/account/PaymentProofModal';
import { ProfileSection } from '@/components/account/ProfileSection';
import type { AccountTab, AccountTabDef } from '@/components/account/types';
import { WishlistSection } from '@/components/account/WishlistSection';
import { InboxPanel } from '@/components/messaging/InboxPanel';
import { LoadingState } from '@/components/ui/LoadingSpinner';
import { useAuth } from '@/context/AuthContext';
import { api, normalizeError } from '@/lib/api';
import { asArray } from '@/lib/asArray';
import { getPaymentMethod, PaymentMethodId } from '@/lib/payment-methods';
import { toast } from '@/lib/toast';
import type { ApiTelegramLink } from '@/types/notifications';
import type { ApiCustomOrder, ApiOrder, ApiPaymentProof } from '@/types/orders';
import type { ApiWishlistItem } from '@/types/reviews';

const TABS: AccountTabDef[] = [
  { id: 'orders', label: 'My Orders', shortLabel: 'Orders', icon: Package },
  { id: 'custom', label: 'Custom Orders', shortLabel: 'Custom', icon: Scissors },
  { id: 'wishlist', label: 'Wishlist', shortLabel: 'Saved', icon: Heart },
  { id: 'messages', label: 'Messages', shortLabel: 'Inbox', icon: MessageCircle },
  { id: 'profile', label: 'My Profile', shortLabel: 'Profile', icon: Settings },
];

function parseTab(raw: string | null): AccountTab | null {
  if (
    raw === 'orders' ||
    raw === 'custom' ||
    raw === 'wishlist' ||
    raw === 'messages' ||
    raw === 'profile'
  ) {
    return raw;
  }
  return null;
}

export default function AccountPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, isAuthenticated, isLoading: authLoading, logout, refreshProfile } = useAuth();
  const [activeTab, setActiveTab] = useState<AccountTab>('orders');

  const applyTabFromUrl = useCallback(() => {
    const tab = parseTab(new URLSearchParams(window.location.search).get('tab'));
    if (tab) setActiveTab(tab);
  }, []);

  useEffect(() => {
    applyTabFromUrl();
    const onNav = () => applyTabFromUrl();
    window.addEventListener('popstate', onNav);
    return () => window.removeEventListener('popstate', onNav);
  }, [applyTabFromUrl]);

  const selectTab = (tab: AccountTab) => {
    setActiveTab(tab);
    const url = new URL(window.location.href);
    url.searchParams.set('tab', tab);
    window.history.replaceState({}, '', url.toString());
  };

  const [proofModalOrder, setProofModalOrder] = useState<ApiOrder | null>(null);
  const [proofModalCustom, setProofModalCustom] = useState<ApiCustomOrder | null>(null);
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [proofAmount, setProofAmount] = useState('');
  const [proofPaymentMethod, setProofPaymentMethod] = useState<PaymentMethodId>('telebirr');
  const [proofTxnRef, setProofTxnRef] = useState('');
  const [proofLoading, setProofLoading] = useState(false);
  const [proofError, setProofError] = useState('');
  const [quoteError, setQuoteError] = useState('');

  const {
    data: telegramLink,
    isError: telegramError,
    refetch: refetchTelegram,
  } = useQuery<ApiTelegramLink>({
    queryKey: ['telegram-link'],
    queryFn: () => api.get<ApiTelegramLink>('/notifications/telegram/link/'),
    enabled: isAuthenticated,
  });

  const disconnectTelegramMutation = useMutation({
    mutationFn: () => api.delete<ApiTelegramLink>('/notifications/telegram/link/'),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['telegram-link'] });
      toast.success('Telegram alerts are disconnected.', 'Disconnected');
    },
    onError: (err) => toast.error(normalizeError(err), 'Couldn’t disconnect'),
  });

  const {
    data: myOrders = [],
    isLoading: ordersLoading,
    isError: ordersError,
    refetch: refetchOrders,
  } = useQuery<ApiOrder[]>({
    queryKey: ['orders'],
    queryFn: async () => asArray<ApiOrder>(await api.get('/orders/')),
    enabled: isAuthenticated,
    staleTime: 30 * 1000,
  });

  const {
    data: wishlist = [],
    isLoading: wishlistLoading,
    isError: wishlistError,
    refetch: refetchWishlist,
  } = useQuery<ApiWishlistItem[]>({
    queryKey: ['wishlist'],
    queryFn: async () => asArray<ApiWishlistItem>(await api.get('/reviews/wishlist/')),
    enabled: isAuthenticated,
  });

  const removeWishlist = useMutation({
    mutationFn: (productId: number) => api.delete(`/reviews/wishlist/${productId}/`),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['wishlist'] });
      toast.success('Removed from your wishlist.', 'Removed');
    },
    onError: (err) => toast.error(normalizeError(err), 'Couldn’t remove'),
  });

  const {
    data: myCustom = [],
    isLoading: customLoading,
    isError: customError,
    refetch: refetchCustom,
  } = useQuery<ApiCustomOrder[]>({
    queryKey: ['custom-orders'],
    queryFn: async () => asArray<ApiCustomOrder>(await api.get('/orders/custom/')),
    enabled: isAuthenticated,
    staleTime: 30 * 1000,
  });

  const confirmQuoteMutation = useMutation({
    mutationFn: (orderId: number) => api.post(`/orders/custom/${orderId}/confirm/`),
    onSuccess: () => {
      setQuoteError('');
      void queryClient.invalidateQueries({ queryKey: ['custom-orders'] });
      toast.success('Quote accepted — next step is your deposit.', 'Quote confirmed');
    },
    onError: (err) => {
      const msg = normalizeError(err);
      setQuoteError(msg);
      toast.error(msg, 'Couldn’t confirm quote');
    },
  });

  const handleOpenProofModal = (order: ApiOrder) => {
    setProofModalCustom(null);
    setProofModalOrder(order);
    const needed =
      order.status === 'delivered' || order.status === 'in_progress'
        ? order.remaining_amount
        : order.deposit_required;
    setProofAmount(needed || '0');
    setProofFile(null);
    setProofPaymentMethod('telebirr');
    setProofTxnRef('');
    setProofError('');
  };

  const handleOpenCustomProofModal = (
    order: ApiCustomOrder,
    kind: 'deposit' | 'remaining' = 'deposit'
  ) => {
    setProofModalOrder(null);
    setProofModalCustom(order);
    const amount =
      kind === 'remaining'
        ? order.remaining_amount
        : order.deposit_required || order.remaining_amount;
    setProofAmount(amount || '0');
    setProofFile(null);
    setProofPaymentMethod('telebirr');
    setProofTxnRef('');
    setProofError('');
  };

  const closeProofModal = () => {
    setProofModalOrder(null);
    setProofModalCustom(null);
  };

  const handleSubmitProof = async () => {
    if (!proofFile) {
      setProofError('Please choose a screenshot or photo of your payment receipt.');
      return;
    }
    if (!proofModalOrder && !proofModalCustom) {
      setProofError('No order selected for payment proof.');
      return;
    }

    setProofLoading(true);
    setProofError('');

    try {
      const method = getPaymentMethod(proofPaymentMethod);
      const noteParts = [
        `Paid via ${method.label}`,
        `${method.accountLabel}: ${method.accountValue}`,
      ];
      if (proofTxnRef.trim()) noteParts.push(`Ref: ${proofTxnRef.trim()}`);

      const formData = new FormData();
      formData.append('image', proofFile);
      formData.append('amount', proofAmount);
      formData.append('note', noteParts.join(' · '));

      if (proofModalCustom) {
        await api.upload(`/orders/custom/${proofModalCustom.id}/payment-proofs/`, formData);
        closeProofModal();
        void queryClient.invalidateQueries({ queryKey: ['custom-orders'] });
      } else if (proofModalOrder) {
        formData.append(
          'kind',
          proofModalOrder.status === 'delivered' || proofModalOrder.status === 'in_progress'
            ? 'remaining'
            : 'deposit'
        );
        await api.upload<ApiPaymentProof>(
          `/orders/${proofModalOrder.id}/payment-proofs/`,
          formData
        );
        closeProofModal();
        void queryClient.invalidateQueries({ queryKey: ['orders'] });
      }
      toast.success('We’ll review your payment shortly.', 'Proof submitted');
    } catch (err) {
      const msg = normalizeError(err);
      setProofError(msg);
      toast.error(msg, 'Upload failed');
    } finally {
      setProofLoading(false);
    }
  };

  const handleSignOut = () => {
    logout();
    toast.info('Come back soon.', 'Signed out');
    router.push('/signin');
  };

  if (authLoading) {
    return (
      <main className="min-h-[70vh] flex items-center justify-center">
        <LoadingState label="Loading account" />
      </main>
    );
  }

  if (!isAuthenticated || !user) {
    return (
      <main className="min-h-[70vh] flex flex-col items-center justify-center text-center space-y-4 px-4">
        <h1 className="font-serif text-4xl text-[#2C302E]">Sign In Required</h1>
        <p className="text-sm text-[#2C302E]/60 max-w-sm">
          Please sign in to view your orders, track craft progress, and manage your account.
        </p>
        <div className="pt-2 flex flex-col sm:flex-row gap-3 sm:gap-4 w-full max-w-xs sm:max-w-none sm:w-auto">
          <Link
            href="/signin?next=/account"
            className="bg-[#2C302E] text-white px-8 py-3.5 rounded-full font-serif text-xs uppercase tracking-widest hover:bg-[#B85D43] transition-colors"
          >
            Sign In
          </Link>
          <Link
            href="/register?next=/account"
            className="border border-[#2C302E]/20 text-[#2C302E] px-8 py-3.5 rounded-full font-serif text-xs uppercase tracking-widest hover:bg-[#EFEBE4] transition-colors"
          >
            Create Account
          </Link>
        </div>
      </main>
    );
  }

  return (
    <>
      <AccountShell
        user={user}
        tabs={TABS}
        activeTab={activeTab}
        onSelectTab={selectTab}
        onSignOut={handleSignOut}
      >
        {activeTab === 'orders' && (
          <OrdersSection
            orders={myOrders}
            loading={ordersLoading}
            error={ordersError}
            onRetry={() => void refetchOrders()}
            onUploadProof={handleOpenProofModal}
          />
        )}

        {activeTab === 'custom' && (
          <CustomOrdersSection
            orders={myCustom}
            loading={customLoading}
            error={customError}
            onRetry={() => void refetchCustom()}
            onConfirmQuote={(id) => {
              setQuoteError('');
              confirmQuoteMutation.mutate(id);
            }}
            confirmPending={confirmQuoteMutation.isPending}
            quoteError={quoteError}
            onUploadProof={handleOpenCustomProofModal}
          />
        )}

        {activeTab === 'wishlist' && (
          <WishlistSection
            items={wishlist}
            loading={wishlistLoading}
            error={wishlistError}
            onRetry={() => void refetchWishlist()}
            onRemove={(id) => removeWishlist.mutate(id)}
            removingId={removeWishlist.isPending ? removeWishlist.variables : null}
          />
        )}

        {activeTab === 'messages' && (
          <div className="space-y-4 sm:space-y-6">
            <div>
              <h2 className="font-serif text-2xl sm:text-3xl text-[#2C302E]">Messages</h2>
              <p className="text-sm font-medium text-[#2C302E]/60 mt-1">
                Chat with the studio about orders and custom pieces.
              </p>
            </div>
            <InboxPanel allowCreate />
          </div>
        )}

        {activeTab === 'profile' && (
          <ProfileSection
            user={user}
            telegramLink={telegramLink}
            telegramError={telegramError}
            onRetryTelegram={() => void refetchTelegram()}
            onDisconnectTelegram={() => disconnectTelegramMutation.mutate()}
            disconnectPending={disconnectTelegramMutation.isPending}
            showMobileSignOut
            onSignOut={handleSignOut}
            onSaveProfile={async ({ fullName, avatarFile }) => {
              try {
                const formData = new FormData();
                if (fullName.trim()) formData.append('full_name', fullName.trim());
                if (avatarFile) formData.append('profile_picture', avatarFile);
                await api.patch('/users/profile/edit/', formData);
                await refreshProfile();
                toast.success('Your profile details were saved.', 'Profile updated');
              } catch (err) {
                const msg = normalizeError(err);
                toast.error(msg, 'Couldn’t update profile');
                throw new Error(msg);
              }
            }}
            onChangePassword={async ({ oldPassword, newPassword, confirmPassword }) => {
              if (newPassword !== confirmPassword) {
                throw new Error('New passwords do not match.');
              }
              if (newPassword.length < 8) {
                throw new Error('Password must be at least 8 characters long.');
              }
              try {
                await api.post('/users/profile/change-password/', {
                  old_password: oldPassword,
                  new_password: newPassword,
                });
                toast.success('Use your new password next time you sign in.', 'Password updated');
              } catch (err) {
                const msg = normalizeError(err);
                toast.error(msg, 'Couldn’t change password');
                throw new Error(msg);
              }
            }}
          />
        )}
      </AccountShell>

      {(proofModalOrder || proofModalCustom) && (
        <PaymentProofModal
          orderLabel={`${proofModalCustom ? 'Custom' : 'Order'} #${
            proofModalCustom?.id ?? proofModalOrder?.id
          }`}
          orderRef={proofModalCustom?.id ?? proofModalOrder?.id}
          amount={proofAmount}
          paymentMethod={proofPaymentMethod}
          onPaymentMethodChange={setProofPaymentMethod}
          txnRef={proofTxnRef}
          onTxnRefChange={setProofTxnRef}
          file={proofFile}
          onFileChange={setProofFile}
          error={proofError}
          loading={proofLoading}
          onClose={closeProofModal}
          onSubmit={() => void handleSubmitProof()}
        />
      )}
    </>
  );
}
