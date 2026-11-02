import { beforeEach, describe, expect, it, vi } from 'vitest';

const getUser = vi.fn();
const from = vi.fn();
const upload = vi.fn();
const remove = vi.fn();
const insert = vi.fn();
const applyProviderJobEvent = vi.fn();
const appendBookingStatus = vi.fn();

vi.mock('@urban-assist/db/server', () => ({
  getSupabaseServer: vi.fn(async () => ({ auth: { getUser } })),
  createServiceRole: vi.fn(() => ({
    from,
    storage: { from: vi.fn(() => ({ upload, remove })) },
  })),
}));
vi.mock('@urban-assist/domain', () => ({ applyProviderJobEvent }));
vi.mock('@urban-assist/integrations/firebase', () => ({ appendBookingStatus }));

const { POST } = await import('./route');

const JOB_ID = 'b0000000-0000-4000-8000-000000000002';
const EVENT_ID = '6f1a2b3c-0000-4000-8000-000000000001';

function bookingRow(overrides: Record<string, unknown> = {}) {
  return {
    id: JOB_ID,
    customer_id: 'customer-1',
    provider_id: 'provider-1',
    status: 'in_progress',
    ...overrides,
  };
}

function post(form: FormData) {
  return POST(new Request(`http://local/api/jobs/${JOB_ID}/complete`, { method: 'POST', body: form }), {
    params: Promise.resolve({ id: JOB_ID }),
  });
}

function formWith(photo?: File) {
  const form = new FormData();
  form.set('notes', 'done');
  form.set('client_event_id', EVENT_ID);
  if (photo) form.set('photo', photo, 'job.jpg');
  return form;
}

beforeEach(() => {
  vi.clearAllMocks();
  getUser.mockResolvedValue({ data: { user: { id: 'provider-1' } } });
  // One builder for both tables the route touches: the bookings pre-flight
  // (select/eq/single) and the notifications fan-out (insert).
  const builder: any = {
    select: () => builder,
    eq: () => builder,
    single: vi.fn().mockResolvedValue({ data: bookingRow(), error: null }),
    insert,
  };
  from.mockReturnValue(builder);
  insert.mockResolvedValue({ error: null });
  upload.mockResolvedValue({ error: null });
  remove.mockResolvedValue({ error: null });
  applyProviderJobEvent.mockResolvedValue({ booking: bookingRow({ status: 'completed' }), duplicate: false });
  appendBookingStatus.mockResolvedValue(undefined);
});

describe('provider completion authorization boundary', () => {
  it('returns 401 without a session and performs no booking read/write', async () => {
    getUser.mockResolvedValueOnce({ data: { user: null } });

    const res = await post(formWith());

    expect(res.status).toBe(401);
    expect(from).not.toHaveBeenCalled();
  });

  it('returns 403 for a booking owned by another provider without uploading', async () => {
    const builder: any = {
      select: () => builder,
      eq: () => builder,
      single: vi.fn().mockResolvedValue({
        data: bookingRow({ provider_id: 'other-provider' }),
        error: null,
      }),
    };
    from.mockReturnValue(builder);

    const res = await post(formWith());

    expect(res.status).toBe(403);
    expect(upload).not.toHaveBeenCalled();
    expect(applyProviderJobEvent).not.toHaveBeenCalled();
  });

  it('rejects a booking that is not in_progress before touching storage', async () => {
    const builder: any = {
      select: () => builder,
      eq: () => builder,
      single: vi.fn().mockResolvedValue({ data: bookingRow({ status: 'assigned' }), error: null }),
    };
    from.mockReturnValue(builder);

    const res = await post(formWith());

    expect(res.status).toBe(400);
    expect(upload).not.toHaveBeenCalled();
    expect(applyProviderJobEvent).not.toHaveBeenCalled();
  });
});

describe('offline outbox completion', () => {
  it('uploads to a deterministic event path and applies completion through the RPC', async () => {
    const photo = new File(['jpeg-bytes'], 'job.jpg', { type: 'image/jpeg' });

    const res = await post(formWith(photo));

    expect(res.status).toBe(200);
    expect(upload).toHaveBeenCalledWith(
      `${JOB_ID}/${EVENT_ID}.jpg`,
      expect.anything(),
      expect.objectContaining({ contentType: 'image/jpeg', upsert: false }),
    );
    expect(applyProviderJobEvent).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        status: 'completed',
        clientEventId: EVENT_ID,
        completionReport: expect.stringContaining(`${JOB_ID}/${EVENT_ID}.jpg`),
      }),
    );
    expect(appendBookingStatus).toHaveBeenCalled();
    expect(insert).toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
  });

  it('returns duplicate: true without fan-out and drops the fresh upload', async () => {
    const photo = new File(['jpeg-bytes'], 'job.jpg', { type: 'image/jpeg' });
    applyProviderJobEvent.mockResolvedValueOnce({
      booking: bookingRow({ status: 'completed' }),
      duplicate: true,
    });

    const res = await post(formWith(photo));

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ id: JOB_ID, status: 'completed', duplicate: true });
    expect(appendBookingStatus).not.toHaveBeenCalled();
    expect(insert).not.toHaveBeenCalled();
    expect(remove).toHaveBeenCalledWith([`${JOB_ID}/${EVENT_ID}.jpg`]);
  });

  it('treats a duplicate storage object as the already-applied upload', async () => {
    const photo = new File(['jpeg-bytes'], 'job.jpg', { type: 'image/jpeg' });
    upload.mockResolvedValueOnce({
      error: { statusCode: '409', message: 'The resource already exists' },
    });

    const res = await post(formWith(photo));

    expect(res.status).toBe(200);
    expect(applyProviderJobEvent).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ completionReport: expect.stringContaining(EVENT_ID) }),
    );
    expect(remove).not.toHaveBeenCalled();
  });

  it('leaves the booking untouched when the RPC rejects the transition', async () => {
    applyProviderJobEvent.mockRejectedValueOnce(new Error('invalid_status_transition'));

    const res = await post(formWith());

    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'invalid_status_transition' });
    expect(insert).not.toHaveBeenCalled();
  });
});
