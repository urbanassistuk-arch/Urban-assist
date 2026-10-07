/**
 * Which rail actually settled a charge, for analytics. Wallets surface as a
 * `card` charge with `card.wallet.type` ('apple_pay' / 'google_pay'), so that
 * wins; everything else is `payment_method_details.type` ('card', 'link',
 * 'klarna', …). Pure — the webhook resolves the charge, this just labels it.
 */
export function chargeMethodLabel(charge: {
  payment_method_details?: {
    type?: string;
    card?: { wallet?: { type?: string } | null } | null;
  } | null;
}): string | undefined {
  const details = charge.payment_method_details;
  if (!details?.type) return undefined;
  return details.card?.wallet?.type ?? details.type;
}
