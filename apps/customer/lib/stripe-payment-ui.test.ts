// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('./stripe-client', () => ({ getStripe: vi.fn() }));
vi.mock('@urban-assist/native', () => ({ isNativePlatform: vi.fn(() => false) }));

import { getStripe } from './stripe-client';
import { isNativePlatform } from '@urban-assist/native';
import {
  availableExpressMethods,
  buildBookingReturnUrl,
  mountStripePaymentUI,
  normaliseConfirmResult,
  stripePaymentAppearance,
} from './stripe-payment-ui';

const mockedGetStripe = getStripe as unknown as ReturnType<typeof vi.fn>;

function fakeStripe(confirmResult: unknown = { paymentIntent: { status: 'succeeded', id: 'pi_1' } }) {
  const handlers: Record<string, (e: never) => void> = {};
  const paymentEl = {
    mount: vi.fn(),
    unmount: vi.fn(),
    destroy: vi.fn(),
    on: vi.fn((event: string, handler: (e: never) => void) => {
      handlers[event] = handler;
    }),
  };
  const expressEl = {
    mount: vi.fn(),
    unmount: vi.fn(),
    destroy: vi.fn(),
    on: vi.fn((event: string, handler: (e: never) => void) => {
      handlers[`express:${event}`] = handler;
    }),
  };
  const elements = {
    create: vi.fn((type: string) => (type === 'payment' ? paymentEl : expressEl)),
  };
  const stripe = {
    elements: vi.fn(() => elements),
    confirmPayment: vi.fn(async () => confirmResult),
  };
  return { stripe, elements, paymentEl, expressEl, handlers };
}

beforeEach(() => {
  vi.resetAllMocks();
  document.body.innerHTML = '';
});

describe('normaliseConfirmResult', () => {
  it('maps succeeded / processing through with the intent id', () => {
    expect(normaliseConfirmResult({ status: 'succeeded', paymentIntentId: 'pi_1' })).toEqual({
      status: 'succeeded',
      paymentIntentId: 'pi_1',
    });
    expect(normaliseConfirmResult({ status: 'processing', paymentIntentId: 'pi_2' })).toEqual({
      status: 'processing',
      paymentIntentId: 'pi_2',
    });
  });

  it('maps 3DS-style pending states to requires_action', () => {
    for (const status of ['requires_action', 'requires_confirmation', 'requires_capture']) {
      expect(normaliseConfirmResult({ status })).toEqual({ status: 'requires_action' });
    }
  });

  it('maps card errors and cancellations to failed with a message', () => {
    expect(normaliseConfirmResult({ status: 'succeeded', errorMessage: 'Your card was declined.' })).toEqual({
      status: 'failed',
      message: 'Your card was declined.',
    });
    expect(normaliseConfirmResult({ status: 'requires_payment_method' }).status).toBe('failed');
    expect(normaliseConfirmResult({ status: 'canceled' }).status).toBe('failed');
    expect(normaliseConfirmResult({ status: 'weird_future_status' }).status).toBe('failed');
  });

  it('treats a missing status (redirect left the page) as processing', () => {
    expect(normaliseConfirmResult({})).toEqual({ status: 'processing', paymentIntentId: undefined });
  });
});

describe('buildBookingReturnUrl', () => {
  it('targets the booking tracking page on the current origin', () => {
    expect(buildBookingReturnUrl('booking-123')).toBe(
      `${window.location.origin}/bookings/booking-123`,
    );
  });
});

describe('stripePaymentAppearance', () => {
  it('ports the brand ink/muted into the Stripe appearance API', () => {
    const appearance = stripePaymentAppearance();
    expect(appearance.theme).toBe('stripe');
    expect(appearance.variables.colorText).toBeTruthy();
    expect(appearance.variables.colorTextSecondary).toBeTruthy();
  });
});

