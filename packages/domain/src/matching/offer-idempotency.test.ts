// P1b: offer accept/decline must be safe to retry over a bad link, and a
// client-triggered expiry must never race an accept.
import { describe, expect, it, vi } from 'vitest';

vi.mock('@urban-assist/integrations/redis', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  acquireLock: vi.fn(async () => true),
  releaseLock: vi.fn(async () => undefined),
}));

import { respondToOffer, expireOfferIfStale, OFFER_EXPIRY_GRACE_MS } from './services/matching-engine';

type Row = Record<string, any>;

/** Minimal PostgREST-shaped fake: enough for the offer paths under test. */
function fakeDb(tables: { booking_offers: Row[]; bookings: Row[] }) {
  const updates: { table: string; patch: Row; filters: Row }[] = [];
  const from = (table: keyof typeof tables) => {
    const filters: Row = {};
    let patch: Row | null = null;
    const matches = () => tables[table].filter((r) => Object.entries(filters).every(([k, v]) => r[k] === v));
    const builder: any = {
      select: () => builder,
      eq: (k: string, v: unknown) => ((filters[k] = v), builder),
      update: (p: Row) => ((patch = p), builder),
      single: async () => ({ data: matches()[0] ?? null, error: matches()[0] ? null : { message: 'none' } }),
      maybeSingle: async () => ({ data: matches()[0] ?? null, error: null }),
      then: (resolve: (v: unknown) => void) => {
        const hit = matches();
        if (patch) {
          updates.push({ table, patch, filters: { ...filters } });
          hit.forEach((r) => Object.assign(r, patch));
        }
        resolve({ data: hit.map((r) => ({ id: r.id })), error: null });
      },
    };
    return builder;
  };
  return { db: { from, rpc: vi.fn() } as any, updates };
}

const PROVIDER = 'prov-1';

describe('respondToOffer retries', () => {
  it('a repeat accept of an already-accepted offer reports accepted, not "no longer pending"', async () => {
    const { db } = fakeDb({
      booking_offers: [{ id: 'o1', provider_id: PROVIDER, booking_id: 'b1', status: 'accepted', responds_by: new Date().toISOString() }],
      bookings: [{ id: 'b1', provider_id: PROVIDER }],
    });
    const result = await respondToOffer(db, { offerId: 'o1', providerId: PROVIDER, accept: true });
    expect(result).toMatchObject({ result: 'accepted', bookingId: 'b1', duplicate: true });
    expect(db.rpc).not.toHaveBeenCalled();
  });

  it('reports accepted when the booking is ours even if the offer row was expired', async () => {
    const { db } = fakeDb({
      booking_offers: [{ id: 'o1', provider_id: PROVIDER, booking_id: 'b1', status: 'expired', responds_by: new Date().toISOString() }],
      bookings: [{ id: 'b1', provider_id: PROVIDER }],
    });
    const result = await respondToOffer(db, { offerId: 'o1', providerId: PROVIDER, accept: true });
    expect(result).toMatchObject({ result: 'accepted', duplicate: true });
  });

  it('still refuses an accept for an offer someone else won', async () => {
    const { db } = fakeDb({
      booking_offers: [{ id: 'o1', provider_id: PROVIDER, booking_id: 'b1', status: 'expired', responds_by: new Date().toISOString() }],
      bookings: [{ id: 'b1', provider_id: 'someone-else' }],
    });
    await expect(respondToOffer(db, { offerId: 'o1', providerId: PROVIDER, accept: true })).rejects.toThrow(
      'offer_no_longer_pending',
    );
  });

  it('a repeat decline reports declined', async () => {
    const { db } = fakeDb({
      booking_offers: [{ id: 'o1', provider_id: PROVIDER, booking_id: 'b1', status: 'declined', responds_by: new Date().toISOString() }],
      bookings: [{ id: 'b1', provider_id: null }],
    });
    const result = await respondToOffer(db, { offerId: 'o1', providerId: PROVIDER, accept: false });
    expect(result).toMatchObject({ result: 'declined', duplicate: true });
  });
});

describe('expireOfferIfStale', () => {
  it('waits out the grace window after responds_by (an accept may be in flight)', async () => {
    const { db, updates } = fakeDb({
      booking_offers: [
        { id: 'o1', provider_id: PROVIDER, booking_id: 'b1', status: 'pending', responds_by: new Date(Date.now() - OFFER_EXPIRY_GRACE_MS / 2).toISOString() },
      ],
      bookings: [],
    });
    expect(await expireOfferIfStale(db, 'o1')).toEqual({ changed: false });
    expect(updates).toHaveLength(0);
  });

  it('expires only with a status=pending guard (compare-and-swap)', async () => {
    const { db, updates } = fakeDb({
      booking_offers: [{ id: 'o1', provider_id: PROVIDER, booking_id: 'b1', status: 'pending', responds_by: '2000-01-01T00:00:00Z' }],
      bookings: [],
    });
    // Race: the offer is accepted between our read and our write.
    const origFrom = db.from;
    let reads = 0;
    db.from = (t: any) => {
      const b = origFrom(t);
      const origSingle = b.single;
      b.single = async () => {
        const r = await origSingle();
        if (t === 'booking_offers' && reads++ === 0 && r.data) {
          const snapshot = { ...r.data };
          r.data.status = 'accepted'; // the live row moves on
          return { data: snapshot, error: null }; // we read the stale snapshot
        }
        return r;
      };
      return b;
    };
    expect(await expireOfferIfStale(db, 'o1')).toEqual({ changed: false });
    expect(updates[0].filters).toMatchObject({ id: 'o1', status: 'pending' });
  });
});
