import { loadStripe } from '@stripe/stripe-js/pure';

/**
 * Single lazy entry to Stripe.js.
 *
 * Imported from '@stripe/stripe-js/pure' so merely bundling this module does
 * NOT inject js.stripe.com/v3 — the script downloads only when getStripe()
 * first resolves (i.e. when the user actually reaches a card payment).
 * Module-level memo per Stripe's guidance against recreating the promise on
 * render. Call sites warm it up fire-and-forget where the user signals card
 * intent, so the download overlaps the PaymentIntent round-trip instead of
 * serialising after it.
 *
 * Recorded trade-off: /pure opts out of Stripe's automatic script injection,
 * which reduces Radar's cross-page signal collection. Stripe.js loaded on only
 * three routes here, so that delta is small — stated rather than discovered.
 */
let promise: ReturnType<typeof loadStripe> | null = null;

export function getStripe() {
  if (!promise) {
    promise = loadStripe(process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY || 'pk_test_placeholder', {
      // Stripe.js renders a floating "sandbox assistant" widget whenever a pk_test key
      // is in use (Payment Element integrations get it on by default). It overlays
      // the checkout on test.urbanassist.co.uk and in CI and looks like a product
      // bug to testers. Live keys never show it; turning it off is unconditional.
      developerTools: { assistant: { enabled: false } },
    });
  }
  return promise;
}
