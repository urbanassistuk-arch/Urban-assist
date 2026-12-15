import { describe, expect, it, vi } from 'vitest';

vi.mock('@urban-assist/integrations/firebase', () => ({ appendBookingStatus: vi.fn() }));
vi.mock('@urban-assist/integrations/redis', () => ({ acquireLock: vi.fn(async () => true), releaseLock: vi.fn() }));

const { isBookingDispatchable } = await import('./services/matching-engine');

// Minimal PostgREST stand-in: bookings → payment_method, payments → succeeded count.
function db(paymentMethod: string | null, succeeded: number) {
  return {
    from: (table: string) => {
      const chain: any = {
        select: () => chain,
        eq: () => chain,
        maybeSingle: async () => ({ data: paymentMethod ? { payment_method: paymentMethod } : null, error: null }),
        then: (resolve: (v: unknown) => void) => resolve({ count: succeeded, error: null }),
      };
      if (table !== 'bookings' && table !== 'payments') throw new Error(`unexpected ${table}`);
      return chain;
    },
  } as any;
}

describe('isBookingDispatchable (Aikido 9.7)', () => {
  it('holds an unpaid card booking back from providers', async () => {
    expect(await isBookingDispatchable(db('card', 0), 'b1')).toBe(false);
  });

  it('releases a card booking once a payment has succeeded', async () => {
    expect(await isBookingDispatchable(db('card', 1), 'b1')).toBe(true);
  });

  it('never gates cash bookings', async () => {
    expect(await isBookingDispatchable(db('cash', 0), 'b1')).toBe(true);
  });
});
