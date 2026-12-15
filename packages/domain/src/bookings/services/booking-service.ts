import type { SupabaseClient } from '@supabase/supabase-js';
import {
  applyPricingModifiers,
  hourInLondon,
  quote,
  resolveServicePrice,
  type PricingModifierRule,
} from '@urban-assist/domain/pricing';
import { resolveSelection, type AddOnReceipt, type SkuSelection } from '@urban-assist/domain/catalogue';
import { isBookingDispatchable, sendNextOffer } from '@urban-assist/domain/matching';
import { track } from '@urban-assist/domain/analytics';
import { createBookingIntent, refundPaymentIntent, stripe, stripeConfigured } from '@urban-assist/integrations/stripe';
import { appendBookingStatus } from '@urban-assist/integrations/firebase';

/** Stripe's smallest chargeable GBP amount. Below this the PaymentIntent API errors. */
const STRIPE_MIN_CHARGE_PENCE = 30;

export interface CreateBookingInput {
  customerId: string;
  providerServiceId?: string | null;
  serviceSkuId?: string | null;
  addressId: string;
  scheduledAt: string;
  paymentMethod: 'card' | 'cash';
  promoCode?: string | null;
  applyWallet?: boolean;
  notes?: string | null;
  /** Soft dispatch signal — never a hard assignment guarantee. */
  preferredProviderId?: string | null;
  /** Extra SKUs from the same category, booked in the same visit. */
  addonSkuIds?: string[] | null;
  /** Variant / add-on picks keyed by SKU id (primary or extra). IDs only; priced here. */
  selections?: Record<string, SkuSelection> | null;
}

export interface BookingLineItem {
  service_sku_id: string;
  name: string;
  price_pence: number;
  duration_mins: number;
  variant_id?: string | null;
  addons?: AddOnReceipt[];
}

export interface CreateBookingResult {
  booking: any;
  payment: { method: string; clientSecret: string | null };
}

/**
 * Base + modifier-adjusted price for a provider service at a given address/time.
 * Single source for createBooking AND the customer-facing quote endpoint — the
 * displayed number and the charged number must come from the same math.
 */
