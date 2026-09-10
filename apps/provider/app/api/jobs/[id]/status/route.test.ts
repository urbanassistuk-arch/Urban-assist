import { beforeEach, describe, expect, it, vi } from 'vitest';

const getUser = vi.fn();
const from = vi.fn();
const updateJobStatus = vi.fn();

vi.mock('@urban-assist/db/server', () => ({
  getSupabaseServer: vi.fn(async () => ({ auth: { getUser } })),
  createServiceRole: vi.fn(() => ({ from })),
}));
vi.mock('@urban-assist/domain', () => ({ updateJobStatus }));
vi.mock('@urban-assist/integrations/redis', () => ({
  otpPhoneRateLimit: vi.fn(() => ({ limit: vi.fn(async () => ({ success: true })) })),
}));

const { PATCH } = await import('./route');

const JOB_ID = 'b0000000-0000-4000-8000-000000000002';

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

describe('provider job status authorization boundary', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getUser.mockResolvedValue({ data: { user: { id: 'provider-1' } } });
  });

  it('returns 401 without a session and performs no status write', async () => {
    getUser.mockResolvedValueOnce({ data: { user: null } });

    const res = await patch({ status: 'arrived' });

    expect(res.status).toBe(401);
    expect(updateJobStatus).not.toHaveBeenCalled();
  });

  it('returns 403 when the booking belongs to another provider', async () => {
    updateJobStatus.mockRejectedValueOnce(new Error('forbidden'));

    const res = await patch({ status: 'arrived' });

    expect(res.status).toBe(403);
    expect(updateJobStatus).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ bookingId: JOB_ID, providerId: 'provider-1', status: 'arrived' }),
    );
  });
});

describe('offline outbox idempotency', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getUser.mockResolvedValue({ data: { user: { id: 'provider-1' } } });
  });

  // Minimal query-builder stub: every chain on a table resolves to `rows[table]`,
  // and inserts are recorded so the claim can be asserted.
  function tables(rows: Record<string, unknown>, inserted: unknown[] = []) {
    return (name: string) => {
      const result = rows[name] ?? null;
      const builder: any = {
        select: () => builder,
        eq: () => builder,
        maybeSingle: () => Promise.resolve({ data: result, error: null }),
        single: () => Promise.resolve({ data: result, error: null }),
        insert: (row: unknown) => {
          inserted.push({ table: name, row });
          return Promise.resolve({ data: null, error: null });
        },
      };
      return builder;
    };
  }

  it('returns the current booking with duplicate: true and writes nothing when the id was claimed', async () => {
    from.mockImplementation(
      tables({
        provider_job_events: { client_event_id: '6f1a2b3c-0000-4000-8000-000000000001' },
        bookings: { id: 'job-1', status: 'on_the_way', provider_id: 'provider-1' },
      }),
    );

    const res = await patch({
      status: 'on_the_way',
      client_event_id: '6f1a2b3c-0000-4000-8000-000000000001',
      occurred_at: new Date().toISOString(),
    });

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ id: 'job-1', status: 'on_the_way', duplicate: true });
    expect(updateJobStatus).not.toHaveBeenCalled();
  });

  it('passes a clamped occurredAt through and claims the id after success', async () => {
    const inserted: unknown[] = [];
    from.mockImplementation(tables({}, inserted));
    updateJobStatus.mockResolvedValueOnce({ id: 'job-1', status: 'arrived', customer_id: 'cust-1' });
    const occurred = new Date(Date.now() - 60_000).toISOString();

    const res = await patch({
      status: 'arrived',
      client_event_id: '6f1a2b3c-0000-4000-8000-000000000002',
      occurred_at: occurred,
    });

    expect(res.status).toBe(200);
    expect(updateJobStatus).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ status: 'arrived', occurredAt: occurred }),
    );
    expect(inserted).toContainEqual({
      table: 'provider_job_events',
      row: expect.objectContaining({
        client_event_id: '6f1a2b3c-0000-4000-8000-000000000002',
        status: 'arrived',
      }),
    });
  });
});
