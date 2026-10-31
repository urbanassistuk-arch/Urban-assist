import type { Stripe, StripeElements } from '@stripe/stripe-js';
import { getStripe } from './stripe-client';
import { stripeElementColors } from './stripe-appearance';
import { isNativePlatform } from '@urban-assist/native';

/**
 * Payment Element options. Native shell (plan §4, option A): card only. Apple
 * Pay is blocked in WKWebView, Google Pay is unverified in Android WebView, and
 * Link is unsupported in in-app WebViews. Web keeps `{ layout: 'tabs' }` exactly.
 */
export function paymentElementOptions(native: boolean): Record<string, unknown> {
  return native
    ? { layout: 'tabs', wallets: { applePay: 'never', googlePay: 'never', link: 'never' } }
    : { layout: 'tabs' };
}

/**
 * Shared Stripe Payment + Express Checkout Element wrapper (vanilla Stripe.js).
 *
 * Replaces the legacy `elements.create('card')` + `confirmCardPayment` pattern in
 * book-flow / booking-detail with the Payment Element (cards +
 * any Dashboard-enabled UK method: Apple Pay redirect, Google Pay, Link, …) plus
 * the Express Checkout Element (one-tap wallets where the device supports them).
 *
 * Vanilla, not @stripe/react-stripe-js: the codebase mounts Elements imperatively
 * and lazy-loads Stripe.js via getStripe() (@stripe/stripe-js/pure) as a deliberate
 * perf decision. No new dependency.
 */

export type PaymentResult =
  | { status: 'succeeded'; paymentIntentId?: string }
  | { status: 'processing'; paymentIntentId?: string }
  | { status: 'requires_action' }
  | { status: 'failed'; message: string };

export interface StripePaymentUIOptions {
  /** PaymentIntent client secret from POST /api/bookings or /api/bookings/[id]/pay. */
  clientSecret: string;
  /** DOM id (without #) hosting the Payment Element, e.g. 'payment-element'. */
  paymentElementId: string;
  /** DOM id (without #) hosting the Express Checkout Element. Omit to skip wallets. */
  expressElementId?: string;
  /** Where redirect-based methods return, e.g. the booking tracking page. */
  returnUrl: string;
  /** Fired when the express element reports wallet availability. */
  onExpressAvailable?: (available: boolean, methods?: string[]) => void;
  /** Fired when the express confirm event settles (wallet tap → confirmPayment). */
  onExpressResult?: (result: PaymentResult) => void;
  /** Fired on Payment Element change (completeness for the Pay button). */
  onPaymentChange?: (state: { complete: boolean; empty: boolean }) => void;
  /** Fired when the Payment Element signals ready (skeleton → real form). */
  onPaymentReady?: () => void;
}

export interface StripePaymentHandle {
  stripe: Stripe;
  elements: StripeElements;
  confirm: () => Promise<PaymentResult>;
  destroy: () => void;
  isExpressAvailable: () => boolean;
  isPaymentComplete: () => boolean;
}

/** Booking tracking page — the return target for redirect-based methods. */
export function buildBookingReturnUrl(bookingId: string): string {
  const base =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : (process.env.NEXT_PUBLIC_SITE_URL ?? '');
  return `${base}/bookings/${bookingId}`;
}

/** Port --ink/--muted into Stripe's appearance API (theme stripe, brand text). */
export function stripePaymentAppearance(): { theme: 'stripe'; variables: Record<string, string> } {
  const { ink, muted } = stripeElementColors();
  return {
    theme: 'stripe',
    variables: {
      colorText: ink,
      colorTextSecondary: muted,
      colorPrimary: ink,
      fontFamily: 'Inter, system-ui, sans-serif',
      fontSizeBase: '15px',
      borderRadius: '12px',
    },
  };
}

/**
 * Normalise stripe.confirmPayment's { paymentIntent, error } into the shared
 * result. Pure — unit-tested without Stripe.js.
 */
export function normaliseConfirmResult(args: {
  status?: string;
  paymentIntentId?: string;
  errorMessage?: string | null;
}): PaymentResult {
  const { status, paymentIntentId, errorMessage } = args;
  if (errorMessage) return { status: 'failed', message: errorMessage };
  switch (status) {
    case 'succeeded':
      return { status: 'succeeded', paymentIntentId };
    case 'processing':
      return { status: 'processing', paymentIntentId };
    case 'requires_action':
    case 'requires_confirmation':
    case 'requires_capture':
      return { status: 'requires_action' };
    case 'requires_payment_method':
      return { status: 'failed', message: 'Payment was not completed. Try another method.' };
    case 'canceled':
      return { status: 'failed', message: 'Payment was cancelled.' };
    case undefined:
      // Redirect-based method left the page (redirect happened): the webhook +
      // return-page reconciliation own the outcome from here.
      return { status: 'processing', paymentIntentId };
    default:
      return { status: 'failed', message: 'Payment was not completed successfully.' };
  }
}

/**
 * Stripe reports Express Checkout availability as an object keyed by method
 * (`{ applePay: true, googlePay: false, link: true, … }` on the deprecated
 * `ready.availablePaymentMethods`, or `{ applePay: { available: true } }` on
 * `availablepaymentmethodschange.paymentMethods`). Never an array. Pure —
 * unit-tested without Stripe.js.
 */
export function availableExpressMethods(paymentMethods: unknown): string[] {
  if (!paymentMethods || typeof paymentMethods !== 'object') return [];
  return Object.entries(paymentMethods as Record<string, unknown>)
    .filter(
      ([, v]) =>
        v === true ||
        (typeof v === 'object' && v !== null && (v as { available?: boolean }).available === true),
    )
    .map(([k]) => k);
}

