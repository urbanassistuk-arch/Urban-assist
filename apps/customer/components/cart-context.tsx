'use client';
import * as React from 'react';
import { getSupabaseBrowser } from '@urban-assist/db/browser';

export interface CartItem {
  id: string; // service_sku_id for the standard customer flow
  selectionType?: 'service_sku' | 'provider_service';
  title: string;
  pricePence: number;
  durationMins: number;
  providerName?: string;
  providerAvatar?: string | null;
  /** Add-ons must share the primary item's category; recommendations read the subcategory. */
  categoryId?: string;
  subcategoryId?: string;
}

interface CartContextType {
  /** The primary service — the one /book/[id] is keyed on. */
  cart: CartItem | null;
  /** Extra SKUs from the same category, booked in the same visit. */
  addons: CartItem[];
  hydrated: boolean;
  addToCart: (item: CartItem) => Promise<void>;
  removeFromCart: () => void;
  /** No-op (returns false) when there is no primary or the category differs. */
  addAddon: (item: CartItem) => boolean;
  removeAddon: (id: string) => void;
}

// v5: the blob is now { cart, addons }. Older keys held a bare item; drop them once.
const KEY = 'ua_cart_v5';
const LEGACY_KEYS = ['ua_cart', 'ua_cart_v2', 'ua_cart_v3', 'ua_cart_v4'];
const MAX_ADDONS = 10; // mirrors the API schema cap

const CartContext = React.createContext<CartContextType | undefined>(undefined);

function persist(cart: CartItem | null, addons: CartItem[]) {
  if (!cart) localStorage.removeItem(KEY);
  else localStorage.setItem(KEY, JSON.stringify({ cart, addons }));
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [cart, setCart] = React.useState<CartItem | null>(null);
  const [addons, setAddons] = React.useState<CartItem[]>([]);
  const [hydrated, setHydrated] = React.useState(false);

  // Load from localStorage on mount
  React.useEffect(() => {
    for (const k of LEGACY_KEYS) localStorage.removeItem(k);
    const saved = localStorage.getItem(KEY);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed?.cart?.id) {
          setCart(parsed.cart);
          setAddons(Array.isArray(parsed.addons) ? parsed.addons : []);
        }
      } catch {
        localStorage.removeItem(KEY);
      }
    }
    setHydrated(true);
  }, []);

  const addToCart = React.useCallback(async (item: CartItem) => {
    const db = getSupabaseBrowser();
    const pricePence = item.selectionType !== 'provider_service'
      ? (
          await db.from('service_skus').select('min_price_pence').eq('id', item.id).single()
        ).data?.min_price_pence ?? item.pricePence
      : (
          await db.from('provider_services').select('price_pence').eq('id', item.id).single()
        ).data?.price_pence ?? item.pricePence;
    const canonicalItem = { ...item, pricePence };
    setCart((prev) => {
      // Same primary (price refresh) keeps its add-ons; a new primary starts clean.
      const keep = prev?.id === canonicalItem.id;
      setAddons((a) => {
        const next = keep ? a : [];
        persist(canonicalItem, next);
        return next;
      });
      return canonicalItem;
    });
  }, []);

  const removeFromCart = React.useCallback(() => {
    setCart(null);
    setAddons([]);
    localStorage.removeItem(KEY);
  }, []);

  const addAddon = React.useCallback(
    (item: CartItem) => {
      if (!cart || item.id === cart.id) return false;
      if (!item.categoryId || item.categoryId !== cart.categoryId) return false;
      if (addons.some((a) => a.id === item.id) || addons.length >= MAX_ADDONS) return false;
      const next = [...addons, item];
      setAddons(next);
      persist(cart, next);
      return true;
    },
    [cart, addons],
  );

  const removeAddon = React.useCallback(
    (id: string) => {
      const next = addons.filter((a) => a.id !== id);
      setAddons(next);
      persist(cart, next);
    },
    [cart, addons],
  );

  return (
    <CartContext.Provider
      value={{ cart, addons, hydrated, addToCart, removeFromCart, addAddon, removeAddon }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const context = React.useContext(CartContext);
  if (!context) throw new Error('useCart must be used within a CartProvider');
  return context;
}

/** Catalogue total of primary + add-ons; what the sidebar, sheet and cart page quote on. */
export function cartSubtotalPence(cart: CartItem | null, addons: CartItem[]): number {
  return (cart?.pricePence ?? 0) + addons.reduce((sum, a) => sum + a.pricePence, 0);
}

export function cartDurationMins(cart: CartItem | null, addons: CartItem[]): number {
  return (cart?.durationMins ?? 0) + addons.reduce((sum, a) => sum + a.durationMins, 0);
}
