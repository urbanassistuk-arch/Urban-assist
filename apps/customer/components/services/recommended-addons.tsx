'use client';

import * as React from 'react';
import { Plus } from 'lucide-react';
import { pence } from '@urban-assist/lib';
import { formatDuration } from '@urban-assist/utils';
import { toast } from '@urban-assist/ui';
import { getSupabaseBrowser } from '@urban-assist/db/browser';
import { useCart, type CartItem } from '../cart-context';

interface SkuRow {
  id: string;
  name: string;
  min_price_pence: number | null;
  duration_mins: number | null;
  is_popular: boolean;
  sort_order: number;
}

/**
 * "Customers also add" — sibling SKUs from the primary item's subcategory, popular
 * first. Renders nothing until there is a primary item with a known subcategory.
 *
 * ponytail: popularity + catalogue order is the recommender. Once booking_items has
 * a few weeks of data, replace the query with a co-booking count
 * (items that appear on the same booking_id as the primary SKU) — same shape.
 */
export function RecommendedAddons({ limit = 3, compact = false }: { limit?: number; compact?: boolean }) {
  const { cart, addons, addAddon } = useCart();
  const [rows, setRows] = React.useState<SkuRow[]>([]);
  const subcategoryId = cart?.subcategoryId;
  const categoryId = cart?.categoryId;

  React.useEffect(() => {
    if (!subcategoryId) {
      setRows([]);
      return;
    }
    let cancelled = false;
    getSupabaseBrowser()
      .from('service_skus')
      .select('id, name, min_price_pence, duration_mins, is_popular, sort_order')
      .eq('subcategory_id', subcategoryId)
      .eq('is_active', true)
      .order('is_popular', { ascending: false })
      .order('sort_order')
      .limit(12)
      .then(({ data }) => {
        if (!cancelled) setRows((data ?? []) as SkuRow[]);
      });
    return () => {
      cancelled = true;
    };
  }, [subcategoryId]);

  if (!cart || !categoryId) return null;
  const chosen = new Set([cart.id, ...addons.map((a) => a.id)]);
  const picks = rows.filter((r) => !chosen.has(r.id)).slice(0, limit);
  if (!picks.length) return null;

  const add = (r: SkuRow) => {
    const item: CartItem = {
      id: r.id,
      selectionType: 'service_sku',
      title: r.name,
      pricePence: r.min_price_pence ?? 0,
      durationMins: r.duration_mins ?? 60,
      categoryId,
      subcategoryId,
    };
    if (addAddon(item)) toast.success(`Added “${r.name}” to your booking.`);
    else toast.error('You can add up to 10 add-ons from the same category.');
  };

  return (
    <section aria-labelledby="recommended-addons-title" className={compact ? 'mt-4' : 'mt-5'}>
      <h3 id="recommended-addons-title" className="text-meta font-bold uppercase tracking-wide text-muted">
        Customers also add
      </h3>
      <ul className="mt-2 space-y-2">
        {picks.map((r) => (
          <li
            key={r.id}
            className="flex items-center justify-between gap-3 rounded-xl border border-hairline bg-white px-3 py-2"
          >
            <div className="min-w-0">
              <p className="truncate text-body-sm font-semibold text-ink">{r.name}</p>
              <p className="text-caption text-muted">
                +{pence(r.min_price_pence ?? 0)} · {formatDuration(r.duration_mins ?? 60)}
              </p>
            </div>
            {/* No min-h-* beside `tap`: Tailwind emits min-h-10 after .tap, so
                the 48px floor lost to 40px. */}
            <button
              type="button"
              onClick={() => add(r)}
              aria-label={`Add ${r.name} to booking`}
              className="tap inline-flex shrink-0 items-center gap-1 rounded-lg border border-accent/40 px-3 text-meta font-bold text-accent-deep transition hover:bg-accent/10"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Add
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
