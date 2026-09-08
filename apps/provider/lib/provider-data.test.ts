import { describe, expect, it } from 'vitest';
import {
  splitCommission,
  computePerformance,
  offerEarnings,
  commissionNote,
  commissionResolver,
  offerWindowSeconds,
} from './provider-data';

describe('offerEarnings', () => {
  // The base is price_pence. claim_booking_payout() nets commission off
  // price_pence, so anything computed from total_pence (which carries the
  // customer's VAT) promises a take-home the payout will not send.
  const booking = { price_pence: 10_000, total_pence: 12_000 };

  it('nets commission off price_pence, never total_pence', () => {
    const e = offerEarnings(booking, 1500)!;
    expect(e).toMatchObject({ gross: 10_000, commission: 1_500, net: 8_500 });
    // The bug this replaces: 12_000 − 15% = 10_200, £17 too generous.
    expect(e.net).not.toBe(10_200);
  });

  it('agrees with splitCommission — one rule, one call site', () => {
    const e = offerEarnings(booking, 1500)!;
    expect([e.commission, e.net]).toEqual(
      Object.values(splitCommission(booking.price_pence, 1500)).slice(0, 2),
    );
  });

  it('returns null rather than a zero when the figure is unknown', () => {
    expect(offerEarnings({ total_pence: 12_000 }, 1500)).toBeNull();
    expect(offerEarnings(booking, undefined)).toBeNull();
    expect(offerEarnings(null, 1500)).toBeNull();
  });

  it('handles a zero-commission category', () => {
    expect(offerEarnings(booking, 0)).toMatchObject({ commission: 0, net: 10_000 });
  });
});

describe('commissionNote', () => {
  it('reads as a percentage, dropping a pointless decimal', () => {
    expect(commissionNote(1500)).toBe('after 15% commission');
    expect(commissionNote(1250)).toBe('after 12.5% commission');
    expect(commissionNote(0)).toBe('no commission on this job');
  });
});

describe('commissionResolver', () => {
  it('prefers the category rule, then the default', () => {
    const rate = commissionResolver({ byCategory: { 'cat-1': 2000 }, fallback: 1500 });
    expect(rate('cat-1')).toBe(2000);
    expect(rate('cat-unknown')).toBe(1500);
    expect(rate(null)).toBe(1500);
  });
});

