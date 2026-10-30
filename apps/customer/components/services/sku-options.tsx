'use client';
import { Minus, Plus } from 'lucide-react';
import { pence } from '@urban-assist/lib';
import type { CartSelection } from '../cart-context';

export interface SkuOptionRows {
  variants?: { id: string; name: string; price_pence: number }[];
  addOns?: { id: string; name: string; price_pence: number; max_quantity: number }[];
}

/** Variant radio group + add-on steppers for one SKU (catalogue L4). Renders nothing without options. */
export function SkuOptions({
  variants = [],
  addOns = [],
  basePence,
  value,
  onChange,
}: SkuOptionRows & {
  basePence: number;
  value: CartSelection | undefined;
  onChange: (next: CartSelection | undefined) => void;
}) {
  if (!variants.length && !addOns.length) return null;

  const qty = (id: string) => value?.addOns?.find((a) => a.addOnId === id)?.quantity ?? 0;
  const emit = (next: CartSelection) =>
    onChange(next.variantId || next.addOns?.length ? next : undefined);

  const pickVariant = (id: string | undefined) => {
    const v = variants.find((x) => x.id === id);
    emit({ ...value, variantId: v?.id, variantName: v?.name });
  };
  const setQty = (id: string, quantity: number) => {
    const row = addOns.find((a) => a.id === id)!;
    const rest = (value?.addOns ?? []).filter((a) => a.addOnId !== id);
    emit({ ...value, addOns: quantity > 0 ? [...rest, { addOnId: id, name: row.name, quantity }] : rest });
  };

  return (
    <section className="space-y-4 rounded-2xl border border-hairline bg-white p-4 shadow-card">
      {variants.length > 0 && (
        <fieldset className="space-y-2">
          <legend className="text-base font-bold text-ink">Choose an option</legend>
          {[{ id: undefined, name: 'Standard', price_pence: basePence }, ...variants].map((v) => (
            <label
              key={v.id ?? 'standard'}
              className="tap flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-hairline px-3 py-2 transition-colors hover:bg-bg/25 has-[:checked]:border-accent has-[:checked]:bg-accent/5"
            >
              <input
                type="radio"
                name="sku-variant"
                checked={(value?.variantId ?? undefined) === v.id}
                onChange={() => pickVariant(v.id)}
                className="h-5 w-5 accent-[rgb(var(--accent))]"
              />
              <span className="min-w-0 flex-1 text-sm text-ink">{v.name}</span>
              <span className="font-mono-utility text-sm tabular-nums text-ink">{pence(v.price_pence)}</span>
            </label>
          ))}
        </fieldset>
      )}
      {addOns.length > 0 && (
        <fieldset className="space-y-2">
          <legend className="text-base font-bold text-ink">Extras</legend>
          {addOns.map((a) => {
            const q = qty(a.id);
            return (
              <div key={a.id} className="flex min-h-11 items-center gap-3 rounded-xl border border-hairline px-3 py-2">
                <span className="min-w-0 flex-1 text-sm text-ink">
                  {a.name}
                  <span className="ml-2 font-mono-utility text-xs tabular-nums text-muted">+{pence(a.price_pence)}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setQty(a.id, q - 1)}
                  disabled={q === 0}
                  aria-label={`Remove one ${a.name}`}
                  className="tap grid h-9 w-9 place-items-center rounded-lg border border-hairline text-ink disabled:opacity-40"
                >
                  <Minus className="h-4 w-4" aria-hidden="true" />
                </button>
                <output aria-live="polite" aria-label={`${a.name} quantity`} className="w-5 text-center font-mono-utility text-sm tabular-nums">
                  {q}
                </output>
                <button
                  type="button"
                  onClick={() => setQty(a.id, q + 1)}
                  disabled={q >= a.max_quantity}
                  aria-label={`Add one ${a.name}`}
                  className="tap grid h-9 w-9 place-items-center rounded-lg border border-hairline text-ink disabled:opacity-40"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </fieldset>
      )}
    </section>
  );
}