function clearContainer(id: string): void {
  try {
    const el = document.getElementById(id);
    if (el) el.innerHTML = '';
  } catch {
    /* SSR / already gone */
  }
}

/**
 * Mount Payment + (optional) Express Checkout Elements for a clientSecret.
 * Returns null when Stripe.js fails to load. Caller must call destroy() on
 * unmount / secret rotation — each mount owns its Elements instance.
 */
export async function mountStripePaymentUI(
  options: StripePaymentUIOptions,
): Promise<StripePaymentHandle | null> {
  const { clientSecret, paymentElementId, expressElementId, returnUrl } = options;
  const stripe = await getStripe();
  if (!stripe) return null;

  const elements = stripe.elements({ clientSecret, appearance: stripePaymentAppearance() as never });

  let paymentComplete = false;
  let expressAvailable = false;
  let destroyed = false;

  const native = isNativePlatform();
  const paymentElement = elements.create('payment', paymentElementOptions(native) as never);
  paymentElement.mount(`#${paymentElementId}`);
  const onReady = () => {
    if (!destroyed) options.onPaymentReady?.();
  };
  const onChange = (event: { complete?: boolean; empty?: boolean }) => {
    if (destroyed) return;
    paymentComplete = Boolean(event.complete);
    options.onPaymentChange?.({ complete: paymentComplete, empty: Boolean(event.empty) });
  };
  try {
    (paymentElement as unknown as { on: (e: string, h: (...a: never[]) => void) => void }).on(
      'ready' as never,
      onReady as never,
    );
    (paymentElement as unknown as { on: (e: string, h: (...a: never[]) => void) => void }).on(
      'change' as never,
      onChange as never,
    );
  } catch {
    /* older Stripe.js without .on — completeness stays false, Pay stays gated */
  }

  let expressElement: { mount: (sel: string) => void } | null = null;
  if (native && expressElementId) {
    // No Express Checkout in the native shell; the container stays hidden.
    options.onExpressAvailable?.(false);
  } else if (expressElementId && typeof document !== 'undefined' && document.getElementById(expressElementId)) {
    try {
      expressElement = elements.create('expressCheckout') as unknown as {
        mount: (sel: string) => void;
      };
      expressElement.mount(`#${expressElementId}`);
      const el = expressElement as unknown as {
        on: (event: string, handler: (e: never) => void) => void;
      };
      // Fires on initial render and whenever the button set changes. The caller
      // hides the section via CSS when nothing is available; the mounted element
      // is NOT torn down, because availability can flip back (e.g. Link login).
      const onAvailability = (paymentMethods: unknown) => {
        if (destroyed) return;
        const methods = availableExpressMethods(paymentMethods);
        expressAvailable = methods.length > 0;
        options.onExpressAvailable?.(expressAvailable, methods);
      };
      el.on('availablepaymentmethodschange', ((event: { paymentMethods?: unknown }) =>
        onAvailability(event?.paymentMethods)) as (e: never) => void);
      el.on('ready', ((event: { availablePaymentMethods?: unknown }) => {
        // Deprecated field, kept as a fallback for older Stripe.js builds.
        if (event?.availablePaymentMethods) onAvailability(event.availablePaymentMethods);
      }) as (e: never) => void);
      el.on('cancel', (() => {
        if (!destroyed) options.onExpressAvailable?.(expressAvailable);
      }) as (e: never) => void);
      el.on('confirm', (() => {
        // Wallet tap: confirm with the same intent + return_url. Redirect-based
        // wallets leave the page; card/wallet success resolves here.
        void (async () => {
          if (destroyed) return;
          const result = await doConfirm();
          if (!destroyed) options.onExpressResult?.(result);
        })();
      }) as (e: never) => void);
    } catch {
      // Express Checkout unsupported here — Payment Element alone still works.
      expressElement = null;
      clearContainer(expressElementId);
      options.onExpressAvailable?.(false);
    }
  }

  const stripeClient: Stripe = stripe;

  async function doConfirm(): Promise<PaymentResult> {
    try {
      const { paymentIntent, error } = await stripeClient.confirmPayment({
        elements,
        confirmParams: { return_url: returnUrl },
        redirect: 'if_required',
      });
      return normaliseConfirmResult({
        status: paymentIntent?.status,
        paymentIntentId: (paymentIntent as { id?: string } | undefined)?.id,
        errorMessage: (error as { message?: string } | undefined)?.message ?? null,
      });
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : 'Payment did not go through. Try again.';
      return { status: 'failed', message };
    }
  }

  function destroy(): void {
    destroyed = true;
    try {
      (paymentElement as unknown as { unmount?: () => void }).unmount?.();
    } catch {
      /* already gone */
    }
    try {
      (paymentElement as unknown as { destroy?: () => void }).destroy?.();
    } catch {
      /* older Stripe.js */
    }
    if (expressElement) {
      try {
        (expressElement as unknown as { unmount?: () => void }).unmount?.();
      } catch {
        /* already gone */
      }
      try {
        (expressElement as unknown as { destroy?: () => void }).destroy?.();
      } catch {
        /* older Stripe.js */
      }
    }
    clearContainer(paymentElementId);
    if (expressElementId) clearContainer(expressElementId);
  }

  return {
    stripe,
    elements,
    confirm: doConfirm,
    destroy,
    isExpressAvailable: () => expressAvailable,
    isPaymentComplete: () => paymentComplete,
  };
}
