// The money path: an accept must be one conditional statement. RLS answers a
// lost race with zero rows, not an error, so the route has to treat zero rows
// as a conflict and must pin the price the customer actually saw.
import { beforeEach, describe, expect, it, vi } from 'vitest';

type Filter = [string, string, unknown];

const state = vi.hoisted(() => ({
  role: 'customer' as string | null,
  row: null as Record<string, unknown> | null,
  updated: [] as Array<{ id: string }>,
  lastUpdate: null as null | { payload: Record<string, unknown>; filters: Filter[] },
}));

vi.mock('@urban-assist/db/server', () => ({
  getSupabaseServer: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: 'cust-1' } } }) },
    from: (table: string) =>
      table === 'profiles'
        ? {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: state.role ? { role: state.role } : null,
                  error: null,
                }),
              }),
            }),
          }
        : {
            select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: state.row }) }) }),
            update(payload: Record<string, unknown>) {
              const filters: Filter[] = [];
              state.lastUpdate = { payload, filters };
              const chain = {
                eq: (col: string, v: unknown) => (filters.push(['eq', col, v]), chain),
                in: (col: string, v: unknown) => (filters.push(['in', col, v]), chain),
                select: async () => ({ data: state.updated, error: null }),
              };
              return chain;
            },
          },
  }),
}));
vi.mock('@urban-assist/domain/chef', () => ({ runChefTriage: vi.fn() }));

const { POST } = await import('./route');
const ID = '0b6f3c1e-8f2a-4c5d-9e7b-1a2b3c4d5e6f';

function post(body: unknown) {
  return POST(
    new Request(`http://local/api/chef-bookings/${ID}/respond`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }) as any,
    { params: Promise.resolve({ id: ID }) },
  );
}

beforeEach(() => {
  state.role = 'customer';
  state.row = { id: ID, status: 'quoted', notes: null, quoted_price_pence: 45000 };
  state.updated = [{ id: ID }];
  state.lastUpdate = null;
});

describe('POST /api/chef-bookings/[id]/respond accept', () => {
  it('returns 403 for a provider session', async () => {
    state.role = 'provider';
    const res = await post({ action: 'accept', quoted_price_pence: 45000 });
    expect(res.status).toBe(403);
    expect(state.lastUpdate).toBeNull();
  });

  it('returns 400 on malformed JSON', async () => {
    const res = await POST(
      new Request(`http://local/api/chef-bookings/${ID}/respond`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{bad',
      }) as any,
      { params: Promise.resolve({ id: ID }) },
    );
    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({ error: 'invalid_json' });
  });
  it('confirms with status and the displayed price pinned in the same statement', async () => {
    const res = await post({ action: 'accept', quoted_price_pence: 45000 });

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ ok: true, status: 'confirmed' });
    expect(state.lastUpdate?.payload).toEqual({ status: 'confirmed' });
    expect(state.lastUpdate?.filters).toEqual([
      ['eq', 'id', ID],
      ['eq', 'status', 'quoted'],
      ['eq', 'quoted_price_pence', 45000],
    ]);
  });

  it('returns 409 quote_changed when the conditional update matches nothing', async () => {
    state.updated = []; // admin re-quoted or cancelled between read and write
    const res = await post({ action: 'accept', quoted_price_pence: 45000 });

    expect(res.status).toBe(409);
    await expect(res.json()).resolves.toEqual({ error: 'quote_changed' });
  });

  it('still requires a quoted row before touching the DB', async () => {
    state.row = { id: ID, status: 'requested', notes: null, quoted_price_pence: null };
    const res = await post({ action: 'accept' });

    expect(res.status).toBe(409);
    expect(state.lastUpdate).toBeNull();
  });
});

describe('POST /api/chef-bookings/[id]/respond cancel', () => {
  it('conditions the cancel on a cancellable status and 409s on zero rows', async () => {
    state.updated = [];
    const res = await post({ action: 'cancel' });

    expect(res.status).toBe(409);
    expect(state.lastUpdate?.filters).toEqual([
      ['eq', 'id', ID],
      ['in', 'status', ['requested', 'quoted']],
    ]);
  });
});
