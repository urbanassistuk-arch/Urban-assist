import { beforeEach, describe, expect, it, vi } from 'vitest';

const getUser = vi.fn();
const submitReview = vi.fn();

vi.mock('@urban-assist/db/server', () => ({
  getSupabaseServer: vi.fn(async () => ({ auth: { getUser } })),
  createServiceRole: vi.fn(() => ({})),
}));
vi.mock('@urban-assist/domain', () => ({ submitReview }));
vi.mock('@urban-assist/integrations/redis', () => ({
  writeRateLimit: () => ({ limit: async () => ({ success: true }) }),
}));

const { POST } = await import('./route');
const BOOKING_ID = 'd0000000-0000-4000-8000-000000000001';

describe('customer POST /api/reviews safety', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getUser.mockResolvedValue({ data: { user: { id: 'cust-1' } } });
  });

  it('returns 401 without session', async () => {
    getUser.mockResolvedValueOnce({ data: { user: null } });
    const res = await POST(
      new Request('http://local/api/reviews', { method: 'POST', body: '{}' }) as any,
    );
    expect(res.status).toBe(401);
  });

  it('returns 400 invalid_json on malformed JSON', async () => {
    const res = await POST(
      new Request('http://local/api/reviews', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{bad',
      }) as any,
    );
    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({ error: 'invalid_json' });
  });

  it('scrubs raw database errors to review_submission_failed and preserves domain codes', async () => {
    submitReview.mockRejectedValueOnce(new Error('insert into reviews violates foreign key constraint'));
    const dbErr = await POST(
      new Request('http://local/api/reviews', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ booking_id: BOOKING_ID, rating: 5 }),
      }) as any,
    );
    expect(dbErr.status).toBe(400);
    await expect(dbErr.json()).resolves.toEqual({ error: 'review_submission_failed' });

    submitReview.mockRejectedValueOnce(new Error('review_already_submitted'));
    const dup = await POST(
      new Request('http://local/api/reviews', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ booking_id: BOOKING_ID, rating: 5 }),
      }) as any,
    );
    expect(dup.status).toBe(409);
    await expect(dup.json()).resolves.toEqual({ error: 'review_already_submitted' });

    submitReview.mockRejectedValueOnce({ message: 'review_already_submitted' });
    const objDup = await POST(
      new Request('http://local/api/reviews', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ booking_id: BOOKING_ID, rating: 5 }),
      }) as any,
    );
    expect(objDup.status).toBe(409);
    await expect(objDup.json()).resolves.toEqual({ error: 'review_already_submitted' });
  });
});
