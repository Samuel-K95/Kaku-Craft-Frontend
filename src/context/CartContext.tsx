'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, normalizeError } from '@/lib/api';
import { productUsesSizes } from '@/lib/clothing';
import { toast } from '@/lib/toast';
import { useAuth } from '@/context/AuthContext';
import { ApiCart, ApiCartItem } from '@/types/orders';
import { Product } from '@/types';

/**
 * Cart ownership rules
 * --------------------
 * Guest (signed out):
 *   - Source of truth = localStorage (GUEST_CART_KEY).
 *   - Survives refresh until sign-in merge or explicit clear.
 *
 * Signed in:
 *   - Source of truth = server cart (/orders/cart/).
 *   - On sign-in, guest lines merge into the server cart once, then local is cleared.
 *   - Leftover local lines only stay if merge failed (unsynced); they block checkout.
 *
 * After placing an order:
 *   - Backend deletes cart lines. Client must empty immediately (cache + guest storage)
 *     so the bag badge/drawer don't keep showing ordered items.
 *   - Checkout keeps a separate order snapshot for the deposit step — not the live cart.
 *   - Items added during deposit wait belong in the live cart and must not be wiped
 *     when payment proof is submitted.
 *
 * Logout:
 *   - Drop any in-memory/local leftovers. Next session as guest starts empty;
 *     signing back in loads that user's server cart.
 */

const PRODUCT_IMAGE_FALLBACK =
  'https://images.unsplash.com/photo-1620799140408-edc6dcb6d633?auto=format&fit=crop&w=1200&q=80';

export interface LocalCartItem {
  product: Product;
  quantity: number;
  apiItemId?: number;
  /** Empty when product has no size variants. */
  size?: string;
}

export function cartLineKey(productId: string, size?: string): string {
  return `${productId}::${size || ''}`;
}

export function productRequiresSize(product: Product): boolean {
  return productUsesSizes(product);
}

interface CartContextValue {
  items: LocalCartItem[];
  itemCount: number;
  totalPrice: number;
  depositRequired: number;
  isCartOpen: boolean;
  isCartLoading: boolean;
  /** Guest lines that failed to sync after sign-in (not on the server cart). */
  hasUnsyncedGuestLines: boolean;
  setIsCartOpen: (open: boolean) => void;
  openCart: () => void;
  closeCart: () => void;
  addToCart: (product: Product, quantity?: number, size?: string) => Promise<void>;
  updateQuantity: (productId: string, delta: number, size?: string) => Promise<void>;
  removeItem: (productId: string, size?: string) => Promise<void>;
  clearCart: () => Promise<void>;
  /** Call after order create — server already wiped lines; mirror that locally. */
  emptyCartAfterCheckout: () => void;
  lastError: string;
  clearLastError: () => void;
  retryGuestCartMerge: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);

const GUEST_CART_KEY = 'kaku_guest_cart_v1';

function emptyApiCart(id = 0): ApiCart {
  return {
    id,
    items: [],
    total_price: '0.00',
    item_count: 0,
  };
}

function readGuestCart(): LocalCartItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(GUEST_CART_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as LocalCartItem[];
    return Array.isArray(parsed) ? parsed.filter((i) => i?.product && i.quantity > 0) : [];
  } catch {
    return [];
  }
}

function writeGuestCart(items: LocalCartItem[]) {
  if (typeof window === 'undefined') return;
  try {
    if (!items.length) {
      window.localStorage.removeItem(GUEST_CART_KEY);
      return;
    }
    window.localStorage.setItem(GUEST_CART_KEY, JSON.stringify(items));
  } catch {
    // Ignore quota / private-mode failures.
  }
}

function productApiId(product: Product): number | null {
  if (typeof product.apiId === 'number' && Number.isFinite(product.apiId)) {
    return product.apiId;
  }
  const parsed = Number(product.id);
  if (!Number.isNaN(parsed) && String(parsed) === String(product.id).trim()) {
    return parsed;
  }
  return null;
}

function mapServerItem(item: ApiCartItem): LocalCartItem {
  const unit = parseFloat(item.unit_price);
  const list = parseFloat(item.list_price ?? '');
  const percent = parseFloat(item.discount_percent ?? '0');
  const onSale = percent > 0 && Number.isFinite(list) && list > unit;
  const size = item.size || '';
  return {
    apiItemId: item.id,
    quantity: item.quantity,
    size: size || undefined,
    product: {
      id: item.product_slug || String(item.product),
      apiId: item.product,
      name: item.product_name,
      category: 'cardigans',
      price: Number.isFinite(unit) ? unit : 0,
      originalPrice: onSale ? list : undefined,
      discount: onSale ? { percent, name: '', endsAt: '' } : undefined,
      rating: 0,
      reviewsCount: 0,
      tag: 'Handmade',
      image: item.product_image || PRODUCT_IMAGE_FALLBACK,
      hoverImage: item.product_image || PRODUCT_IMAGE_FALLBACK,
      description: item.product_name,
      yarnType: '',
      handcraftedHours: 0,
      colorway: [],
      stock: typeof item.stock_quantity === 'number' ? item.stock_quantity : 0,
      productionDays: typeof item.production_days === 'number' ? item.production_days : 14,
    },
  };
}

