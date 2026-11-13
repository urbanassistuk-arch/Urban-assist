// What a provider is owed for a completed card booking, after refunds and lost
// disputes. Mirrors public.payout_entitlement_pence (20261114110000) exactly —
// claim_booking_payout, the reversal reconcile and every payout screen use the
// same number, and claim-payout.db.test.ts pins JS == SQL.
//
// price_pence is the ex-VAT subtotal after promo; total_pence = price + VAT; the
// card charged total − wallet credit. A card refund returns VAT-inclusive cash, so
// only its ex-VAT share (× price / total) comes off the provider's basis — dividing
// by the card amount would over-deduct whenever wallet credit funded part of it.

/** Ex-VAT basis left after cash refunded + disputes lost (never below 0). */
export function payoutBasisPence(pricePence: number, totalPence: number, lostCashPence: number): number {
  if (totalPence <= 0) return pricePence;
  const lost = Math.min(Math.max(lostCashPence, 0), totalPence);
  return Math.max(pricePence - Math.round((lost * pricePence) / totalPence), 0);
}

/** Commission-net amount owed on a booking. Same rounding as commission_bps maths. */
export function payoutEntitlementPence(
  pricePence: number,
  totalPence: number,
  lostCashPence: number,
  commissionBps: number,
): number {
  const basis = payoutBasisPence(pricePence, totalPence, lostCashPence);
  return basis - Math.round((basis * commissionBps) / 10000);
}

/**
 * Pence to claw back from an already-paid transfer. Order-independent: the paid
 * amount may predate or postdate a refund, and already-reversed comes from Stripe
 * (transfer.amount_reversed), never a local counter.
 */
export function payoutReversalDeltaPence(
  paidPence: number,
  entitlementPence: number,
  alreadyReversedPence: number,
): number {
  return Math.max(paidPence - entitlementPence - alreadyReversedPence, 0);
}