describe('mountStripePaymentUI', () => {
  function containers() {
    document.body.innerHTML =
      '<div id="pay-el"></div><div id="express-el">wallet</div>';
  }

  it('mounts Payment + Express elements and confirms as succeeded', async () => {
    containers();
    const { stripe, paymentEl, expressEl } = fakeStripe();
    mockedGetStripe.mockResolvedValue(stripe as never);

    const handle = await mountStripePaymentUI({
      clientSecret: 'cs_test_123',
      paymentElementId: 'pay-el',
      expressElementId: 'express-el',
      returnUrl: 'https://example.test/bookings/b1',
    });
    expect(handle).not.toBeNull();
    expect(paymentEl.mount).toHaveBeenCalledWith('#pay-el');
    expect(expressEl.mount).toHaveBeenCalledWith('#express-el');

    const result = await handle!.confirm();
    expect(result).toEqual({ status: 'succeeded', paymentIntentId: 'pi_1' });
    expect(stripe.confirmPayment).toHaveBeenCalledWith({
      elements: expect.anything(),
      confirmParams: { return_url: 'https://example.test/bookings/b1' },
      redirect: 'if_required',
    });
    handle!.destroy();
  });

  it('web passes exactly { layout: tabs } to the Payment Element', async () => {
    containers();
    const { stripe, elements } = fakeStripe();
    mockedGetStripe.mockResolvedValue(stripe as never);
    await mountStripePaymentUI({ clientSecret: 'cs', paymentElementId: 'pay-el', returnUrl: 'https://x.test' });
    expect(elements.create).toHaveBeenCalledWith('payment', { layout: 'tabs' });
  });

  it('native shell: card only, wallets + Link off, no Express Checkout mount', async () => {
    containers();
    (isNativePlatform as unknown as ReturnType<typeof vi.fn>).mockReturnValue(true);
    const { stripe, elements, expressEl } = fakeStripe();
    mockedGetStripe.mockResolvedValue(stripe as never);
    const onExpressAvailable = vi.fn();
    await mountStripePaymentUI({
      clientSecret: 'cs',
      paymentElementId: 'pay-el',
      expressElementId: 'express-el',
      returnUrl: 'https://x.test',
      onExpressAvailable,
    });
    expect(elements.create).toHaveBeenCalledWith('payment', {
      layout: 'tabs',
      wallets: { applePay: 'never', googlePay: 'never', link: 'never' },
    });
    expect(elements.create).not.toHaveBeenCalledWith('expressCheckout');
    expect(expressEl.mount).not.toHaveBeenCalled();
    expect(onExpressAvailable).toHaveBeenCalledWith(false);
  });

  it('hides the express section when no wallet is available', async () => {
    containers();
    const { stripe, handlers } = fakeStripe();
    mockedGetStripe.mockResolvedValue(stripe as never);
    const onExpressAvailable = vi.fn();

    await mountStripePaymentUI({
      clientSecret: 'cs_test_123',
      paymentElementId: 'pay-el',
      expressElementId: 'express-el',
      returnUrl: 'https://example.test/bookings/b1',
      onExpressAvailable,
    });

    handlers['express:availablepaymentmethodschange']({
      paymentMethods: { applePay: false, googlePay: false, link: false },
    } as never);
    expect(onExpressAvailable).toHaveBeenCalledWith(false, []);
    // The element stays mounted: availability can flip back (e.g. Link login),
    // and the caller hides the section via CSS.
    expect(document.getElementById('express-el')!.innerHTML).toBe('wallet');
  });

  it('parses Stripe availability objects (never arrays) in both shapes', () => {
    expect(availableExpressMethods({ applePay: true, googlePay: false, link: true })).toEqual([
      'applePay',
      'link',
    ]);
    expect(availableExpressMethods({ applePay: { available: true }, link: { available: false } })).toEqual([
      'applePay',
    ]);
    expect(availableExpressMethods(undefined)).toEqual([]);
    expect(availableExpressMethods(['applePay'])).toEqual([]);
  });

  it('reports wallet availability and forwards express confirm results', async () => {
    containers();
    const { stripe, handlers } = fakeStripe({
      paymentIntent: { status: 'processing', id: 'pi_proc' },
    });
    mockedGetStripe.mockResolvedValue(stripe as never);
    const onExpressAvailable = vi.fn();
    const onExpressResult = vi.fn();

    await mountStripePaymentUI({
      clientSecret: 'cs_test_123',
      paymentElementId: 'pay-el',
      expressElementId: 'express-el',
      returnUrl: 'https://example.test/bookings/b1',
      onExpressAvailable,
      onExpressResult,
    });

    // Deprecated `ready.availablePaymentMethods` fallback, object-shaped.
    handlers['express:ready']({ availablePaymentMethods: { applePay: true, link: false } } as never);
    expect(onExpressAvailable).toHaveBeenCalledWith(true, ['applePay']);

    handlers['express:confirm']({} as never);
    await vi.waitFor(() => expect(onExpressResult).toHaveBeenCalled());
    expect(onExpressResult).toHaveBeenCalledWith({ status: 'processing', paymentIntentId: 'pi_proc' });
  });

  it('tracks payment completeness and cleans up without leaking listeners', async () => {
    containers();
    const { stripe, handlers, paymentEl, expressEl } = fakeStripe();
    mockedGetStripe.mockResolvedValue(stripe as never);
    const onPaymentChange = vi.fn();
    const onPaymentReady = vi.fn();

    const handle = await mountStripePaymentUI({
      clientSecret: 'cs_test_123',
      paymentElementId: 'pay-el',
      expressElementId: 'express-el',
      returnUrl: 'https://example.test/bookings/b1',
      onPaymentChange,
      onPaymentReady,
    });

    handlers['ready']({} as never);
    handlers['change']({ complete: true, empty: false } as never);
    expect(onPaymentReady).toHaveBeenCalledTimes(1);
    expect(onPaymentChange).toHaveBeenCalledWith({ complete: true, empty: false });
    expect(handle!.isPaymentComplete()).toBe(true);

    handle!.destroy();
    expect(paymentEl.unmount).toHaveBeenCalled();
    expect(expressEl.unmount).toHaveBeenCalled();
    expect(document.getElementById('pay-el')!.innerHTML).toBe('');
    // Double-destroy (secret rotation racing unmount) must not throw.
    expect(() => handle!.destroy()).not.toThrow();
    // Late element callbacks after destroy are dropped.
    handlers['change']({ complete: false, empty: true } as never);
    expect(onPaymentChange).toHaveBeenCalledTimes(1);
  });

  it('surfaces confirm errors as failed instead of throwing', async () => {
    containers();
    const { stripe } = fakeStripe({ error: { message: 'Your card was declined.' } });
    mockedGetStripe.mockResolvedValue(stripe as never);

    const handle = await mountStripePaymentUI({
      clientSecret: 'cs_test_123',
      paymentElementId: 'pay-el',
      returnUrl: 'https://example.test/bookings/b1',
    });
    await expect(handle!.confirm()).resolves.toEqual({
      status: 'failed',
      message: 'Your card was declined.',
    });
    handle!.destroy();
  });

  it('returns null when Stripe.js fails to load', async () => {
    containers();
    mockedGetStripe.mockResolvedValue(null as never);
    await expect(
      mountStripePaymentUI({
        clientSecret: 'cs_test_123',
        paymentElementId: 'pay-el',
        returnUrl: 'https://example.test/bookings/b1',
      }),
    ).resolves.toBeNull();
  });
});
