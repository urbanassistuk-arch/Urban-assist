import { beforeEach, describe, expect, it, vi } from 'vitest';

const getUser = vi.fn();
const exportUserData = vi.fn();
const limitExport = vi.fn();

vi.mock('@urban-assist/db/server', () => ({
  getSupabaseServer: vi.fn(async () => ({ auth: { getUser } })),
  createServiceRole: vi.fn(() => ({})),
}));
vi.mock('@urban-assist/domain', () => ({ exportUserData }));
vi.mock('@urban-assist/integrations/redis', () => ({
  accountExportRateLimit: () => ({ limit: limitExport }),
  rateLimited: (res: { reset?: number } | undefined, error = 'too_many_requests', fallback = 60) => {
    const secs = res?.reset ? Math.max(1, Math.ceil((res.reset - Date.now()) / 1000)) : fallback;
    return Response.json({ error }, { status: 429, headers: { 'Retry-After': String(secs) } });
  },
}));

const { POST } = await import('./route');

describe('POST /api/account/export (provider)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getUser.mockResolvedValue({ data: { user: { id: 'provider-1' } } });
    limitExport.mockResolvedValue({ success: true, reset: Date.now() + 3600_000 });
    exportUserData.mockResolvedValue({ profile: {} });
  });

  it('returns 429 with Retry-After when export quota is exhausted', async () => {
    limitExport.mockResolvedValueOnce({ success: false, reset: Date.now() + 1200_000 });

    const res = await POST();

    expect(res.status).toBe(429);
    expect(Number(res.headers.get('Retry-After'))).toBeGreaterThanOrEqual(1);
    expect(exportUserData).not.toHaveBeenCalled();
  });
});
