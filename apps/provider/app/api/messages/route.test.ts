import { beforeEach, describe, expect, it, vi } from 'vitest';

const getUser = vi.fn();
const sendBookingMessage = vi.fn();

vi.mock('@urban-assist/db/server', () => ({
  getSupabaseServer: vi.fn(async () => ({ auth: { getUser } })),
  createServiceRole: vi.fn(() => ({ from: () => ({ insert: vi.fn() }) })),
}));
vi.mock('@urban-assist/domain/messages', () => ({ sendBookingMessage }));
vi.mock('@urban-assist/integrations/redis', () => ({
  writeRateLimit: () => ({ limit: async () => ({ success: true }) }),
}));

const { POST } = await import('./route');
const BOOKING_ID = 'd1000000-0000-4000-8000-000000000001';

describe('provider POST /api/messages safety', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getUser.mockResolvedValue({ data: { user: { id: 'prov-1' } } });
  });

  it('returns 400 invalid_json on malformed JSON', async () => {
    const res = await POST(
      new Request('http://local/api/messages', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{bad',
      }) as any,
    );
    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({ error: 'invalid_json' });
  });

  it('scrubs raw database errors to message_send_failed while preserving forbidden', async () => {
    sendBookingMessage.mockRejectedValueOnce(new Error('relation "booking_messages" does not exist'));
    const dbErr = await POST(
      new Request('http://local/api/messages', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ booking_id: BOOKING_ID, content: 'On my way' }),
      }) as any,
    );
    expect(dbErr.status).toBe(400);
    await expect(dbErr.json()).resolves.toEqual({ error: 'message_send_failed' });

    sendBookingMessage.mockRejectedValueOnce(new Error('forbidden'));
    const denied = await POST(
      new Request('http://local/api/messages', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ booking_id: BOOKING_ID, content: 'On my way' }),
      }) as any,
    );
    expect(denied.status).toBe(403);
    await expect(denied.json()).resolves.toEqual({ error: 'forbidden' });

    sendBookingMessage.mockRejectedValueOnce({ message: 'booking_not_found' });
    const missing = await POST(
      new Request('http://local/api/messages', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ booking_id: BOOKING_ID, content: 'On my way' }),
      }) as any,
    );
    expect(missing.status).toBe(404);
    await expect(missing.json()).resolves.toEqual({ error: 'booking_not_found' });
  });
});
