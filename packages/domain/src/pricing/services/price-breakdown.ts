/**
 * Turning a stored booking row back into the lines the customer was shown.
 *
 * `bookings.price_pence` is net of both the region/time modifier and the promo, so
 * neither the advertised rate nor the uplift can be read off it directly. This
 * reverses that: `price_pence + discount_pence` is the pre-discount charge, and the
 * gap between it and `base_price_pence` is the modifier. Both the checkout summary
 * and the receipt render from here so a customer cannot be shown the same booking
 * broken down two different ways.
 */

/** Stripe rejects a GBP charge below 30p. Mirrored from booking-service. */
export const STRIPE_MIN_CHARGE_PENCE = 30;

/**
 * How much wallet credit a booking will actually consume.
 *
 * createBooking caps the spend at the total and then hands back enough credit to
 * clear Stripe's 30p floor, so a checkout summary that simply subtracted the whole
 * balance would promise a deduction the server will not make. Same rules, one place,
 * so the "Wallet credit" row and the amount charged agree.
 */
export function walletToApply(
  balancePence: number,
  totalPence: number,
  paymentMethod: 'card' | 'cash',
): number {
  const applied = Math.max(0, Math.min(balancePence, totalPence));
  const due = totalPence - applied;
  if (paymentMethod === 'card' && due > 0 && due < STRIPE_MIN_CHARGE_PENCE) {
    return Math.max(0, applied - (STRIPE_MIN_CHARGE_PENCE - due));
  }
  return applied;
}

export interface PriceBreakdownLine {
  label: string;
  pence: number;
  negative?: boolean;
}

export interface PriceBreakdownInput {
  /** Charge before the promo, after modifiers. */
  prePromoPence: number;
  /** Catalogue rate before modifiers. Null on bookings created before the column existed. */
  basePence: number | null;
  discountPence?: number;
  /** Wallet credit already deducted from what the customer owes. */
  walletPence?: number;
  /** Stored booking total, VAT included, before wallet credit. */
  totalPence: number;
}

export interface PriceBreakdown {
  /** What belongs on the item row: the advertised rate when one is known. */
  netPence: number;
  discountPence: number;
  /** Undefined rather than empty so it can go straight to PriceSummary's optional prop. */
  extraLines?: PriceBreakdownLine[];
  totalPence: number;
}

export function priceBreakdown({
  prePromoPence,
  basePence,
  discountPence = 0,
  walletPence = 0,
  totalPence,
}: PriceBreakdownInput): PriceBreakdown {
  // No base recorded means no honest claim about a modifier, so the item row keeps
  // the charge as-is rather than asserting the uplift was zero.
  const adjustment = basePence == null ? 0 : prePromoPence - basePence;
  const extraLines: PriceBreakdownLine[] = [];

  if (adjustment !== 0) {
    extraLines.push({
      label: adjustment > 0 ? 'Peak time / area adjustment' : 'Off-peak reduction',
      pence: Math.abs(adjustment),
      negative: adjustment < 0,
    });
  }
  if (walletPence > 0) {
    extraLines.push({ label: 'Wallet credit', pence: walletPence, negative: true });
  }

  return {
    netPence: adjustment === 0 ? prePromoPence : (basePence as number),
    discountPence,
    extraLines: extraLines.length > 0 ? extraLines : undefined,
    totalPence: totalPence - walletPence,
  };
}
