/**
 * Urban Assist is a disclosed agent, not the supplier.
 *
 * The professional supplies the work to the customer; the platform arranges the
 * booking and collects payment on their behalf, then charges them commission. That
 * means the platform has no VAT to charge on the service — only, once it crosses
 * the £90k registration threshold on COMMISSION income, on its own fee. It is not
 * registered today, and neither are most sole-trader providers, so no VAT is
 * charged anywhere and vat_pence is 0.
 *
 * The column and the field stay because the historical rows carry real VAT that was
 * charged under the previous principal model, and because a registered platform will
 * need them again. Do not delete them to "clean up" a field that reads zero.
 *
 * If this reverts to a principal model, VAT goes back on the SUBTOTAL (post-discount),
 * which is what the tests below still pin.
 */

export interface Promo {
  discount_type: 'percent' | 'fixed';
  discount_value: number;
}

export interface PriceQuote {
  net_pence: number;
  discount_pence: number;
  subtotal_pence: number;
  vat_pence: number;
  total_pence: number;
}

/**
 * Where a booking's price comes from.
 *
 * Pricing is platform-managed: the rate lives on the SKU, and a provider chooses
 * which SKUs they offer rather than what they charge. provider_services.price_pence
 * is retained (it is still written server-side, and legacy rows predate SKUs) but is
 * only used when the row has no sku_id — otherwise migrating every historical row
 * would be a prerequisite for this change.
 */
export function resolveServicePrice(
  service: { sku_id?: string | null; price_pence?: number | null },
  sku?: { min_price_pence?: number | null } | null,
): number {
  if (service.sku_id && sku && typeof sku.min_price_pence === 'number') {
    return sku.min_price_pence;
  }
  return service.price_pence ?? 0;
}

export function quote(net_pence: number, promo?: Promo | null): PriceQuote {
  const discount = promo
    ? promo.discount_type === 'percent'
      ? Math.round((net_pence * promo.discount_value) / 100)
      : Math.min(promo.discount_value, net_pence)
    : 0;
  const subtotal = Math.max(0, net_pence - discount);
  // Agent model: no VAT on the service. See the module docstring.
  const vat = 0;
  return {
    net_pence,
    discount_pence: discount,
    subtotal_pence: subtotal,
    vat_pence: vat,
    total_pence: subtotal + vat,
  };
}
