// Build-time guard: importing this module from a 'use client' component fails
// the build instead of shipping STRIPE_SECRET_KEY to the browser.
import 'server-only';
import Stripe from 'stripe';

let _stripe: Stripe | null = null;

/** True when a usable secret key is configured (empty string counts as missing). */
export function stripeConfigured(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY?.trim());
}

export const STRIPE_TIMEOUT_MS = 20_000;
export const STRIPE_MAX_NETWORK_RETRIES = 2;

export function stripe(): Stripe {
  if (_stripe) return _stripe;
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key) {
    console.warn('[homeease] STRIPE_SECRET_KEY missing — Stripe calls will fail');
  }
  // ponytail: '' previously slipped past `??` and sent an empty Bearer header
  _stripe = new Stripe(key || 'sk_test_placeholder', {
    // Keep the API pin aligned with stripe 23's literal type. PaymentIntents use
    // automatic_payment_methods, which remains supported by Endive.
    apiVersion: '2026-10-28.endive',
    typescript: true,
    timeout: STRIPE_TIMEOUT_MS,
    maxNetworkRetries: STRIPE_MAX_NETWORK_RETRIES,
  });
  return _stripe;
}

export interface CreateBookingIntentParams {
  bookingId: string;
  customerId: string;
  amountPence: number;
  description: string;
  /** Same key → Stripe returns the same intent (24h), so a double submit can't mint two. */
  idempotencyKey?: string;
}

/** Refund of a payment intent (full or partial). */
export async function refundPaymentIntent(
  paymentIntentId: string,
  amountPence?: number,
  idempotencyKey?: string,
) {
  return stripe().refunds.create(
    {
      payment_intent: paymentIntentId,
      ...(amountPence !== undefined ? { amount: amountPence } : {}),
    },
    idempotencyKey ? { idempotencyKey } : undefined,
  );
}

export async function createBookingIntent(params: CreateBookingIntentParams) {
  return stripe().paymentIntents.create(
    {
      amount: params.amountPence,
      currency: 'gbp',
      description: params.description,
      automatic_payment_methods: { enabled: true },
      metadata: {
        booking_id: params.bookingId,
        customer_profile_id: params.customerId,
      },
    },
    params.idempotencyKey ? { idempotencyKey: params.idempotencyKey } : undefined,
  );
}

export async function createTipIntent(params: {
  bookingId: string;
  customerId: string;
  providerStripeAccountId: string;
  amountPence: number;
  /** Same key → Stripe returns the same intent (24h), stopping double-tip charges on retries. */
  idempotencyKey?: string;
}) {
  const idempotencyKey =
    params.idempotencyKey ??
    `urban-assist:tip:${params.bookingId}:${params.customerId}:${params.amountPence}:${params.providerStripeAccountId}`;
  return stripe().paymentIntents.create(
    {
      amount: params.amountPence,
      currency: 'gbp',
      description: `Tip for booking #${params.bookingId}`,
      automatic_payment_methods: { enabled: true },
      application_fee_amount: 0,
      transfer_data: {
        destination: params.providerStripeAccountId,
      },
      metadata: {
        booking_id: params.bookingId,
        customer_profile_id: params.customerId,
        is_tip: 'true',
      },
    },
    { idempotencyKey },
  );
}
