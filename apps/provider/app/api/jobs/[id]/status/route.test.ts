import { beforeEach, describe, expect, it, vi } from 'vitest';

const getUser = vi.fn();
const insert = vi.fn();
const applyProviderJobEvent = vi.fn();
const appendBookingStatus = vi.fn();
const limit = vi.fn();

vi.mock('@urban-assist/db/server', () => ({
  getSupabaseServer: vi.fn(async () => ({ auth: { getUser } })),
  createServiceRole: vi.fn(() => ({ from: vi.fn(() => ({ insert })) })),
}));
vi.mock('@urban-assist/domain', () => ({ applyProviderJobEvent }));
vi.mock('@urban-assist/integrations/firebase', () => ({ appendBookingStatus }));
vi.mock('@urban-assist/integrations/redis', () => ({
  jobStartCodeRateLimit: vi.fn(() => ({ limit })),
  rateLimited: (res: { reset?: number } | undefined, error = 'too_many_requests', fallback = 60) => {
    const secs = res?.reset ? Math.max(1, Math.ceil((res.reset - Date.now()) / 1000)) : fallback;
    return Response.json({ error }, { status: 429, headers: { 'Retry-After': String(secs) } });
  },
}));

const { PATCH } = await import('./route');

const JOB_ID = 'b0000000-0000-4000-8000-000000000002';
const EVENT_ID = '6f1a2b3c-0000-4000-8000-000000000001';

function patch(body: unknown) {
  return PATCH(
    new Request(`http://local/api/jobs/${JOB_ID}/status`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }) as any,
    { params: Promise.resolve({ id: JOB_ID }) },
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  getUser.mockResolvedValue({ data: { user: { id: 'provider-1' } } });
  limit.mockResolvedValue({ success: true });
  insert.mockResolvedValue({ error: null });
  appendBookingStatus.mockResolvedValue(undefined);
});

describe('provider job status authorization boundary', () => {
  it('returns 401 without a session and performs no status write', async () => {
    getUser.mockResolvedValueOnce({ data: { user: null } });

    const res = await patch({ status: 'arrived' });

    expect(res.status).toBe(401);
    expect(applyProviderJobEvent).not.toHaveBeenCalled();
  });

  it('returns 403 when the booking belongs to another provider', async () => {
    applyProviderJobEvent.mockRejectedValueOnce(new Error('forbidden'));

    const res = await patch({ status: 'arrived' });

    expect(res.status).toBe(403);
    expect(applyProviderJobEvent).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ bookingId: JOB_ID, providerId: 'provider-1', status: 'arrived' }),
    );
  });
});

describe('offline outbox idempotency', () => {
  it('returns the current booking with duplicate: true and fans out nothing', async () => {
    applyProviderJobEvent.mockResolvedValueOnce({
      booking: { id: JOB_ID, status: 'on_the_way', customer_id: 'cust-1' },
      duplicate: true,
    });

    const res = await patch({
      status: 'on_the_way',
      client_event_id: EVENT_ID,
      occurred_at: new Date().toISOString(),
    });

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ id: JOB_ID, status: 'on_the_way', duplicate: true });
    expect(insert).not.toHaveBeenCalled();
    expect(appendBookingStatus).not.toHaveBeenCalled();
  });

  it('returns HTTP 200 with duplicate: true when booking is already past target status', async () => {
    applyProviderJobEvent.mockResolvedValueOnce({
      booking: { id: JOB_ID, status: 'arrived', customer_id: 'cust-1' },
      duplicate: true,
    });

    const res = await patch({
      status: 'on_the_way',
      client_event_id: EVENT_ID,
      occurred_at: new Date().toISOString(),
    });

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ id: JOB_ID, status: 'arrived', duplicate: true });
    expect(insert).not.toHaveBeenCalled();
    expect(appendBookingStatus).not.toHaveBeenCalled();
  });

  it('passes the event id and a clamped occurredAt to the atomic RPC', async () => {
    applyProviderJobEvent.mockResolvedValueOnce({
      booking: { id: JOB_ID, status: 'arrived', customer_id: 'cust-1' },
      duplicate: false,
    });
    const occurred = new Date(Date.now() - 60_000).toISOString();

    const res = await patch({
      status: 'arrived',
      client_event_id: EVENT_ID,
      occurred_at: occurred,
    });

    expect(res.status).toBe(200);
    expect(applyProviderJobEvent).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        status: 'arrived',
        clientEventId: EVENT_ID,
        occurredAt: occurred,
      }),
    );
    expect(appendBookingStatus).toHaveBeenCalledWith(
      expect.objectContaining({ booking_id: JOB_ID, status: 'arrived' }),
    );
    expect(insert).toHaveBeenCalled();
  });

  it('clamps a wildly stale occurred_at to now before writing', async () => {
    applyProviderJobEvent.mockResolvedValueOnce({
      booking: { id: JOB_ID, status: 'arrived', customer_id: 'cust-1' },
      duplicate: false,
    });

    await patch({
      status: 'arrived',
      occurred_at: new Date(Date.now() - 7 * 24 * 60 * 60_000).toISOString(),
    });

    const occurredAt = applyProviderJobEvent.mock.calls[0][1].occurredAt;
    expect(Math.abs(Date.parse(occurredAt) - Date.now())).toBeLessThan(60_000);
  });

  it('verifies the start code inside the RPC and keeps the id on a rejection', async () => {
    applyProviderJobEvent.mockRejectedValueOnce(new Error('invalid_start_code'));

    const res = await patch({
      status: 'in_progress',
      start_code: '0000',
      client_event_id: EVENT_ID,
    });

    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'invalid_start_code' });
    expect(applyProviderJobEvent).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ status: 'in_progress', startCode: '0000', clientEventId: EVENT_ID }),
    );
  });

  it('refuses in_progress without a code and never reaches the RPC', async () => {
    const res = await patch({ status: 'in_progress' });

    expect(res.status).toBe(400);
    expect(applyProviderJobEvent).not.toHaveBeenCalled();
  });

  it('rate limits start-code guesses before the RPC', async () => {
    limit.mockResolvedValueOnce({ success: false, reset: Date.now() + 30_000 });

    const res = await patch({ status: 'in_progress', start_code: '1234' });

    expect(res.status).toBe(429);
    expect(Number(res.headers.get('Retry-After'))).toBeGreaterThanOrEqual(1);
    expect(applyProviderJobEvent).not.toHaveBeenCalled();
  });
});
