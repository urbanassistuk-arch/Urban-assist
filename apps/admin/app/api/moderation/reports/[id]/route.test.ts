import { beforeEach, describe, expect, it, vi } from 'vitest';

const requireAdminPermission = vi.fn();
const resolveUserReport = vi.fn();

vi.mock('../../../../../lib/admin-auth', () => ({
  requireAdminPermission,
  getAuthErrorStatus: (e: unknown) =>
    e instanceof Error && e.message === 'forbidden' ? 403 : e instanceof Error && (e.message === 'unauthorized' || e.message === 'mfa_required') ? 401 : 400,
}));

vi.mock('../../../../../lib/admin-moderation', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../../../lib/admin-moderation')>();
  return { ...actual, resolveUserReport };
});

const { POST } = await import('./route');
const REPORT_ID = 'c0000000-0000-4000-8000-000000000001';

describe('POST /api/moderation/reports/[id]', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireAdminPermission.mockResolvedValue({ db: {}, user: { id: 'admin-1' } });
  });

  it('scrubs raw database errors from resolveUserReport', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      resolveUserReport.mockResolvedValueOnce({
        ok: false,
        error: 'relation "user_reports" violates check constraint',
        status: 400,
      });
      const res = await POST(
        new Request(`http://local/api/moderation/reports/${REPORT_ID}`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ outcome: 'dismissed', resolution: 'false alarm' }),
        }) as any,
        { params: Promise.resolve({ id: REPORT_ID }) },
      );
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: 'report_resolution_failed' });
      expect(errSpy).toHaveBeenCalled();
    } finally {
      errSpy.mockRestore();
    }
  });
});