export async function computeNetServicePrice(
  admin: SupabaseClient,
  // ownerId is required, not optional: the address lookup below runs on the
  // service-role client, so without it a caller could pass any address_id and read
  // the postcode-derived price for a stranger's address. bookings' RLS insert policy
  // only checks customer_id, so it does not backstop this.
  input: {
    providerServiceId?: string | null;
    serviceSkuId?: string | null;
    addressId: string;
    scheduledAt: string;
    ownerId: string;
    addonSkuIds?: string[] | null;
    selections?: Record<string, SkuSelection> | null;
  },
): Promise<{
  svc: { id: string | null; provider_id: string | null; category_id: string | null; sku_id: string | null; price_pence: number };
  basePence: number;
  netPence: number;
  /** Primary SKU first, then add-ons. Empty for legacy provider_service bookings. */
  items: BookingLineItem[];
}> {
  let svc: {
    id: string | null;
    provider_id: string | null;
    category_id: string | null;
    sku_id: string | null;
    price_pence: number;
  } | null = null;

  const items: BookingLineItem[] = [];
  if (input.serviceSkuId) {
    const { data: sku, error } = await admin
      .from('service_skus')
      .select('id, name, min_price_pence, duration_mins, subcategory:service_subcategories!inner(category_id)')
      .eq('id', input.serviceSkuId)
      .eq('is_active', true)
      .single();
    const subcategory = Array.isArray((sku as any)?.subcategory)
      ? (sku as any).subcategory[0]
      : (sku as any)?.subcategory;
    if (error || !sku || !subcategory) throw new Error('service_not_found');
    svc = {
      id: null,
      provider_id: null,
      category_id: subcategory.category_id ?? null,
      sku_id: sku.id,
      price_pence: sku.min_price_pence ?? 0,
    };
    items.push({
      service_sku_id: sku.id,
      name: sku.name,
      price_pence: sku.min_price_pence ?? 0,
      duration_mins: sku.duration_mins ?? 60,
    });
  } else if (input.providerServiceId) {
    const { data, error } = await admin
      .from('provider_services')
      .select('id, provider_id, category_id, sku_id, price_pence')
      .eq('id', input.providerServiceId)
      .eq('is_active', true)
      .single();
    if (error || !data) throw new Error('service_not_found');
    svc = data;
  } else {
    throw new Error('service_not_found');
  }

  // Pricing is platform-managed: the rate comes from the SKU, not from whatever the
  // provider stored on their own row. Legacy provider_services rows have no sku_id
  // and keep their stored price — see resolveServicePrice.
  let sku: { min_price_pence: number | null } | null = null;
  if (svc.sku_id) {
    const { data } = await admin
      .from('service_skus')
      .select('min_price_pence')
      .eq('id', svc.sku_id)
      .eq('is_active', true)
      .maybeSingle();
    sku = data;
  }
  let basePence = resolveServicePrice(svc, sku);

  // Add-ons: more SKUs from the SAME category, priced at catalogue rate and summed
  // into the base before modifiers (modifiers are per category, so one pass is exact).
  // Only the SKU flow carries add-ons; the legacy provider_service path is being retired.
  const addonIds = Array.from(new Set(input.addonSkuIds ?? [])).filter(
    (id) => id !== input.serviceSkuId,
  );
  if (addonIds.length) {
    if (!input.serviceSkuId) throw new Error('addons_require_sku_booking');
    const { data: addons } = await admin
      .from('service_skus')
      .select('id, name, min_price_pence, duration_mins, subcategory:service_subcategories!inner(category_id)')
      .in('id', addonIds)
      .eq('is_active', true);
    if ((addons ?? []).length !== addonIds.length) throw new Error('addon_not_found');
    for (const a of addons ?? []) {
      const sub = Array.isArray((a as any).subcategory) ? (a as any).subcategory[0] : (a as any).subcategory;
      if (sub?.category_id !== svc.category_id) throw new Error('addon_category_mismatch');
      items.push({
        service_sku_id: a.id,
        name: a.name,
        price_pence: a.min_price_pence ?? 0,
        duration_mins: a.duration_mins ?? 60,
      });
      basePence += a.min_price_pence ?? 0;
    }
  }

  // Variants / add-ons (catalogue L4): each pick re-prices its SKU line from DB rows.
  // A variant replaces the line's SKU rate, add-ons stack on it; the delta flows into
  // basePence so modifiers below see the real subtotal. Keys must name a booked SKU.
  const selections = Object.entries(input.selections ?? {});
  if (selections.length) {
    if (selections.some(([skuId]) => !items.some((i) => i.service_sku_id === skuId))) {
      throw new Error('variant_not_found');
    }
    const variantIds = selections.map(([, s]) => s.variantId).filter((id): id is string => !!id);
    const addOnIds = selections.flatMap(([, s]) => (s.addOns ?? []).map((a) => a.addOnId));
    const [{ data: variants }, { data: addOnRows }] = await Promise.all([
      variantIds.length
        ? admin.from('service_sku_variants').select('*').in('id', variantIds)
        : Promise.resolve({ data: [] }),
      addOnIds.length
        ? admin.from('service_sku_addons').select('*').in('id', addOnIds)
        : Promise.resolve({ data: [] }),
    ]);
    for (const [skuId, selection] of selections) {
      const item = items.find((i) => i.service_sku_id === skuId)!;
      const line = resolveSelection(
        { skuId, pricePence: item.price_pence, durationMins: item.duration_mins },
        selection,
        (variants ?? []) as any[],
        (addOnRows ?? []) as any[],
      );
      basePence += line.pence - item.price_pence;
      item.price_pence = line.pence;
      item.duration_mins = line.durationMins;
      item.variant_id = line.variant?.id ?? null;
      item.addons = line.receipt;
      if (line.variant) item.name = `${item.name} (${line.variant.name})`;
    }
  }

  // Resolved outside the fail-open block below on purpose. This is an authorization
  // check, not a pricing input: if it were folded into that try/catch, a foreign
  // address_id would quietly fall through to base price and createBooking would then
  // persist it onto the booking and dispatch offers against it.
  const { data: address } = await admin
    .from('addresses')
    .select('postcode')
    .eq('id', input.addressId)
    .eq('profile_id', input.ownerId)
    .maybeSingle();
  if (!address) throw new Error('address_not_found');

  // Coverage gate (default off): a stale saved address from outside the
  // provider footprint cannot slip through to assignment. Server-side mirror
  // of the PostcodeGate/AddressForm checks — fail-open on RPC outage.
  if (process.env.NEXT_PUBLIC_COVERAGE_GATE === 'on' && address.postcode) {
    try {
      const { data: covered } = await admin.rpc('is_postcode_covered', {
        p_postcode: address.postcode,
        p_category_id: (svc as any)?.category_id ?? null,
      });
      if (covered === false) throw new Error('postcode_not_covered');
    } catch (e) {
      if (e instanceof Error && e.message === 'postcode_not_covered') throw e;
      // Message only: the error object can echo the postcode (PII).
      console.error(
        '[coverage] is_postcode_covered lookup failed, continuing',
        e instanceof Error ? e.message : e,
      );
    }
  }

  // Region / time modifiers (admin /pricing). Fail open so a modifier-table
  // problem never blocks bookings — but never silently.
  let netPence = basePence;
  try {
    const { data: modifiers } = await admin
      .from('pricing_modifiers')
      .select(
        'id, postcode_prefix, start_hour, end_hour, category_id, adjustment_percent, is_active',
      )
      .eq('is_active', true);
    netPence = applyPricingModifiers(
      basePence,
      (modifiers ?? []) as PricingModifierRule[],
      {
        postcode: address.postcode ?? null,
        hour: hourInLondon(input.scheduledAt),
        categoryId: svc.category_id ?? null,
      },
    );
  } catch (err) {
    console.error(
      '[pricing] modifier lookup failed, charging base price',
      err instanceof Error ? err.message : err,
    );
    netPence = basePence;
  }

  // Every line carries both L4 keys. postgrest-js bulk inserts send a key missing from
  // SOME rows as NULL (defaultToNull), not the column default, and addons is NOT NULL:
  // a picked primary + plain extra would fail the booking_items insert.
  return {
    svc,
    basePence,
    netPence,
    items: items.map((i) => ({ ...i, variant_id: i.variant_id ?? null, addons: i.addons ?? [] })),
  };
}

