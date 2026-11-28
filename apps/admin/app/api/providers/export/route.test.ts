import { beforeEach, describe, expect, it, vi } from 'vitest';

const requireAdminRole = vi.fn();
const listAdminProviders = vi.fn();
const limitExport = vi.fn();

vi.mock('../../../../lib/admin-auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../../lib/admin-auth')>();
  return { ...actual, requireAdminRole, requireAdminPermission: vi.fn() };
});
vi.mock('../../../../lib/admin-providers', () => ({
  listAdminProviders,
  readProviderFilters: () => ({}),
}));
vi.mock('../../../../lib/request-context', () => ({
  getRequestContext: () => ({ ipAddress: '203.0.113.1', userAgent: 'vitest' }),
}));
vi.mock('@urban-assist/integrations/redis', () => ({
  adminExportRateLimit: () => ({ limit: limitExport }),
  rateLimited: (res: { reset?: number } | undefined, error = 'too_many_requests', fallback = 60) => {
    const secs = res?.reset ? Math.max(1, Math.ceil((res.reset - Date.now()) / 1000)) : fallback;
    return Response.json({ error }, { status: 429, headers: { 'Retry-After': String(secs) } });
  },
}));

const { GET } = await import('./route');

describe('GET /api/providers/export rate limit', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireAdminRole.mockResolvedValue({ db: {}, user: { id: 'admin-1' }, roles: ['analyst'] });
  });

  it('returns 429 with Retry-After before querying providers', async () => {
    limitExport.mockResolvedValueOnce({ success: false, reset: Date.now() + 90_000 });

    const res = await GET(new Request('http://local/api/providers/export'));

    expect(res.status).toBe(429);
    expect(Number(res.headers.get('Retry-After'))).toBeGreaterThanOrEqual(1);
    expect(listAdminProviders).not.toHaveBeenCalled();
  });
});
