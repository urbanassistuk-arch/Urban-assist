'use client';
import * as React from 'react';
import { getSupabaseBrowser } from '@urban-assist/db/browser';
import { linePrice } from '@urban-assist/domain/catalogue';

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
  /** Variant / add-on picks (catalogue L4). pricePence/durationMins above are the line totals. */
  selection?: CartSelection;
}

export interface CartSelection {
  variantId?: string;
  variantName?: string;
  addOns?: { addOnId: string; name: string; quantity: number }[];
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
  /** Replace the variant/add-on picks of the primary or an extra; re-prices from the DB. */
  setSelection: (id: string, selection: CartSelection | undefined) => Promise<void>;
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
    const canonicalItem = await withLivePrice(item);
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

  // Rapid stepper clicks overlap their re-price round trips; only the newest may land,
  // or an older pick resolving late overwrites the newer one.
  const selectionSeq = React.useRef(0);
  const setSelection = React.useCallback(
    async (id: string, selection: CartSelection | undefined) => {
      const target = cart?.id === id ? cart : addons.find((a) => a.id === id);
      if (!target) return;
      const seq = ++selectionSeq.current;
      const priced = await withLivePrice({ ...target, selection });
      if (seq !== selectionSeq.current) return;
      if (cart?.id === id) {
        setCart(priced);
        persist(priced, addons);
      } else {
        const next = addons.map((a) => (a.id === id ? priced : a));
        setAddons(next);
        persist(cart, next);
      }
    },
    [cart, addons],
  );

  return (
    <CartContext.Provider
      value={{ cart, addons, hydrated, addToCart, removeFromCart, addAddon, removeAddon, setSelection }}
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

/** "Deep clean · Large home · Fridge ×2": what the line's price actually covers. */
export function cartItemLabel(item: CartItem): string {
  const s = item.selection;
  return [
    item.title,
    s?.variantName,
    ...(s?.addOns ?? []).map((a) => `${a.name}${a.quantity > 1 ? ` ×${a.quantity}` : ''}`),
  ]
    .filter(Boolean)
    .join(' · ');
}

/**
 * Live catalogue price of one cart line. Display only: /api/quote and createBooking
 * re-price from the DB. Option rows that went missing or inactive drop out.
 */
export async function withLivePrice(item: CartItem): Promise<CartItem> {
  const db = getSupabaseBrowser();
  if (item.selectionType === 'provider_service') {
    const { data } = await db.from('provider_services').select('price_pence').eq('id', item.id).single();
    return { ...item, pricePence: data?.price_pence ?? item.pricePence };
  }
  const { data: sku } = await db
    .from('service_skus')
    .select('min_price_pence, duration_mins')
    .eq('id', item.id)
    .single();
  const basePence = sku?.min_price_pence ?? item.pricePence;
  const baseDurationMins = sku?.duration_mins ?? item.durationMins;
  const sel = item.selection;
  if (!sel?.variantId && !sel?.addOns?.length) {
    return { ...item, pricePence: basePence, durationMins: baseDurationMins, selection: undefined };
  }
  const addOnIds = (sel.addOns ?? []).map((a) => a.addOnId);
  const [{ data: variant }, { data: addOnRows }] = await Promise.all([
    sel.variantId
      ? db
          .from('service_sku_variants')
          .select('id, name, price_pence, duration_mins')
          .eq('id', sel.variantId)
          .eq('sku_id', item.id)
          .eq('is_active', true)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    addOnIds.length
      ? db
          .from('service_sku_addons')
          .select('id, name, price_pence, duration_mins, max_quantity')
          .in('id', addOnIds)
          .eq('sku_id', item.id)
          .eq('is_active', true)
      : Promise.resolve({ data: [] }),
  ]);
  const picked = (sel.addOns ?? []).flatMap((a) => {
    const row = (addOnRows ?? []).find((r) => r.id === a.addOnId);
    return row && a.quantity > 0 ? [{ addOn: row, quantity: Math.min(a.quantity, row.max_quantity) }] : [];
  });
  const line = linePrice({ basePence, baseDurationMins, variant: variant ?? undefined, addOns: picked });
  const selection: CartSelection | undefined =
    variant || picked.length
      ? {
          variantId: variant?.id,
          variantName: variant?.name,
          addOns: picked.map(({ addOn, quantity }) => ({ addOnId: addOn.id, name: addOn.name, quantity })),
        }
      : undefined;
  return { ...item, pricePence: line.pence, durationMins: line.durationMins, selection };
}

/** `selections` for /api/quote and /api/bookings: IDs and quantities only, keyed by SKU. */
export function cartSelectionsPayload(cart: CartItem | null, addons: CartItem[]) {
  const entries = [cart, ...addons].flatMap((i) =>
    i?.selection && i.selectionType !== 'provider_service'
      ? [
          [
            i.id,
            {
              variant_id: i.selection.variantId ?? null,
              addons: (i.selection.addOns ?? []).map((a) => ({ addon_id: a.addOnId, quantity: a.quantity })),
            },
          ] as const,
        ]
      : [],
  );
  return entries.length ? Object.fromEntries(entries) : undefined;
}