export async function createBooking(
  _db: SupabaseClient,
  admin: SupabaseClient,
  input: CreateBookingInput,
): Promise<CreateBookingResult> {
  // _db (session client) is intentionally unused: authorization happens at the
  // route layer (auth.getUser + ownership checks) and the insert below is
  // service-role only since the bookings INSERT grant is revoked. Kept in the
  // signature so the six call sites do not churn.
  void _db;
  // Same rule as rescheduleBooking (audit #15): the UI disables past windows but the
  // API took any datetime, so a crafted request booked yesterday and dispatched offers.
  // ponytail: past-only; the 2-hour London grid stays a UI rule.
  const when = new Date(input.scheduledAt);
  if (Number.isNaN(when.getTime()) || when.getTime() <= Date.now()) {
    throw new Error('invalid_time');
  }
  // Fail fast before creating anything: a card booking with no Stripe key would
  // otherwise insert the booking, dispatch offers, and THEN die at intent
  // creation — leaving ghost pending_match bookings with live provider offers.
  if (input.paymentMethod === 'card' && !stripeConfigured()) {
    throw new Error('Card payments are not available right now — choose "Pay after service".');
  }

  const { data: customerProfile } = await admin
    .from('profiles')
    .select('is_blocked')
    .eq('id', input.customerId)
    .eq('role', 'customer')
    .maybeSingle();
  if (!customerProfile) throw new Error('customer_not_found');
  if (customerProfile.is_blocked) throw new Error('account_suspended');

  const { svc, basePence, netPence, items } = await computeNetServicePrice(admin, {
    providerServiceId: input.providerServiceId,
    serviceSkuId: input.serviceSkuId,
    addressId: input.addressId,
    scheduledAt: input.scheduledAt,
    ownerId: input.customerId,
    addonSkuIds: input.addonSkuIds,
    selections: input.selections,
  });
  // Multi-item visits (or a variant/add-on pick) run back to back: the slot is the sum
  // of the line durations. Plain single-item bookings leave it to the trigger
  // (202608080003) as before.
  // ponytail: if the sum happens to be exactly 60 the trigger re-derives it from the
  // primary SKU; only wrong when the lines total exactly 60 but the SKU says otherwise.
  const customised = items.some((i) => i.variant_id || i.addons?.length);
  const durationMins =
    items.length > 1 || customised ? items.reduce((sum, i) => sum + i.duration_mins, 0) : undefined;

  // PR11: every eligibility rule (active window, caps, per-user limit,
  // first-booking-only, minimum order, category) runs inside the RPC, which
  // also writes the customer's redemption ledger row and returns the pence
  // off already capped — so the quote treats it as a fixed discount.
  let promo: { id: string; discount_pence: number; redemption_id: string } | null = null;
  if (input.promoCode) {
    // Atomically reserves one redemption; returns nothing if refused.
    // The reservation has to happen before the insert because the discount feeds
    // the totals below, so the insert failure path releases it again.
    const { data: redeemed } = await (admin as any).rpc('redeem_promo_code', {
      p_code: input.promoCode,
      p_customer_id: input.customerId,
      p_subtotal_pence: netPence,
      p_category_id: svc.category_id,
    });
    const p = Array.isArray(redeemed) ? redeemed[0] : redeemed;
    if (p) {
      promo = { id: p.id, discount_pence: Number(p.discount_pence ?? 0), redemption_id: p.redemption_id };
    }
  }

  const q = quote(netPence, promo ? { discount_type: 'fixed', discount_value: promo.discount_pence } : null);

  // Service-role insert: the `booking customer insert` RLS policy is dropped
  // (bookings_insert_lock migration) so a session client can no longer POST
  // forged total_pence/status/provider_id rows to /rest/v1/bookings. The route
  // already authorizes via the session client before calling here; the write
  // itself is trusted server logic with server-computed money.
  const { data: booking, error: bErr } = await admin
    .from('bookings')
    .insert({
      customer_id: input.customerId,
      category_id: svc.category_id,
      service_sku_id: (svc as any).sku_id ?? null,
      provider_service_id: svc.id,
      address_id: input.addressId,
      scheduled_at: input.scheduledAt,
      status: 'pending_match',
      price_pence: q.subtotal_pence,
      // Pre-modifier rate. price_pence is net of both the modifier and the promo,
      // so without this the breakdown cannot be rebuilt from the row.
      base_price_pence: basePence,
      discount_pence: q.discount_pence,
      vat_pence: q.vat_pence,
      total_pence: q.total_pence,
      payment_method: input.paymentMethod,
      promo_code_id: promo?.id ?? null,
      notes: input.notes ?? null,
      preferred_provider_id: input.preferredProviderId ?? null,
      ...(durationMins ? { duration_mins: durationMins } : {}),
    })
    .select()
    .single();
  if (bErr || !booking) {
    // Give the promo redemption back — it was reserved above for a booking that
    // does not exist. Best-effort: the insert failure is what the caller needs to
    // hear about, so a failed release must not mask it.
    if (promo) {
      try {
        await (admin as any).rpc('release_promo_code', { p_redemption_id: promo.redemption_id });
      } catch {
        /* the insert error below is the one that matters */
      }
    }
    // Unique index bookings_dedupe_active_idx: same customer/service/slot with a
    // live prior booking — double-click or back-button resubmission.
    if (bErr?.code === '23505') {
      throw new Error('You already have an active booking for this service at that time.');
    }
    throw new Error(bErr?.message ?? 'insert_failed');
  }

  // Tie the ledger row to the booking it paid for (per-user limits and the
  // account page's redeemed list read it). Best-effort: the booking exists.
  if (promo) {
    await (admin as any)
      .from('promo_redemptions')
      .update({ booking_id: booking.id })
      .eq('id', promo.redemption_id);
  }

  // Line items are the receipt; the booking row keeps the sums. Service role: the
  // table is read-only for customers. A failure here must not strand the booking,
  // so it is treated like the payment-setup failure below.
  if (items.length) {
    const { error: itemsErr } = await admin
      .from('booking_items')
      .insert(items.map((i) => ({ ...i, booking_id: booking.id })));
    if (itemsErr) {
      await admin.from('bookings').delete().eq('id', booking.id);
      if (promo) {
        try {
          await (admin as any).rpc('release_promo_code', { p_redemption_id: promo.redemption_id });
        } catch {
          /* the items error is the one that matters */
        }
      }
      throw new Error(itemsErr.message);
    }
  }

  await appendBookingStatus({
    booking_id: booking.id,
    customer_id: booking.customer_id,
    provider_id: booking.provider_id,
    status: 'pending_match',
    actor_id: input.customerId,
    actor_role: 'customer',
    source: 'booking',
  });

  // Wallet spend happens last, so the failure surface after the debit is only
  // the payment step — which we compensate below. Atomic + capped at the total.
  let walletApplied = 0;
  if (input.applyWallet) {
    const { data } = await admin.rpc('apply_wallet_credit', {
      p_profile_id: input.customerId,
      p_max_pence: q.total_pence,
      p_booking_id: booking.id,
    });
    walletApplied = typeof data === 'number' ? data : 0;
    if (walletApplied > 0) {
      await admin.from('bookings').update({ wallet_applied_pence: walletApplied }).eq('id', booking.id);
    }
  }
  let amountDue = q.total_pence - walletApplied;

  // Stripe rejects a GBP charge below 30p. A wallet balance landing within 29p of
  // the total therefore made the booking unbookable — deterministically, on every
  // retry, until the customer switched wallet credit off. Hand back enough credit
  // to reach the floor rather than failing the booking.
  // ponytail: the customer keeps the difference; a second collection path for 29p
  // costs more than the 29p.
  if (input.paymentMethod === 'card' && amountDue > 0 && amountDue < STRIPE_MIN_CHARGE_PENCE) {
    const giveBack = STRIPE_MIN_CHARGE_PENCE - amountDue;
    await admin.from('wallet_ledger').insert({
      profile_id: input.customerId,
      amount_pence: giveBack,
      reason: 'booking_spend_refund',
      booking_id: booking.id,
    });
    walletApplied -= giveBack;
    await admin
      .from('bookings')
      .update({ wallet_applied_pence: walletApplied })
      .eq('id', booking.id);
    amountDue = STRIPE_MIN_CHARGE_PENCE;
  }

  let clientSecret: string | null = null;
  try {
    if (input.paymentMethod === 'card' && amountDue > 0) {
      // Stripe's own message ("Expired API Key provided: sk_test_…") is ops text and
      // carries a masked key — log it server-side, hand the route a stable code.
      const pi = await createBookingIntent({
        bookingId: booking.id,
        customerId: input.customerId,
        amountPence: amountDue,
        description: `Urban Assist booking ${booking.short_code}`,
        idempotencyKey: `urban-assist:booking:${booking.id}:initial-intent:${amountDue}`,
      }).catch((stripeErr: unknown) => {
        console.error('[booking] Stripe PaymentIntent create failed:', stripeErr);
        throw new Error('payment_setup_failed');
      });
      await admin.from('payments').insert({
        booking_id: booking.id,
        method: 'card',
        stripe_payment_intent_id: pi.id,
        amount_pence: amountDue,
        vat_pence: q.vat_pence,
        status: 'pending',
      });
      clientSecret = pi.client_secret;
    } else {
      // Cash, or fully covered by wallet (amountDue === 0 → nothing to charge).
      await admin.from('payments').insert({
        booking_id: booking.id,
        method: input.paymentMethod,
        amount_pence: amountDue,
        vat_pence: q.vat_pence,
        status: amountDue === 0 ? 'succeeded' : 'pending',
      });
    }
  } catch (e) {
    // Never leave the customer debited for a booking we couldn't set up to pay,
    // and never leave the booking itself live — a lingering pending_match row
    // reads as a real job on the admin/matching side.
    if (walletApplied > 0) {
      await admin.from('wallet_ledger').insert({
        profile_id: input.customerId,
        amount_pence: walletApplied,
        reason: 'booking_spend_refund',
        booking_id: booking.id,
      });
    }
    // wallet_applied_pence → 0 with the give-back: otherwise a later cancel on this
    // dead booking (settleCancelledBookingMoney) would return the same credit again.
    await admin
      .from('bookings')
      .update({ status: 'cancelled', cancelled_at: new Date().toISOString(), wallet_applied_pence: 0 })
      .eq('id', booking.id);
    // Give the promo redemption back here too. The booking exists but is dead, which
    // burns a capped code exactly as an outright insert failure would — releasing only
    // on the insert path left this leak open.
    if (promo) {
      try {
        await (admin as any).rpc('release_promo_code', { p_redemption_id: promo.redemption_id });
      } catch {
        /* the setup error below is the one that matters */
      }
    }
    throw e;
  }

  // Offers go out only once the payment path is established — dispatching
  // before this point pinged providers about bookings that then failed setup.
  try {
    await sendNextOffer(admin, booking.id);
  } catch (err) {
    // Non-fatal for the booking, but a swallowed throw here leaves the booking
    // with no offer and no trace — always leave a log line.
    console.error(
      '[matching] sendNextOffer failed for booking',
      booking.id,
      err instanceof Error ? err.message : err,
    );
  }

  track(admin, input.customerId, {
    type: 'booking.created',
    payload: { booking_id: booking.id, payment_method: input.paymentMethod },
  });

  return { booking, payment: { method: input.paymentMethod, clientSecret } };
}