describe('splitCommission', () => {
  // Mirrors claim_booking_payout() in SQL, which pays
  // price_pence - round(price_pence * commission_bps / 10000).
  // If these two ever disagree, the offer screen and the statement promise a provider
  // one number and the payout sends another.

  it('takes nothing at 0 bps, the current default rule', () => {
    expect(splitCommission(10_000, 0)).toEqual({ commission: 0, net: 10_000, bps: 0 });
  });

  it('takes 15% at 1500 bps', () => {
    expect(splitCommission(10_000, 1500)).toEqual({
      commission: 1_500,
      net: 8_500,
      bps: 1500,
    });
  });

  it('rounds to whole pence, matching SQL round()', () => {
    // 3333 * 1250 / 10000 = 416.625 -> 417
    expect(splitCommission(3_333, 1250).commission).toBe(417);
    expect(Number.isInteger(splitCommission(3_333, 1250).net)).toBe(true);
  });

  it('always keeps commission + net === gross', () => {
    for (const gross of [0, 1, 99, 1_234, 9_999, 250_000]) {
      for (const bps of [0, 1, 250, 1500, 3333, 10_000]) {
        const { commission, net } = splitCommission(gross, bps);
        expect(commission + net).toBe(gross);
        expect(net).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it('leaves the provider nothing at 100% rather than going negative', () => {
    expect(splitCommission(5_000, 10_000)).toEqual({
      commission: 5_000,
      net: 0,
      bps: 10_000,
    });
  });
});

describe('computePerformance', () => {
  const profile = { rating_avg: 4.6, rating_count: 12, acceptance_rate: 0.8 };

  it('returns null rates rather than flattering defaults with no history', () => {
    const s = computePerformance(profile, []);
    // A provider with no jobs has no completion rate. 100% would be a claim the
    // data does not support.
    expect(s.completionRate).toBeNull();
    expect(s.cancellationRate).toBeNull();
    expect(s.onTimeRate).toBeNull();
    expect(s.totalCompleted).toBe(0);
    expect(s.repeatCustomers).toBe(0);
  });

  it('computes completion and cancellation from finished jobs only', () => {
    const s = computePerformance(profile, [
      { status: 'completed', customer_id: 'a' },
      { status: 'completed', customer_id: 'b' },
      { status: 'completed', customer_id: 'c' },
      { status: 'cancelled', customer_id: 'd' },
      // In-flight jobs are not yet an outcome and must not count either way.
      { status: 'in_progress', customer_id: 'e' },
      { status: 'assigned', customer_id: 'f' },
    ]);
    expect(s.completionRate).toBeCloseTo(3 / 4);
    expect(s.cancellationRate).toBeCloseTo(1 / 4);
    expect(s.totalCompleted).toBe(3);
  });

  it('ignores completed jobs with no recorded arrival when scoring punctuality', () => {
    const s = computePerformance(profile, [
      // Predates the arrived_at column: unknown, not late.
      { status: 'completed', customer_id: 'a', scheduled_at: '2026-07-01T10:00:00Z' },
      // On time.
      {
        status: 'completed',
        customer_id: 'b',
        scheduled_at: '2026-07-02T10:00:00Z',
        arrived_at: '2026-07-02T09:55:00Z',
      },
      // Late.
      {
        status: 'completed',
        customer_id: 'c',
        scheduled_at: '2026-07-03T10:00:00Z',
        arrived_at: '2026-07-03T10:20:00Z',
      },
    ]);
    expect(s.onTimeSample).toBe(2);
    expect(s.onTimeRate).toBeCloseTo(0.5);
  });

  it('counts arriving exactly on the scheduled minute as on time', () => {
    const s = computePerformance(profile, [
      {
        status: 'completed',
        customer_id: 'a',
        scheduled_at: '2026-07-02T10:00:00Z',
        arrived_at: '2026-07-02T10:00:00Z',
      },
    ]);
    expect(s.onTimeRate).toBe(1);
  });

  it('counts a repeat customer only once, however many times they rebook', () => {
    const s = computePerformance(profile, [
      { status: 'completed', customer_id: 'a' },
      { status: 'completed', customer_id: 'a' },
      { status: 'completed', customer_id: 'a' },
      { status: 'completed', customer_id: 'b' },
    ]);
    expect(s.repeatCustomers).toBe(1);
  });

  it('passes through rating and acceptance from the profile', () => {
    const s = computePerformance(profile, []);
    expect(s.ratingAvg).toBe(4.6);
    expect(s.ratingCount).toBe(12);
    expect(s.acceptanceRate).toBe(0.8);
  });

  it('survives a missing profile without inventing numbers', () => {
    const s = computePerformance(null, []);
    expect(s.ratingAvg).toBe(0);
    expect(s.ratingCount).toBe(0);
    expect(s.acceptanceRate).toBeNull();
  });
});

describe('loadCommissionTable', () => {
  it('throws on a failed query instead of defaulting to 0% commission', async () => {
    const { loadCommissionTable } = await import('./provider-data');
    const admin = {
      from: () => ({ select: async () => ({ data: null, error: new Error('boom') }) }),
    } as never;
    await expect(loadCommissionTable(admin)).rejects.toThrow('boom');
  });
});

describe('offerWindowSeconds', () => {
  it('returns 90 for a 90s cascade row', () => {
    const offer = {
      offered_at: '2026-09-08T12:00:00.000Z',
      responds_by: '2026-09-08T12:01:30.000Z',
    };
    expect(offerWindowSeconds(offer)).toBe(90);
  });

  it('returns 600 for a 10-minute row', () => {
    const offer = {
      offered_at: '2026-09-08T12:00:00.000Z',
      responds_by: '2026-09-08T12:10:00.000Z',
    };
    expect(offerWindowSeconds(offer)).toBe(600);
  });

  it('falls back to OFFER_TTL_SECONDS when offered_at is absent', () => {
    expect(offerWindowSeconds({ responds_by: '2026-09-08T12:10:00.000Z' })).toBe(600);
    expect(offerWindowSeconds(null)).toBe(600);
  });
});
