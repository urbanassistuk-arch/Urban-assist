import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const ORIGINAL_KEY = process.env.STRIPE_SECRET_KEY;

const ctorSpy = vi.fn();
const piCreate = vi.fn();

class StripeMock {
  paymentIntents = { create: piCreate };
  refunds = { create: vi.fn() };
  constructor(apiKey: string, config: Record<string, unknown>) {
    ctorSpy(apiKey, config);
  }
}

vi.mock('stripe', () => ({ default: StripeMock }));

describe('stripe client reliability + idempotency', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    process.env.STRIPE_SECRET_KEY = 'sk_test_mock_key';
    piCreate.mockResolvedValue({ id: 'pi_1', client_secret: 'cs_1' });
  });

  afterEach(() => {
    if (ORIGINAL_KEY === undefined) delete process.env.STRIPE_SECRET_KEY;
    else process.env.STRIPE_SECRET_KEY = ORIGINAL_KEY;
  });

  it('configures Stripe client with explicit timeout, network retries, and Endive API version', async () => {
    const mod = await import('./client');
    mod.stripe();

    expect(ctorSpy).toHaveBeenCalledWith(
      'sk_test_mock_key',
      expect.objectContaining({
        apiVersion: '2026-10-28.endive',
        timeout: mod.STRIPE_TIMEOUT_MS,
        maxNetworkRetries: mod.STRIPE_MAX_NETWORK_RETRIES,
      }),
    );
    expect(mod.STRIPE_TIMEOUT_MS).toBe(20_000);
    expect(mod.STRIPE_MAX_NETWORK_RETRIES).toBe(2);
  });

  it('applies a deterministic idempotencyKey to createTipIntent and honours explicit overrides', async () => {
    const { createTipIntent } = await import('./client');

    await createTipIntent({
      bookingId: 'b-1',
      customerId: 'c-1',
      providerStripeAccountId: 'acct_1',
      amountPence: 500,
    });
    expect(piCreate).toHaveBeenLastCalledWith(
      expect.objectContaining({ amount: 500, metadata: expect.objectContaining({ is_tip: 'true' }) }),
      { idempotencyKey: 'urban-assist:tip:b-1:c-1:500:acct_1' },
    );

    await createTipIntent({
      bookingId: 'b-1',
      customerId: 'c-1',
      providerStripeAccountId: 'acct_1',
      amountPence: 500,
      idempotencyKey: 'client-tip-key-1234',
    });
    expect(piCreate).toHaveBeenLastCalledWith(
      expect.anything(),
      { idempotencyKey: 'client-tip-key-1234' },
    );
  });

  it('forwards idempotencyKey on createBookingIntent', async () => {
    const { createBookingIntent } = await import('./client');
    await createBookingIntent({
      bookingId: 'b-2',
      customerId: 'c-2',
      amountPence: 4500,
      description: 'Test booking',
      idempotencyKey: 'urban-assist:booking:b-2:initial-intent:4500',
    });
    expect(piCreate).toHaveBeenCalledWith(
      expect.objectContaining({ amount: 4500 }),
      { idempotencyKey: 'urban-assist:booking:b-2:initial-intent:4500' },
    );
  });
});