export interface ConfirmCashPaymentInput {
  bookingId: string;
  userId: string;
  /** When the cash was actually collected (offline replay). Defaults to now. */
  occurredAt?: string;
}

export async function confirmCashPayment(
  db: SupabaseClient,
  admin: SupabaseClient,
  input: ConfirmCashPaymentInput,
): Promise<void> {
  const { data: payment } = await db
    .from('payments')
    .select('id, booking_id, method, status, bookings!inner(customer_id, provider_id, status)')
    .eq('booking_id', input.bookingId)
    .single();
  if (!payment) throw new Error('payment_not_found');

  const b = (payment as any).bookings;
  // Only the assigned provider records cash, and only once the job is under way
  // (audit #16). The customer could mark their own booking paid — the provider then
  // had no cash and no claim — and a provider could "collect" before arriving.
  if (!b.provider_id || input.userId !== b.provider_id) throw new Error('forbidden');
  if (b.status !== 'in_progress' && b.status !== 'completed') throw new Error('not_started');
  if (payment.method !== 'cash') throw new Error('not_cash');
  // Replays from the provider offline outbox (and the customer corroborating)
  // must not move the collection time: the first confirmation wins.
  if (payment.status === 'succeeded') return;

  // The read above is the authorization boundary (RLS-scoped `db` + the explicit
  // participant check). The write must use the service-role client: `payments` has
  // RLS enabled with SELECT-only policies (0002_rls.sql), so an update via `db`
  // silently matches zero rows and the caller wrongly reports success.
  const { error: updateError } = await admin
    .from('payments')
    .update({ status: 'succeeded', cash_collected_at: input.occurredAt ?? new Date().toISOString() })
    .eq('id', payment.id)
    // Conditional, so two concurrent confirmations cannot both write (first
    // collection time wins) and a refunded row is never revived.
    .in('status', ['pending', 'authorized', 'failed']);
  if (updateError) throw new Error(updateError.message);

  track(admin, input.userId, {
    type: 'cash.collected',
    payload: { booking_id: input.bookingId },
  });
}

