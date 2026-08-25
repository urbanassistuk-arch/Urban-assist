import { beforeEach, describe, expect, it, vi } from 'vitest';

const getUser = vi.fn();
const from = vi.fn();
const updateJobStatus = vi.fn();

vi.mock('@urban-assist/db/server', () => ({
  getSupabaseServer: vi.fn(async () => ({ auth: { getUser } })),
  createServiceRole: vi.fn(() => ({ from })),
}));
vi.mock('@urban-assist/domain', () => ({ updateJobStatus }));
vi.mock('@urban-assist/integrations/redis', () => ({ otpRateLimit: vi.fn(() => undefined) }));

const { PATCH } = await import('./route');

function patch(body: unknown) {
  return PATCH(
    new Request('http://local/api/jobs/job-1/status', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }) as any,
    { params: Promise.resolve({ id: 'job-1' }) },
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
      expect.objectContaining({ bookingId: 'job-1', providerId: 'provider-1', status: 'arrived' }),
    );
  });
});
