import { beforeEach, describe, expect, it, vi } from 'vitest';

const getUser = vi.fn();
const from = vi.fn();

vi.mock('@urban-assist/db/server', () => ({
  getSupabaseServer: vi.fn(async () => ({ auth: { getUser } })),
  createServiceRole: vi.fn(() => ({ from })),
}));
vi.mock('@urban-assist/integrations/firebase', () => ({ appendBookingStatus: vi.fn() }));

const { POST } = await import('./route');

const JOB_ID = 'b0000000-0000-4000-8000-000000000002';

function post(form: FormData) {
  return POST(new Request(`http://local/api/jobs/${JOB_ID}/complete`, { method: 'POST', body: form }), {
    params: Promise.resolve({ id: JOB_ID }),
  });
}

describe('provider completion authorization boundary', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getUser.mockResolvedValue({ data: { user: { id: 'provider-1' } } });
  });

  it('returns 401 without a session and performs no booking read/write', async () => {
    getUser.mockResolvedValueOnce({ data: { user: null } });
    const form = new FormData();
    form.set('notes', 'done');

    const res = await post(form);

    expect(res.status).toBe(401);
    expect(from).not.toHaveBeenCalled();
  });

  it('returns 403 for a booking owned by another provider without updating it', async () => {
    const builder: any = {
      select: () => builder,
      eq: () => builder,
      single: vi.fn().mockResolvedValue({
        data: {
          id: JOB_ID,
          customer_id: 'customer-1',
          provider_id: 'other-provider',
          status: 'in_progress',
        },
        error: null,
      }),
      update: vi.fn(),
    };
    from.mockReturnValue(builder);
    const form = new FormData();
    form.set('notes', 'done');

    const res = await post(form);

    expect(res.status).toBe(403);
    expect(builder.update).not.toHaveBeenCalled();
  });
});
