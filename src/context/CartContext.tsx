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
import { useAuth } from '@/context/AuthContext';
import { ApiCart, ApiCartItem } from '@/types/orders';
import { Product } from '@/types';

const PRODUCT_IMAGE_FALLBACK =
  'https://images.unsplash.com/photo-1620799140408-edc6dcb6d633?auto=format&fit=crop&w=1200&q=80';

export interface LocalCartItem {
  product: Product;
  quantity: number;
  apiItemId?: number;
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
  addToCart: (product: Product, quantity?: number) => Promise<void>;
  updateQuantity: (productId: string, delta: number) => Promise<void>;
  removeItem: (productId: string) => Promise<void>;
  clearCart: () => Promise<void>;
  lastError: string;
  clearLastError: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);

const GUEST_CART_KEY = 'kaku_guest_cart_v1';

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
  return {
    apiItemId: item.id,
    quantity: item.quantity,
    product: {
      id: item.product_slug || String(item.product),
      apiId: item.product,
      name: item.product_name,
      category: 'cardigans',
      price: Number.isFinite(unit) ? unit : 0,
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

function unionCart(serverItems: LocalCartItem[], localItems: LocalCartItem[]): LocalCartItem[] {
  const byKey = new Map<string, LocalCartItem>();
  for (const item of serverItems) {
    const key = String(item.product.apiId ?? item.product.id);
    byKey.set(key, item);
  }
  for (const item of localItems) {
    const key = String(item.product.apiId ?? item.product.id);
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

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const queryClient = useQueryClient();
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [localItems, setLocalItems] = useState<LocalCartItem[]>([]);
  const [guestHydrated, setGuestHydrated] = useState(false);
  const [lastError, setLastError] = useState('');
  const [mergePending, setMergePending] = useState(false);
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
  } = useQuery<ApiCart>({
    queryKey: ['cart', userId],
    queryFn: () => api.get<ApiCart>('/orders/cart/'),
    enabled: hasAuth,
    staleTime: 10 * 1000,
  });

  // Clear cart cache when user identity changes (login/logout/impersonation).
  useEffect(() => {
    if (prevUserIdRef.current === undefined) {
      prevUserIdRef.current = userId;
      return;
    }
    if (prevUserIdRef.current === userId) return;
    prevUserIdRef.current = userId;
    mergeAttemptedRef.current = false;
    mergingRef.current = false;
    setMergePending(false);
    setLastError('');
    queryClient.removeQueries({ queryKey: ['cart'] });
    if (!userId) {
      setLocalItems([]);
      writeGuestCart([]);
    }
  }, [userId, queryClient]);

  const isCartLoading =
    (hasAuth && (cartQueryLoading || (cartQueryFetching && !serverCart) || mergePending)) ||
    (!hasAuth && !guestHydrated);

  const hasUnsyncedGuestLines = hasAuth && localItems.length > 0;

  const cartItems: LocalCartItem[] = useMemo(() => {
    if (!hasAuth) return localItems;

    const serverItems =
      serverCart && Array.isArray(serverCart.items)
        ? serverCart.items.map(mapServerItem)
        : [];

    // Keep failed guest lines visible after sign-in (not only while lastError is set).
    if (isCartLoading || mergePending || localItems.length > 0) {
      return unionCart(serverItems, localItems);
    }

    if (serverCart && Array.isArray(serverCart.items)) {
      return serverItems;
    }

    return localItems;
  }, [hasAuth, serverCart, localItems, isCartLoading, mergePending]);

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
    mutationFn: (vars: { productId: number; quantity: number }) =>
      api.post('/orders/cart/items/', {
        product_id: vars.productId,
        quantity: vars.quantity,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['cart'] });
    },
  });

  const updateMutation = useMutation({
    mutationFn: (vars: { itemId: number; quantity: number }) =>
      api.patch(`/orders/cart/items/${vars.itemId}/`, {
        quantity: vars.quantity,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['cart'] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (itemId: number) => api.delete(`/orders/cart/items/${itemId}/`),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['cart'] });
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
      try {
        for (const line of toMerge) {
          const pid = productApiId(line.product);
          if (pid == null) {
            failed.push(line);
            continue;
          }
          try {
            await api.post('/orders/cart/items/', {
              product_id: pid,
              quantity: line.quantity,
            });
          } catch (err) {
            failed.push(line);
            lastMergeError = normalizeError(err);
          }
        }
        setLocalItems(failed);
        writeGuestCart(failed);
        if (!failed.length) {
          setLastError('');
        } else {
          setLastError(
            lastMergeError ||
              'Some bag items could not sync after sign-in. Please re-add them from the shop.'
          );
        }
        await queryClient.invalidateQueries({ queryKey: ['cart'] });
      } catch (err) {
        setLastError(normalizeError(err));
      } finally {
        mergingRef.current = false;
        setMergePending(false);
      }
    })();
  }, [guestHydrated, hasAuth, localItems, queryClient]);

  const addToCart = useCallback(
    async (product: Product, quantity = 1) => {
      if (mergePending) return;
      setLastError('');
      const numId = productApiId(product);
      try {
        if (hasAuth && numId != null) {
          await addMutation.mutateAsync({ productId: numId, quantity });
        } else {
          setLocalItems((prev) => {
            const idx = prev.findIndex((i) => i.product.id === product.id);
            if (idx >= 0) {
              const next = [...prev];
              next[idx] = { ...next[idx], quantity: next[idx].quantity + quantity };
              return next;
            }
            return [...prev, { product, quantity }];
          });
        }
        setIsCartOpen(true);
      } catch (err) {
        setLastError(normalizeError(err));
      }
    },
    [hasAuth, addMutation, mergePending]
  );

  const updateQuantity = useCallback(
    async (productId: string, delta: number) => {
      if (mergePending) return;
      const item = cartItems.find((i) => i.product.id === productId);
      if (!item) return;
      setLastError('');

      const newQty = item.quantity + delta;
      try {
        if (newQty <= 0) {
          if (hasAuth && item.apiItemId) {
            await deleteMutation.mutateAsync(item.apiItemId);
          } else {
            setLocalItems((prev) => prev.filter((i) => i.product.id !== productId));
          }
        } else if (hasAuth && item.apiItemId) {
          await updateMutation.mutateAsync({ itemId: item.apiItemId, quantity: newQty });
        } else {
          setLocalItems((prev) =>
            prev.map((i) => (i.product.id === productId ? { ...i, quantity: newQty } : i))
          );
        }
      } catch (err) {
        setLastError(normalizeError(err));
      }
    },
    [cartItems, hasAuth, deleteMutation, updateMutation, mergePending]
  );

  const removeItem = useCallback(
    async (productId: string) => {
      if (mergePending) return;
      const item = cartItems.find((i) => i.product.id === productId);
      if (!item) return;
      setLastError('');
      try {
        if (hasAuth && item.apiItemId) {
          await deleteMutation.mutateAsync(item.apiItemId);
        } else if (hasAuth && !item.apiItemId) {
          setLocalItems((prev) => prev.filter((i) => i.product.id !== productId));
        } else {
          setLocalItems((prev) => prev.filter((i) => i.product.id !== productId));
        }
      } catch (err) {
        setLastError(normalizeError(err));
      }
    },
    [cartItems, hasAuth, deleteMutation, mergePending]
  );

  const clearCart = useCallback(async () => {
    setLocalItems([]);
    writeGuestCart([]);
    if (hasAuth) {
      const cart = queryClient.getQueryData<ApiCart>(['cart', userId]) || serverCart;
      const items = cart?.items || [];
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
      lastError,
      clearLastError,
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
      lastError,
      clearLastError,
    ]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
};

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used within CartProvider');
  return ctx;
}