export interface RetryMatchingInput {
  bookingId: string;
  userId: string;
}

const RETRYABLE_STATUSES = ['unmatched'] as const;

export async function retryMatching(
  db: SupabaseClient,
  admin: SupabaseClient,
  input: RetryMatchingInput,
): Promise<void> {
  const { data: booking, error: getErr } = await admin
    .from('bookings')
    .select('id, customer_id, status')
    .eq('id', input.bookingId)
    .single();
  if (getErr || !booking) throw new Error('booking_not_found');
  if (booking.customer_id !== input.userId) throw new Error('forbidden');
  if (!RETRYABLE_STATUSES.includes(booking.status)) throw new Error('not_retryable');

  const { data: updated, error: updateErr } = await admin
    .from('bookings')
    .update({ status: 'pending_match', provider_id: null, matched_at: null })
    .eq('id', input.bookingId)
    .in('status', RETRYABLE_STATUSES)
    .select('id')
    .maybeSingle();
  if (updateErr) throw new Error(updateErr.message);
  if (!updated) throw new Error('booking_update_conflict');

  // Only withdraw existing offers after the guarded transition succeeds. This
  // keeps a concurrent state change from deleting dispatch data while returning
  // a conflict to the caller.
  const { error: offersErr } = await admin
    .from('booking_offers')
    .delete()
    .eq('booking_id', input.bookingId);
  if (offersErr) throw new Error(offersErr.message);

  await appendBookingStatus({
    booking_id: booking.id,
    customer_id: booking.customer_id,
    provider_id: null,
    status: 'pending_match',
    actor_id: input.userId,
    actor_role: 'customer',
    source: 'customer',
  });

  await sendNextOffer(admin, input.bookingId);
}

/**
 * Aikido 9.7: card bookings are only offered once paid, so one whose checkout was abandoned
 * would sit in pending_match forever (Stripe sends no event for a never-confirmed intent),
 * clogging the cascade sweeper's oldest-first scan. Cancel those past the grace window and
 * settle them like a customer cancel: wallet credit back, open intent cancelled.
 */
export const UNPAID_CARD_BOOKING_GRACE_MS = 2 * 60 * 60 * 1000;

