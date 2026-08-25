import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const aggregateDashboardStats = vi.fn();

vi.mock('@urban-assist/db/server', () => ({
  createServiceRole: vi.fn(() => ({})),
}));
vi.mock('../../../../lib/aggregate-dashboard-stats', () => ({ aggregateDashboardStats }));

const { GET, POST } = await import('./route');

function req(headers: Record<string, string>) {
  return new Request('http://local/api/cron/aggregate', { headers }) as any;
}

describe('/api/cron/aggregate secret gate', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('CRON_SECRET', 's3cret');
    aggregateDashboardStats.mockResolvedValue({ bookings: 1 });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('fails closed with 503 when no CRON_SECRET is configured', async () => {
    vi.stubEnv('CRON_SECRET', '');

    const res = await GET(req({}));

    expect(res.status).toBe(503);
    expect(aggregateDashboardStats).not.toHaveBeenCalled();
  });

  it('rejects a wrong bearer with 401', async () => {
    const res = await POST(req({ authorization: 'Bearer wrong' }));

    expect(res.status).toBe(401);
    expect(aggregateDashboardStats).not.toHaveBeenCalled();
  });

  it('runs the aggregation for the exact bearer on both verbs', async () => {
    for (const verb of [GET, POST]) {
      aggregateDashboardStats.mockClear();
      const res = await verb(req({ authorization: 'Bearer s3cret' }));
      const body = await res.json();

      expect(res.status).toBe(200);
      expect(body).toEqual({ ok: true, stats: { bookings: 1 } });
      expect(aggregateDashboardStats).toHaveBeenCalledWith(expect.anything());
    }
  });
});
