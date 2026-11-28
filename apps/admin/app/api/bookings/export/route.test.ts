import { beforeEach, describe, expect, it, vi } from 'vitest';

const requireAdminRole = vi.fn();
const listAdminBookings = vi.fn();
const rpc = vi.fn().mockResolvedValue({ data: null, error: null });
const limitExport = vi.fn();

vi.mock('../../../../lib/admin-auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../../lib/admin-auth')>();
  return { ...actual, requireAdminRole, requireAdminPermission: vi.fn() };
});
vi.mock('../../../../lib/admin-bookings', () => ({
  listAdminBookings,
  readBookingFilters: (v: Record<string, string>) => v,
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

const get = (qs = '') => GET(new Request(`http://local/api/bookings/export${qs}`));

const allowed = () => {
  requireAdminRole.mockResolvedValueOnce({
    db: { rpc },
    user: { id: 'admin-1' },
    roles: ['analyst'],
  });
};

const booking = (over: Record<string, unknown> = {}) => ({
  id: 'b1',
  short_code: 'ABC123',
  status: 'completed',
  scheduled_at: '2026-08-25T10:00:00Z',
  category_name: 'Cleaning',
  postcode: 'EC1A 1BB',
  customer_name: 'Ada Lovelace',
  customer_email: 'ada@example.com',
  provider_name: 'Grace Hopper',
  total_pence: 3000,
  ...over,
});

describe('GET /api/bookings/export', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    rpc.mockResolvedValue({ data: null, error: null });
    limitExport.mockResolvedValue({ success: true, reset: Date.now() + 60_000 });
  });

  it('returns 429 with Retry-After when adminExportRateLimit triggers', async () => {
    allowed();
    limitExport.mockResolvedValueOnce({ success: false, reset: Date.now() + 120_000 });

    const res = await get();

    expect(res.status).toBe(429);
    expect(Number(res.headers.get('Retry-After'))).toBeGreaterThanOrEqual(1);
    expect(listAdminBookings).not.toHaveBeenCalled();
  });

  // This endpoint ships up to 10,000 rows including customer names and email
  // addresses. The role guard is the only thing between that and the caller —
  // middleware does not cover /api.
  it('returns 401 without a session and reads no bookings', async () => {
    requireAdminRole.mockRejectedValueOnce(new Error('unauthorized'));

    const res = await get();

    expect(res.status).toBe(401);
    expect(listAdminBookings).not.toHaveBeenCalled();
  });

  it('returns 403 for an admin outside the allowed roles and reads no bookings', async () => {
    requireAdminRole.mockRejectedValueOnce(new Error('forbidden'));

    const res = await get();

    expect(res.status).toBe(403);
    expect(listAdminBookings).not.toHaveBeenCalled();
  });

  it('returns 401 for mfa_required and reads no bookings', async () => {
    requireAdminRole.mockRejectedValueOnce(new Error('mfa_required'));

    const res = await get();

    expect(res.status).toBe(401);
    expect(listAdminBookings).not.toHaveBeenCalled();
  });

  it('never emits customer PII in the rejected response body', async () => {
    requireAdminRole.mockRejectedValueOnce(new Error('forbidden'));

    const body = await (await get()).text();

    expect(body).not.toMatch(/@/);
  });

  it('escapes cells that would otherwise execute as spreadsheet formulas', async () => {
    allowed();
    listAdminBookings.mockResolvedValueOnce({
      bookings: [booking({ customer_name: '=cmd|calc!A1', provider_name: '+1', postcode: '-2' })],
    });

    const csv = await (await get()).text();

    // Leading = + @ - are prefixed with an apostrophe; without this the CSV is a
    // payload rather than a report.
    expect(csv).toContain(`"'=cmd|calc!A1"`);
    expect(csv).toContain(`"'+1"`);
    expect(csv).toContain(`"'-2"`);
  });

  it('doubles embedded quotes so a crafted name cannot break out of its cell', async () => {
    allowed();
    listAdminBookings.mockResolvedValueOnce({
      bookings: [booking({ customer_name: 'Ada "Countess" Lovelace' })],
    });

    expect(await (await get()).text()).toContain('"Ada ""Countess"" Lovelace"');
  });

  it('writes an audit row naming the row count, and serves as a no-store attachment', async () => {
    allowed();
    listAdminBookings.mockResolvedValueOnce({ bookings: [booking(), booking({ id: 'b2' })] });

    const res = await get('?status=completed');

    expect(res.headers.get('content-disposition')).toContain('attachment');
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(rpc).toHaveBeenCalledWith(
      'append_admin_action_log',
      expect.objectContaining({
        p_action_type: 'EXPORT_BOOKINGS_CSV',
        p_actor_user_id: 'admin-1',
        p_context: expect.objectContaining({ row_count: 2 }),
      }),
    );
  });

  it('caps the export at 10k rows', async () => {
    allowed();
    listAdminBookings.mockResolvedValueOnce({ bookings: [] });

    await get();

    expect(listAdminBookings).toHaveBeenCalledWith(expect.anything(), expect.anything(), 10_000);
  });
});