export async function expireUnpaidCardBookings(
  admin: SupabaseClient,
  now: number = Date.now(),
): Promise<{ expired: number; errors: number }> {
  const cutoff = new Date(now - UNPAID_CARD_BOOKING_GRACE_MS).toISOString();
  // ponytail: 200 per run; a backlog drains over successive nightly runs.
  const { data: stale, error } = await admin
    .from('bookings')
    .select('id, customer_id')
    .eq('status', 'pending_match')
    .eq('payment_method', 'card')
    .lt('created_at', cutoff)
    .order('created_at', { ascending: true })
    .limit(200);
  if (error) throw error;

  let expired = 0;
  let errors = 0;
  for (const b of stale ?? []) {
    try {
      if (await isBookingDispatchable(admin, b.id)) continue; // paid: the sweeper owns it
      const { data: cancelled } = await admin
        .from('bookings')
        .update({ status: 'cancelled', cancelled_at: new Date(now).toISOString(), cancellation_reason: 'payment_not_completed' })
        .eq('id', b.id)
        .eq('status', 'pending_match')
        .select('id')
        .maybeSingle();
      if (!cancelled) continue;
      await appendBookingStatus({
        booking_id: b.id,
        customer_id: b.customer_id,
        provider_id: null,
        status: 'cancelled',
        actor_id: null,
        actor_role: 'system',
        source: 'booking',
      });
      await settleCancelledBookingMoney(admin, b.id);
      expired += 1;
    } catch (err) {
      errors += 1;
      console.error('[bookings] expire unpaid card booking failed', b.id, err instanceof Error ? err.message : err);
    }
  }
  return { expired, errors };
}

export interface CancelBookingInput {
  bookingId: string;
  userId: string;
  reason?: string | null;
}

/**
 * Customer-initiated cancellation, only before the provider is en route.
 * Card payments that already captured are refunded in full via Stripe.
 */
const CANCELLABLE_STATUSES = ['pending_match', 'unmatched', 'assigned'];

export interface CancelSettlement {
  walletReturnedPence: number;
  refundedPence: number;
  intentsCancelled: number;
  /** Intents still 'processing' at Stripe — their succeeded/failed webhook settles them. */
  awaitingSettlement: number;
}

const UNPAID_INTENT_STATES = ['requires_payment_method', 'requires_confirmation', 'requires_action', 'requires_capture'];

/**
 * Gives the customer their money back for a CANCELLED booking, whoever cancelled it
 * (customer, provider or admin status change — audit #5/#6). Idempotent and safe to
 * re-run: a retried cancel, the provider route's outbox replay and the webhook all
 * call it.
 *
 *  - Wallet credit: one 'booking_cancel_refund' ledger row per booking (a partial
 *    unique index makes a repeat a no-op), then wallet_applied_pence → 0.
 *  - Card: Stripe is the truth, not the payments row (which can lag a webhook).
 *    succeeded → refund whatever is still unrefunded, keyed by what was already
 *    refunded so a retry reuses the key; not yet paid → cancel the intent, so a late
 *    bank redirect can't charge for a cancelled job; processing → left to the
 *    succeeded webhook, which calls this again.
 *
 * NOT used by the admin's deliberate partial Refund + cancel (issueRefund), which must
 * never be topped up.
 */
export async function settleCancelledBookingMoney(
  admin: SupabaseClient,
  bookingId: string,
): Promise<CancelSettlement> {
  const out: CancelSettlement = { walletReturnedPence: 0, refundedPence: 0, intentsCancelled: 0, awaitingSettlement: 0 };
  const { data: booking, error } = await admin
    .from('bookings')
    .select('id, status, customer_id, wallet_applied_pence, cancel_refund_manual')
    .eq('id', bookingId)
    .single();
  if (error || !booking) throw new Error('booking_not_found');
  if (booking.status !== 'cancelled') throw new Error('booking_not_cancelled');
  // An admin settled this cancellation by hand (a deliberate, possibly partial,
  // refund): re-entry must never top it up.
  if (booking.cancel_refund_manual) return out;

  const wallet = booking.wallet_applied_pence ?? 0;
  if (wallet > 0) {
    const { error: ledgerErr } = await admin.from('wallet_ledger').insert({
      profile_id: booking.customer_id,
      amount_pence: wallet,
      reason: 'booking_cancel_refund',
      booking_id: booking.id,
    });
    // 23505 = already returned on an earlier attempt that died before zeroing.
    if (ledgerErr && ledgerErr.code !== '23505') throw new Error(ledgerErr.message);
    if (!ledgerErr) out.walletReturnedPence = wallet;
    const { error: zeroErr } = await admin.from('bookings').update({ wallet_applied_pence: 0 }).eq('id', booking.id);
    if (zeroErr) throw new Error(zeroErr.message);
  }

  const { data: payments, error: payErr } = await admin
    .from('payments')
    .select('id, method, status, stripe_payment_intent_id')
    .eq('booking_id', bookingId);
  if (payErr) throw new Error(payErr.message);

  for (const p of payments ?? []) {
    if (p.method !== 'card' || !p.stripe_payment_intent_id || p.status === 'refunded') continue;
    const pi = await stripe().paymentIntents.retrieve(p.stripe_payment_intent_id, { expand: ['latest_charge'] });

    if (pi.status === 'succeeded') {
      const charge = typeof pi.latest_charge === 'object' && pi.latest_charge ? pi.latest_charge : null;
      const alreadyRefunded = charge?.amount_refunded ?? 0;
      const remaining = Math.max(pi.amount - alreadyRefunded, 0);
      if (remaining > 0) {
        await refundPaymentIntent(pi.id, remaining, `urban-assist:booking:${bookingId}:cancel-refund:${pi.id}:${alreadyRefunded}`);
        out.refundedPence += remaining;
      }
      // pi.amount is the maximum refundable, so this can never move refunded_pence back.
      const { error: upErr } = await admin.from('payments').update({ status: 'refunded', refunded_pence: pi.amount }).eq('id', p.id);
      if (upErr) throw new Error(upErr.message);
    } else if (UNPAID_INTENT_STATES.includes(pi.status)) {
      // If the intent succeeds between retrieve and cancel, Stripe rejects the cancel and
      // this throws; the retry (or the succeeded webhook) then takes the refund branch.
      await stripe().paymentIntents.cancel(pi.id, { cancellation_reason: 'abandoned' }, {
        idempotencyKey: `urban-assist:booking:${bookingId}:cancel-intent:${pi.id}`,
      });
      await admin.from('payments').update({ status: 'failed' }).eq('id', p.id).in('status', ['pending', 'authorized', 'failed']);
      out.intentsCancelled += 1;
    } else if (pi.status === 'canceled') {
      await admin.from('payments').update({ status: 'failed' }).eq('id', p.id).in('status', ['pending', 'authorized']);
    } else {
      // 'processing': money in flight. Its payment_intent.succeeded webhook sees the
      // cancelled booking and calls this again.
      out.awaitingSettlement += 1;
    }
  }
  return out;
}

