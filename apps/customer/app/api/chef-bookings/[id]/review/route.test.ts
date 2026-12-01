import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  user: { id: 'cust-1' } as { id: string } | null,
  row: null as Record<string, unknown> | null,
  insertError: null as null | { code: string },
  inserted: null as Record<string, unknown> | null,
  limited: false,
}));

vi.mock('@urban-assist/db/server', () => ({
  getSupabaseServer: async () => ({
    auth: { getUser: async () => ({ data: { user: state.user } }) },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: state.row }) }) }) }),
  }),
  createServiceRole: () => ({
    from: () => ({
      insert: async (payload: Record<string, unknown>) => {
        state.inserted = payload;
        return { error: state.insertError };
      },
    }),
  }),
}));
vi.mock('@urban-assist/integrations/redis', () => ({
  writeRateLimit: () => ({ limit: async () => ({ success: !state.limited }) }),
}));

const { POST } = await import('./route');
const ID = '0b6f3c1e-8f2a-4c5d-9e7b-1a2b3c4d5e6f';

function post(body: unknown, id = ID) {
  return POST(
    new Request(`http://local/api/chef-bookings/${id}/review`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }) as any,
    { params: Promise.resolve({ id }) },
  );
}

beforeEach(() => {
  state.user = { id: 'cust-1' };
  state.row = { id: ID, status: 'completed', customer_id: 'cust-1' };
  state.insertError = null;
  state.inserted = null;
  state.limited = false;
});

describe('POST /api/chef-bookings/[id]/review', () => {
  it('stores the rating against the caller for a completed booking', async () => {
    const res = await post({ rating: 5, comment: '  Lovely evening  ' });
    expect(res.status).toBe(200);
    expect(state.inserted).toEqual({ chef_booking_id: ID, author_id: 'cust-1', rating: 5, comment: 'Lovely evening' });
  });

  it('401s without a session', async () => {
    state.user = null;
    expect((await post({ rating: 4 })).status).toBe(401);
  });

  it('400s on an out-of-range rating', async () => {
    expect((await post({ rating: 6 })).status).toBe(400);
    expect(state.inserted).toBeNull();
  });

  it('400s with invalid_json on malformed JSON', async () => {
    const res = await POST(
      new Request(`http://local/api/chef-bookings/${ID}/review`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{bad',
      }) as any,
      { params: Promise.resolve({ id: ID }) },
    );
    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({ error: 'invalid_json' });
    expect(state.inserted).toBeNull();
  });

  it("404s when RLS hides the booking (someone else's)", async () => {
    state.row = null;
    expect((await post({ rating: 4 })).status).toBe(404);
  });

  it('409s before completion and never inserts', async () => {
    state.row = { id: ID, status: 'confirmed', customer_id: 'cust-1' };
    const res = await post({ rating: 4 });
    expect(res.status).toBe(409);
    await expect(res.json()).resolves.toEqual({ error: 'not_completed' });
    expect(state.inserted).toBeNull();
  });

  it('409s on a duplicate review', async () => {
    state.insertError = { code: '23505' };
    const res = await post({ rating: 3 });
    expect(res.status).toBe(409);
    await expect(res.json()).resolves.toEqual({ error: 'already_reviewed' });
  });

  it('429s when rate limited', async () => {
    state.limited = true;
    expect((await post({ rating: 3 })).status).toBe(429);
  });
});

describe('ownership', () => {
  it("404s when an admin session can read someone else's booking", async () => {
    state.row = { id: ID, status: 'completed', customer_id: 'other-customer' };
    expect((await post({ rating: 5 })).status).toBe(404);
    expect(state.inserted).toBeNull();
  });
});
