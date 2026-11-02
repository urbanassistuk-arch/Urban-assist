// P3b: matching ignores stale GPS pins and skips providers silent too long.
import { describe, expect, it, vi } from 'vitest';

vi.mock('@urban-assist/integrations/redis', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  getCached: vi.fn(async () => null),
  setCached: vi.fn(async () => undefined),
}));

import {
  findCandidates,
  isFreshFix,
  isLive,
  LIVENESS_WINDOW_MS,
  LOCATION_MAX_AGE_MS,
} from './services/matching-engine';

const NOW = Date.parse('2026-11-03T12:00:00Z');
const ago = (ms: number) => new Date(NOW - ms).toISOString();

describe('isFreshFix', () => {
  it('prefers recorded_at (when the phone saw it) over updated_at (when it arrived)', () => {
    expect(isFreshFix({ recorded_at: ago(LOCATION_MAX_AGE_MS + 1), updated_at: ago(0) }, NOW)).toBe(false);
    expect(isFreshFix({ recorded_at: ago(60_000), updated_at: ago(0) }, NOW)).toBe(true);
  });
  it('falls back to updated_at for rows written before recorded_at existed', () => {
    expect(isFreshFix({ recorded_at: null, updated_at: ago(30 * 60_000) }, NOW)).toBe(true);
    expect(isFreshFix({ updated_at: ago(3 * 3600_000) }, NOW)).toBe(false);
  });
  it('a row with no timestamps is not fresh', () => {
    expect(isFreshFix({}, NOW)).toBe(false);
  });
});

describe('isLive', () => {
  it('silent longer than the window = not live', () => {
    expect(isLive(ago(LIVENESS_WINDOW_MS + 1), NOW)).toBe(false);
    expect(isLive(ago(LIVENESS_WINDOW_MS - 1), NOW)).toBe(true);
  });
  it('no last_seen_at at all keeps the legacy behaviour (eligible)', () => {
    expect(isLive(null, NOW)).toBe(true);
  });
});

describe('findCandidates applies both rules', () => {
  function db(tables: Record<string, any[]>) {
    const from = (table: string) => {
      const b: any = {
        select: () => b,
        eq: () => b,
        in: () => b,
        gte: () => b,
        lte: () => b,
        lt: () => b,
        gt: () => b,
        neq: () => b,
        is: () => b,
        not: () => b,
        or: () => b,
        order: () => b,
        limit: () => b,
        single: async () => ({ data: tables[table]?.[0] ?? null, error: null }),
        maybeSingle: async () => ({ data: tables[table]?.[0] ?? null, error: null }),
        then: (resolve: (v: unknown) => void) => resolve({ data: tables[table] ?? [], error: null }),
      };
      return b;
    };
    return { from, rpc: async () => ({ data: [], error: null }) } as any;
  }

  it('drops a provider silent for 3h+, and ranks a stale pin as unknown distance', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    const profile = (id: string, lastSeen: string | null) => ({
      id,
      is_online: true,
      rating_avg: 5,
      acceptance_rate: 1,
      kyc_status: 'approved',
      last_seen_at: lastSeen,
    });
    const result = await findCandidates(
      db({
        bookings: [{ id: 'b1', category_id: 'c1', scheduled_at: ago(-86_400_000), preferred_provider_id: null, addresses: { lat: 51.5, lng: -0.12 } }],
        provider_services: [
          { provider_id: 'fresh', profiles: profile('fresh', ago(60_000)) },
          { provider_id: 'stale-pin', profiles: profile('stale-pin', ago(60_000)) },
          { provider_id: 'silent', profiles: profile('silent', ago(LIVENESS_WINDOW_MS + 60_000)) },
        ],
        profiles: [
          { id: 'fresh', is_online: true },
          { id: 'stale-pin', is_online: true },
          { id: 'silent', is_online: true },
        ],
        provider_location: [
          { provider_id: 'fresh', lat: 51.5, lng: -0.12, recorded_at: ago(60_000), updated_at: ago(60_000) },
          // Right on top of the job, but from yesterday: must not win on distance.
          { provider_id: 'stale-pin', lat: 51.5, lng: -0.12, recorded_at: ago(86_400_000), updated_at: ago(86_400_000) },
        ],
        booking_offers: [],
        training_items: [],
      }),
      'b1',
    ).finally(() => vi.useRealTimers());

    const ids = result.map((c) => c.provider_id);
    expect(ids).not.toContain('silent');
    expect(result.find((c) => c.provider_id === 'fresh')?.distance_km).toBeCloseTo(0);
    expect(result.find((c) => c.provider_id === 'stale-pin')?.distance_km).toBe(10); // neutral default
  });
});