export async function cancelBooking(
  admin: SupabaseClient,
  input: CancelBookingInput,
): Promise<void> {
  const { data: booking, error: getErr } = await admin
    .from('bookings')
    .select('id, customer_id, provider_id, status, scheduled_at, wallet_applied_pence')
    .eq('id', input.bookingId)
    .single();
  if (getErr || !booking) throw new Error('booking_not_found');
  if (booking.customer_id !== input.userId) throw new Error('forbidden');
  // A retry after the refund step failed: the booking is already cancelled, so
  // finish settling the money instead of answering not_cancellable with the
  // customer's money still taken. settleCancelledBookingMoney is idempotent.
  if (booking.status === 'cancelled') {
    await settleCancelledBookingMoney(admin, booking.id);
    return;
  }
  if (!CANCELLABLE_STATUSES.includes(booking.status)) throw new Error('not_cancellable');

  // Withdraw any outstanding offers so providers stop seeing the job.
  await admin.from('booking_offers').delete().eq('booking_id', input.bookingId);

  const { data: cancelled, error: updateErr } = await admin
    .from('bookings')
    .update({
      status: 'cancelled',
      cancelled_at: new Date().toISOString(),
      cancellation_reason: input.reason ?? 'customer_cancelled',
    })
    .eq('id', input.bookingId)
    // Guard against a concurrent provider status change between read and write.
    .in('status', CANCELLABLE_STATUSES)
    .select('id')
    .maybeSingle();
  if (updateErr) throw new Error(updateErr.message);
  if (!cancelled) throw new Error('booking_update_conflict');

  await appendBookingStatus({
    booking_id: booking.id,
    customer_id: booking.customer_id,
    provider_id: booking.provider_id,
    status: 'cancelled',
    actor_id: input.userId,
    actor_role: 'customer',
    source: 'customer',
  });

  // Wallet credit back + card refunded in full (or the unpaid intent cancelled).
  //
  // There was a £10 fee here for cancellations inside 24 hours. Nothing disclosed
  // it: CANCELLATION_POLICY promises "refunded in full", the terms page renders
  // that constant verbatim, and the constant's own docstring asserts this function
  // charges "no fee and no time window" — it was describing a cleanup that removed
  // the claim from the UI but left the charge in the code. Undisclosed and
  // unrefundable is the wrong side of the Consumer Rights Act 2015, so the fee
  // goes rather than the promise. Reinstating it means changing the policy
  // constant and the terms page in the same commit.

  track(admin, input.userId, {
    type: 'booking.cancelled',
    payload: { booking_id: input.bookingId, reason: input.reason ?? null },
  });

  // Tell the assigned provider their job is gone — BEFORE the money step, so a
  // Stripe failure there can't leave a provider travelling to a cancelled job.
  if (booking.provider_id) {
    await admin.from('notifications').insert({
      profile_id: booking.provider_id,
      type: 'booking.cancelled',
      payload: { booking_id: input.bookingId },
    });
  }

  try {
    await settleCancelledBookingMoney(admin, booking.id);
  } catch (err) {
    // The booking is cancelled; the refund is not done. Record it (the customer's
    // retry re-runs the settle) and surface the error to the caller.
    const message = err instanceof Error ? err.message : String(err);
    await admin.from('audit_log').insert({
      actor_id: input.userId,
      action: 'booking.cancel_refund_failed',
      entity_type: 'booking',
      entity_id: booking.id,
      new_data: { source: 'customer', error: message.slice(0, 500) },
    });
    throw err;
  }
}

export interface RescheduleBookingInput {
  bookingId: string;
  userId: string;
  scheduledAt: string;
}

// ponytail: reschedule only before a provider is attached — changing the time
// under an assigned provider needs a consent loop we don't have yet. Assigned
// customers cancel (free, full refund) and rebook instead.
const RESCHEDULABLE_STATUSES = ['pending_match', 'unmatched'];

