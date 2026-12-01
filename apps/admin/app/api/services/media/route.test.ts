import { beforeEach, describe, expect, it, vi } from 'vitest';

const requireAdminPermission = vi.fn();
const uploadServiceMedia = vi.fn();

vi.mock('../../../../lib/admin-auth', () => ({
  requireAdminPermission,
  getAuthErrorStatus: (e: unknown) =>
    e instanceof Error && e.message === 'forbidden'
      ? 403
      : e instanceof Error && (e.message === 'unauthorized' || e.message === 'mfa_required')
        ? 401
        : null,
}));

vi.mock('../../../../lib/admin-catalog', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../../lib/admin-catalog')>();
  return { ...actual, uploadServiceMedia };
});

const { POST } = await import('./route');

describe('POST /api/services/media', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireAdminPermission.mockResolvedValue({ db: {}, user: { id: 'admin-1' } });
  });

  it('scrubs raw storage/DB errors from uploadServiceMedia', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      uploadServiceMedia.mockResolvedValueOnce({
        ok: false,
        error: 'new row violates row-level security policy for table "objects"',
        status: 400,
      });
      const fd = new FormData();
      fd.set('kind', 'sku');
      fd.set('id', 'd0000000-0000-4000-8000-000000000001');
      fd.set('file', new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'icon.png', { type: 'image/png' }));

      const res = await POST(
        new Request('http://local/api/services/media', {
          method: 'POST',
          body: fd,
        }) as any,
      );
      expect(uploadServiceMedia).toHaveBeenCalled();
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: 'media_upload_failed' });
      expect(errSpy).toHaveBeenCalled();
    } finally {
      errSpy.mockRestore();
    }
  });
});