function lineKey(item: LocalCartItem): string {
  return cartLineKey(String(item.product.apiId ?? item.product.id), item.size);
}

function unionCart(serverItems: LocalCartItem[], localItems: LocalCartItem[]): LocalCartItem[] {
  const byKey = new Map<string, LocalCartItem>();
  for (const item of serverItems) {
    byKey.set(lineKey(item), item);
  }
  for (const item of localItems) {
    const key = lineKey(item);
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, item);
      continue;
    }
    byKey.set(key, {
      ...existing,
      quantity: Math.max(existing.quantity, item.quantity),
    });
  }
  return Array.from(byKey.values());
}

function extractCart(payload: unknown): ApiCart | null {
  if (!payload || typeof payload !== 'object') return null;
  if ('cart' in payload && (payload as { cart?: ApiCart }).cart) {
    const cart = (payload as { cart: ApiCart }).cart;
    if (Array.isArray(cart.items)) return cart;
  }
  if (Array.isArray((payload as ApiCart).items)) {
    return payload as ApiCart;
  }
  return null;
}

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const queryClient = useQueryClient();
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [localItems, setLocalItems] = useState<LocalCartItem[]>([]);
  const [guestHydrated, setGuestHydrated] = useState(false);
  const [lastError, setLastError] = useState('');
  const [mergePending, setMergePending] = useState(false);
  const [mergeEpoch, setMergeEpoch] = useState(0);
  const mergingRef = useRef(false);
  const mergeAttemptedRef = useRef(false);
  const prevUserIdRef = useRef<string | number | null | undefined>(undefined);

  const { user, isAuthenticated } = useAuth();
  const hasAuth = isAuthenticated;
  const userId = user?.id ?? null;

  useEffect(() => {
    setLocalItems(readGuestCart());
    setGuestHydrated(true);
  }, []);

  useEffect(() => {
    if (!guestHydrated || hasAuth) return;
    writeGuestCart(localItems);
  }, [localItems, hasAuth, guestHydrated]);

  const {
    data: serverCart,
    isLoading: cartQueryLoading,
    isFetching: cartQueryFetching,
    isFetched: cartQueryFetched,
  } = useQuery<ApiCart>({
    queryKey: ['cart', userId],
    queryFn: () => api.get<ApiCart>('/orders/cart/'),
    enabled: hasAuth,
    staleTime: 10 * 1000,
  });

  // Identity change (login / logout / impersonation).
  useEffect(() => {
    if (prevUserIdRef.current === undefined) {
      prevUserIdRef.current = userId;
      return;
    }
    if (prevUserIdRef.current === userId) return;
    const previous = prevUserIdRef.current;
    prevUserIdRef.current = userId;
    mergeAttemptedRef.current = false;
    mergingRef.current = false;
    setMergePending(false);
    setLastError('');
    queryClient.removeQueries({ queryKey: ['cart'] });

    // Logout / end impersonation as that user: start guest bag empty.
    // Do not carry server lines into guest localStorage.
    if (!userId) {
      setLocalItems([]);
      writeGuestCart([]);
      return;
    }

    // Login: keep existing guest localItems so merge can push them.
    // Switching between two signed-in identities: drop prior guest leftovers.
    if (previous != null) {
      setLocalItems([]);
      writeGuestCart([]);
    }
  }, [userId, queryClient]);

  const applyCartPayload = useCallback(
    (payload: unknown) => {
      const cart = extractCart(payload);
      if (cart) {
        queryClient.setQueryData<ApiCart>(['cart', userId], cart);
        return;
      }
      void queryClient.invalidateQueries({ queryKey: ['cart'] });
    },
    [queryClient, userId]
  );

  const emptyCartAfterCheckout = useCallback(() => {
    setLocalItems([]);
    writeGuestCart([]);
    setLastError('');
    const prev = queryClient.getQueryData<ApiCart>(['cart', userId]);
    queryClient.setQueryData<ApiCart>(['cart', userId], emptyApiCart(prev?.id ?? 0));
  }, [queryClient, userId]);

  const isCartLoading =
    (hasAuth &&
      (cartQueryLoading || mergePending || (cartQueryFetching && !cartQueryFetched))) ||
    (!hasAuth && !guestHydrated);

  const hasUnsyncedGuestLines = hasAuth && localItems.length > 0;

  const cartItems: LocalCartItem[] = useMemo(() => {
    if (!hasAuth) return localItems;

    const serverItems =
      serverCart && Array.isArray(serverCart.items)
        ? serverCart.items.map(mapServerItem)
        : [];

    // While merging or when merge left orphans, show server ∪ local.
    if (mergePending || localItems.length > 0) {
      return unionCart(serverItems, localItems);
    }

    // Signed-in steady state: server only (including empty after checkout).
    if (serverCart && Array.isArray(serverCart.items)) {
      return serverItems;
    }

    // Still loading first cart fetch — avoid flashing an empty bag over guest lines
    // that are about to merge (local already handled above when length > 0).
    return serverItems;
  }, [hasAuth, serverCart, localItems, mergePending]);

  const itemCount = useMemo(
    () => cartItems.reduce((acc, item) => acc + item.quantity, 0),
    [cartItems]
  );

  const totalPrice = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.product.price * item.quantity, 0),
    [cartItems]
  );

  const depositRequired = useMemo(() => totalPrice * 0.5, [totalPrice]);

  const addMutation = useMutation({
    mutationFn: (vars: { productId: number; quantity: number; size?: string }) =>
      api.post('/orders/cart/items/', {
        product_id: vars.productId,
        quantity: vars.quantity,
        size: vars.size || '',
      }),
    onSuccess: (data) => {
      applyCartPayload(data);
    },
  });

  const updateMutation = useMutation({
    mutationFn: (vars: { itemId: number; quantity: number }) =>
      api.patch(`/orders/cart/items/${vars.itemId}/`, {
        quantity: vars.quantity,
      }),
    onSuccess: (data) => {
      applyCartPayload(data);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (itemId: number) => api.delete(`/orders/cart/items/${itemId}/`),
    onSuccess: (data) => {
      applyCartPayload(data);
    },
  });

  // Guest → auth: push local lines into the server cart once per sign-in.
  useEffect(() => {
    if (
      !guestHydrated ||
      !hasAuth ||
      mergingRef.current ||
      mergeAttemptedRef.current ||
      localItems.length === 0
    ) {
      return;
    }
    mergingRef.current = true;
    mergeAttemptedRef.current = true;
    setMergePending(true);
    const toMerge = [...localItems];
    void (async () => {
      const failed: LocalCartItem[] = [];
      let lastMergeError = '';
      let lastCart: ApiCart | null = null;
      try {
        for (const line of toMerge) {
          const pid = productApiId(line.product);
          if (pid == null) {
            failed.push(line);
            continue;
          }
          try {
            const res = await api.post('/orders/cart/items/', {
              product_id: pid,
              quantity: line.quantity,
              size: line.size || '',
            });
            lastCart = extractCart(res) ?? lastCart;
          } catch (err) {
            failed.push(line);
            lastMergeError = normalizeError(err);
          }
        }
        setLocalItems(failed);
        writeGuestCart(failed);
        if (lastCart) {
          queryClient.setQueryData<ApiCart>(['cart', userId], lastCart);
        } else {
          await queryClient.invalidateQueries({ queryKey: ['cart'] });
        }
        if (!failed.length) {
          setLastError('');
          toast.success('Your guest bag was merged into this account.', 'Bag synced');
        } else {
          const msg =
            lastMergeError ||
            'Some bag items could not sync after sign-in. Please re-add them from the shop.';
          setLastError(msg);
          toast.error(msg, 'Bag sync incomplete');
        }
      } catch (err) {
        const msg = normalizeError(err);
        setLastError(msg);
        toast.error(msg, 'Bag sync failed');
      } finally {
        mergingRef.current = false;
        setMergePending(false);
      }
    })();
  }, [guestHydrated, hasAuth, localItems, queryClient, mergeEpoch, userId]);

  const retryGuestCartMerge = useCallback(() => {
    if (!hasAuth || localItems.length === 0 || mergingRef.current) return;
    mergeAttemptedRef.current = false;
    setMergeEpoch((n) => n + 1);
  }, [hasAuth, localItems.length]);

  const addToCart = useCallback(
    async (product: Product, quantity = 1, size?: string) => {
      setLastError('');
      const normalizedSize = (size || '').trim();
      if (productRequiresSize(product) && !normalizedSize) {
        const msg = 'Please select a size before adding to your bag.';
        setLastError(msg);
        toast.info(msg, 'Size needed');
        return;
      }
      const numId = productApiId(product);
      try {
        if (hasAuth && numId != null) {
          await addMutation.mutateAsync({
            productId: numId,
            quantity,
            size: normalizedSize,
          });
        } else {
          // Guest, or signed-in product without a numeric API id (demo fallback).
          setLocalItems((prev) => {
            const key = cartLineKey(product.id, normalizedSize);
            const idx = prev.findIndex(
              (i) => cartLineKey(i.product.id, i.size) === key
            );
            if (idx >= 0) {
              const next = [...prev];
              next[idx] = { ...next[idx], quantity: next[idx].quantity + quantity };
              return next;
            }
            return [
              ...prev,
              { product, quantity, size: normalizedSize || undefined },
            ];
          });
        }
        setIsCartOpen(true);
        toast.success(
          normalizedSize
            ? `${product.name} · ${normalizedSize} is in your bag.`
            : `${product.name} is in your bag.`,
          'Added to bag'
        );
      } catch (err) {
        const msg = normalizeError(err);
        setLastError(msg);
        toast.error(msg, 'Couldn’t add to bag');
      }
    },
    [hasAuth, addMutation]
  );

  const updateQuantity = useCallback(
    async (productId: string, delta: number, size?: string) => {
      const key = cartLineKey(productId, size);
      const item = cartItems.find(
        (i) => cartLineKey(i.product.id, i.size) === key
      );
      if (!item) return;
      setLastError('');

      const newQty = item.quantity + delta;
      try {
        if (newQty <= 0) {
          if (hasAuth && item.apiItemId) {
            await deleteMutation.mutateAsync(item.apiItemId);
          } else {
            setLocalItems((prev) =>
              prev.filter((i) => cartLineKey(i.product.id, i.size) !== key)
            );
          }
        } else if (hasAuth && item.apiItemId) {
          await updateMutation.mutateAsync({ itemId: item.apiItemId, quantity: newQty });
        } else {
          setLocalItems((prev) =>
            prev.map((i) =>
              cartLineKey(i.product.id, i.size) === key ? { ...i, quantity: newQty } : i
            )
          );
        }
      } catch (err) {
        const msg = normalizeError(err);
        setLastError(msg);
        toast.error(msg, 'Bag update failed');
      }
    },
    [cartItems, hasAuth, deleteMutation, updateMutation]
  );

  const removeItem = useCallback(
    async (productId: string, size?: string) => {
      const key = cartLineKey(productId, size);
      const item = cartItems.find(
        (i) => cartLineKey(i.product.id, i.size) === key
      );
      if (!item) return;
      setLastError('');
      try {
        if (hasAuth && item.apiItemId) {
          await deleteMutation.mutateAsync(item.apiItemId);
        } else {
          setLocalItems((prev) =>
            prev.filter((i) => cartLineKey(i.product.id, i.size) !== key)
          );
        }
        toast.info(`${item.product.name} removed from your bag.`, 'Removed');
      } catch (err) {
        const msg = normalizeError(err);
        setLastError(msg);
        toast.error(msg, 'Couldn’t remove item');
      }
    },
    [cartItems, hasAuth, deleteMutation]
  );

  const clearCart = useCallback(async () => {
    setLocalItems([]);
    writeGuestCart([]);
    setLastError('');
    if (hasAuth) {
      const cart = queryClient.getQueryData<ApiCart>(['cart', userId]) || serverCart;
      const items = cart?.items || [];
      queryClient.setQueryData<ApiCart>(['cart', userId], emptyApiCart(cart?.id ?? 0));
      await Promise.all(
        items.map((item) =>
          api.delete(`/orders/cart/items/${item.id}/`).catch(() => undefined)
        )
      );
      void queryClient.invalidateQueries({ queryKey: ['cart'] });
    }
  }, [hasAuth, queryClient, serverCart, userId]);

  const clearLastError = useCallback(() => setLastError(''), []);
  const openCart = useCallback(() => setIsCartOpen(true), []);
  const closeCart = useCallback(() => setIsCartOpen(false), []);

  const value = useMemo(
    () => ({
      items: cartItems,
      itemCount,
      totalPrice,
      depositRequired,
      isCartOpen,
      isCartLoading,
      hasUnsyncedGuestLines,
      setIsCartOpen,
      openCart,
      closeCart,
      addToCart,
      updateQuantity,
      removeItem,
      clearCart,
      emptyCartAfterCheckout,
      lastError,
      clearLastError,
      retryGuestCartMerge,
    }),
    [
      cartItems,
      itemCount,
      totalPrice,
      depositRequired,
      isCartOpen,
      isCartLoading,
      hasUnsyncedGuestLines,
      openCart,
      closeCart,
      addToCart,
      updateQuantity,
      removeItem,
      clearCart,
      emptyCartAfterCheckout,
      lastError,
      clearLastError,
      retryGuestCartMerge,
    ]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
};

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used within CartProvider');
  return ctx;
}