export async function rescheduleBooking(
  admin: SupabaseClient,
  input: RescheduleBookingInput,
): Promise<void> {
  const when = new Date(input.scheduledAt);
  if (Number.isNaN(when.getTime()) || when.getTime() < Date.now()) {
    throw new Error('invalid_time');
  }

  const { data: booking, error: getErr } = await admin
    .from('bookings')
    .select('id, customer_id, status')
    .eq('id', input.bookingId)
    .single();
  if (getErr || !booking) throw new Error('booking_not_found');
  if (booking.customer_id !== input.userId) throw new Error('forbidden');
  if (!RESCHEDULABLE_STATUSES.includes(booking.status)) throw new Error('not_reschedulable');

  const { data: rescheduled, error: updateErr } = await admin
    .from('bookings')
    .update({ status: 'pending_match', scheduled_at: when.toISOString() })
    .eq('id', input.bookingId)
    .in('status', RESCHEDULABLE_STATUSES)
    .select('id')
    .maybeSingle();
  if (updateErr) throw new Error(updateErr.message);
  if (!rescheduled) throw new Error('booking_update_conflict');

  if (booking.status === 'unmatched') {
    await appendBookingStatus({
      booking_id: booking.id,
      customer_id: booking.customer_id,
      provider_id: null,
      status: 'pending_match',
      actor_id: input.userId,
      actor_role: 'customer',
      source: 'customer',
    });
  }

  // Unmatched bookings re-enter the matching queue at the new time.
  if (booking.status === 'unmatched') {
    await admin.from('booking_offers').delete().eq('booking_id', input.bookingId);
    await sendNextOffer(admin, input.bookingId);
  }
}

export interface UpdateJobStatusInput {
  bookingId: string;
  providerId: string;
  status: 'on_the_way' | 'arrived' | 'in_progress' | 'completed' | 'cancelled';
  cancellationReason?: string | null;
  /** Client-reported event time (already clamped by the route); defaults to now. */
  occurredAt?: string;
}

export interface ApplyProviderJobEventInput extends UpdateJobStatusInput {
  /**
   * Client-generated id from the provider outbox. Replays of the same id return
   * the current booking with `duplicate: true` and change nothing.
   */
  clientEventId?: string | null;
  /** Required by the database when status is in_progress. */
  startCode?: string | null;
  /** Serialised completion report, written only on the completed transition. */
  completionReport?: string | null;
}

export interface AppliedProviderJobEvent {
  booking: any;
  /**
   * True when the call performed no side effect: the event id was already
   * claimed, or the booking was already at the requested status. Callers must
   * skip notifications and audit fan-out in that case.
   */
  duplicate: boolean;
}

/**
 * Apply one provider job event atomically (migration 20261102090000).
 *
 * The reservation, transition check, start-code verification and booking update
 * happen inside a single database transaction. This replaces the old
 * claim-after-write pattern, where a lost reply left the booking advanced but
 * the event unclaimed.
 *
 * Must be called with the service-role client: the RPC trusts p_provider_id and
 * is not executable by anon/authenticated.
 */
export async function applyProviderJobEvent(
  admin: SupabaseClient,
  input: ApplyProviderJobEventInput,
): Promise<AppliedProviderJobEvent> {
  const { data, error } = await (admin as any).rpc('apply_provider_job_event', {
    p_booking_id: input.bookingId,
    p_provider_id: input.providerId,
    p_status: input.status,
    p_client_event_id: input.clientEventId ?? null,
    p_occurred_at: input.occurredAt ?? new Date().toISOString(),
    p_cancellation_reason: input.cancellationReason ?? null,
    p_start_code: input.startCode ?? null,
    p_completion_report: input.completionReport ?? null,
  });
  if (error) throw new Error(error.message);

  // PostgREST returns a jsonb scalar as-is, but a composite-returning overload
  // would arrive as a one-row array; accept both so the call site stays simple.
  const result = Array.isArray(data) ? data[0] : data;
  // A rejected start code comes back as { error } (not a raised exception) so
  // the database keeps the attempt count; surface it like any other failure.
  if (typeof result?.error === 'string') throw new Error(result.error);
  if (!result?.booking) throw new Error('job_event_failed');
  return { booking: result.booking, duplicate: result.duplicate === true };
}

// Moved to ../job-status.ts (dependency-free) so client components can import it
// without dragging this module's matching/firebase-admin chain into their bundle.
// Re-exported here so existing server-side import sites keep working.
export { JOB_STATUS_TRANSITIONS, canProviderCancel } from '../job-status';

export async function updateJobStatus(
  db: SupabaseClient,
  input: UpdateJobStatusInput,
): Promise<any> {
  // Kept as the side-effecting wrapper for server callers that do not carry an
  // offline event id. The atomicity lives in applyProviderJobEvent; this only
  // adds the Firestore history row when the transition actually happened.
  const { booking, duplicate } = await applyProviderJobEvent(db, input);
  if (!duplicate) {
    await appendBookingStatus({
      booking_id: booking.id,
      customer_id: booking.customer_id,
      provider_id: booking.provider_id,
      status: booking.status,
      actor_id: input.providerId,
      actor_role: 'provider',
      source: 'provider',
    });
  }
  return booking;
}
