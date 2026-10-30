import { z } from 'zod';
import type { SkuSelection } from '@urban-assist/domain/catalogue';

/** Variant / add-on picks keyed by SKU id. IDs and quantities only: the server prices them. */
export const SelectionsSchema = z
  .record(
    z.string().uuid(),
    z.object({
      variant_id: z.string().uuid().nullable().optional(),
      addons: z
        .array(z.object({ addon_id: z.string().uuid(), quantity: z.number().int().min(0).max(20) }))
        .max(20)
        .optional(),
    }),
  )
  .refine((r) => Object.keys(r).length <= 11, 'too_many_selections') // primary + 10 extras
  .optional();

export function toSkuSelections(
  raw: z.infer<typeof SelectionsSchema>,
): Record<string, SkuSelection> | undefined {
  if (!raw) return undefined;
  return Object.fromEntries(
    Object.entries(raw).map(([skuId, s]) => [
      skuId,
      { variantId: s.variant_id ?? null, addOns: (s.addons ?? []).map((a) => ({ addOnId: a.addon_id, quantity: a.quantity })) },
    ]),
  );
}
