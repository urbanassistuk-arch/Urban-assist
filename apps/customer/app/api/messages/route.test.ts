import { beforeEach, describe, expect, it, vi } from 'vitest';

const getUser = vi.fn();
const sendBookingMessage = vi.fn();
const flagInsert = vi.fn();

vi.mock('@urban-assist/db/server', () => ({
  getSupabaseServer: vi.fn(async () => ({ auth: { getUser } })),
  createServiceRole: vi.fn(() => ({
    from: vi.fn(() => ({ insert: flagInsert })),
  })),
}));
vi.mock('@urban-assist/domain/messages', () => ({ sendBookingMessage }));
vi.mock('@urban-assist/integrations/redis', () => ({
  writeRateLimit: vi.fn(() => ({ limit: vi.fn(async () => ({ success: true })) })),
}));

const { POST } = await import('./route');

const BOOKING_ID = 'd1000000-0000-4000-8000-000000000001';

function post(body: unknown) {
  return POST(
    new Request('http://local/api/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }) as any,
  );
}

describe('customer messages crisis flag', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getUser.mockResolvedValue({ data: { user: { id: 'customer-1' } } });
    sendBookingMessage.mockResolvedValue({ id: 'm1', content: 'x' });
    flagInsert.mockResolvedValue({ error: null });
  });

  it('delivers the message and raises a safeguarding ticket on crisis language', async () => {
    const res = await post({ booking_id: BOOKING_ID, content: 'I want to end my life' });

    expect(res.status).toBe(200);
    const payload = (await res.json()) as { id: string; crisis: boolean };
    // The message is always delivered; detection only adds.
    expect(payload.id).toBe('m1');
    expect(payload.crisis).toBe(true);
    expect(flagInsert).toHaveBeenCalledOnce();
    expect(flagInsert.mock.calls[0][0]).toMatchObject({
      raised_by: 'customer-1',
      booking_id: BOOKING_ID,
      category: 'safeguarding',
    });
  });

  it('delivers an ordinary message with crisis false and no ticket', async () => {
    const res = await post({ booking_id: BOOKING_ID, content: 'What time is my booking tomorrow?' });

    expect(res.status).toBe(200);
    const payload = (await res.json()) as { crisis: boolean };
    expect(payload.crisis).toBe(false);
    expect(flagInsert).not.toHaveBeenCalled();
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
    sendBookingMessage.mockRejectedValueOnce(new Error('relation "booking_messages" violates check constraint'));
    const dbErr = await post({ booking_id: BOOKING_ID, content: 'hello' });
    expect(dbErr.status).toBe(400);
    await expect(dbErr.json()).resolves.toEqual({ error: 'message_send_failed' });

    sendBookingMessage.mockRejectedValueOnce(new Error('forbidden'));
    const forbidden = await post({ booking_id: BOOKING_ID, content: 'hello' });
    expect(forbidden.status).toBe(403);
    await expect(forbidden.json()).resolves.toEqual({ error: 'forbidden' });

    sendBookingMessage.mockRejectedValueOnce({ message: 'forbidden' });
    const objForbidden = await post({ booking_id: BOOKING_ID, content: 'hello' });
    expect(objForbidden.status).toBe(403);
    await expect(objForbidden.json()).resolves.toEqual({ error: 'forbidden' });

    sendBookingMessage.mockRejectedValueOnce({ message: 'booking_not_found' });
    const objNotFound = await post({ booking_id: BOOKING_ID, content: 'hello' });
    expect(objNotFound.status).toBe(404);
    await expect(objNotFound.json()).resolves.toEqual({ error: 'booking_not_found' });
  });
});
