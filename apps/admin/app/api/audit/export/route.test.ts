import { beforeEach, describe, expect, it, vi } from 'vitest';

const requireAdminRole = vi.fn();
const rpc = vi.fn();
const limitExport = vi.fn();

vi.mock('../../../../lib/admin-auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../../lib/admin-auth')>();
  return { ...actual, requireAdminRole, requireAdminPermission: vi.fn() };
});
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

const get = (qs = '') => GET(new Request(`http://local/api/audit/export${qs}`));

const allowed = () => {
  requireAdminRole.mockResolvedValueOnce({
    db: { rpc },
    user: { id: 'admin-1' },
    roles: ['analyst'],
  });
};

const logRow = (over: Record<string, unknown> = {}) => ({
  created_at: '2026-08-25T10:00:00Z',
  actor_user_id: 'admin-1',
  actor_role_code: 'super_admin',
  action_type: 'PAYOUT_TRIGGER',
  entity_type: 'booking',
  entity_id: 'b1',
  context: { row_count: 2 },
  ...over,
});

describe('GET /api/audit/export', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    limitExport.mockResolvedValue({ success: true, reset: Date.now() + 60_000 });
  });

  it('returns 429 with Retry-After when adminExportRateLimit triggers', async () => {
    allowed();
    limitExport.mockResolvedValueOnce({ success: false, reset: Date.now() + 120_000 });

    const res = await get();

    expect(res.status).toBe(429);
    expect(Number(res.headers.get('Retry-After'))).toBeGreaterThanOrEqual(1);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('returns 401 without a session and reads no logs', async () => {
    requireAdminRole.mockRejectedValueOnce(new Error('unauthorized'));

    const res = await get();

    expect(res.status).toBe(401);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('returns 403 for a rejected role and reads no logs', async () => {
    requireAdminRole.mockRejectedValueOnce(new Error('forbidden'));

    const res = await get();

    expect(res.status).toBe(403);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('returns 401 for mfa_required and reads no logs', async () => {
    requireAdminRole.mockRejectedValueOnce(new Error('mfa_required'));

    const res = await get();

    expect(res.status).toBe(401);
    expect(rpc).not.toHaveBeenCalled();
  });

  // A non-UUID actor/entity filter would reach the RPC as a cast error page;
  // it is rejected up front and reads nothing (PR2).
  it('rejects a non-UUID actor or entity filter before reading', async () => {
    allowed();
    expect((await get('?actor=someone-else')).status).toBe(400);
    allowed();
    expect((await get('?entity_id=not-a-uuid')).status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
  });

  // The reader is scoped server-side to the caller, not to a client-supplied id.
  it('scopes the log read to the session user', async () => {
    allowed();
    rpc.mockResolvedValueOnce({ data: [], error: null }).mockResolvedValueOnce({ error: null });

    await get('?actor=00000000-0000-4000-8000-000000000099');

    // Paged (audit #8): the RPC is capped at PostgREST max_rows, so one 10k call
    // returned 1000 rows. Pages of 1000 through its own limit/offset.
    expect(rpc).toHaveBeenNthCalledWith(
      1,
      'get_admin_action_logs',
      expect.objectContaining({ p_actor_user_id: 'admin-1', p_limit: 1000, p_offset: 0 }),
    );
  });

  it('widens a date filter to cover the whole day at both ends', async () => {
    allowed();
    rpc.mockResolvedValueOnce({ data: [], error: null }).mockResolvedValueOnce({ error: null });

    await get('?from=2026-08-01&to=2026-08-25');

    expect(rpc).toHaveBeenNthCalledWith(
      1,
      'get_admin_action_logs',
      expect.objectContaining({
        p_from: '2026-08-01T00:00:00',
        p_to: '2026-08-25T23:59:59.999',
      }),
    );
  });

  it('escapes a context payload that would execute as a spreadsheet formula', async () => {
    allowed();
    rpc
      .mockResolvedValueOnce({ data: [logRow({ entity_id: '=HYPERLINK("http://x")' })], error: null })
      .mockResolvedValueOnce({ error: null });

    expect(await (await get()).text()).toContain(`"'=HYPERLINK(""http://x"")"`);
  });

  it('surfaces a log-read failure instead of serving an empty CSV as success', async () => {
    allowed();
    rpc.mockResolvedValueOnce({ data: null, error: { message: 'boom' } });

    const res = await get();

    // An empty export that looks successful is worse than an error: it reads as
    // "nothing happened" on an audit trail.
    expect(res.status).toBe(403);
    expect(res.headers.get('content-type')).toContain('application/json');
  });

  it('records the export itself in the audit trail', async () => {
    allowed();
    rpc
      .mockResolvedValueOnce({ data: [logRow(), logRow({ entity_id: 'b2' })], error: null })
      // Next page (offset 2) is empty → paging stops.
      .mockResolvedValueOnce({ data: [], error: null })
      .mockResolvedValueOnce({ error: null });

    const res = await get();

    expect(res.headers.get('content-disposition')).toContain('attachment');
    expect(rpc).toHaveBeenNthCalledWith(2, 'get_admin_action_logs', expect.objectContaining({ p_offset: 2 }));
    expect(rpc).toHaveBeenNthCalledWith(
      3,
      'append_admin_action_log',
      expect.objectContaining({ p_action_type: 'EXPORT_AUDIT_CSV', p_context: expect.objectContaining({ row_count: 2 }) }),
    );
  });
});
