import { beforeEach, describe, expect, it, vi } from 'vitest';

const requireAdminPermission = vi.fn();
const setBookingStatus = vi.fn();

vi.mock('../../../../../lib/admin-auth', () => ({
  requireAdminPermission,
  getAuthErrorStatus: (e: unknown) =>
    e instanceof Error && e.message === 'forbidden' ? 403 : e instanceof Error && (e.message === 'unauthorized' || e.message === 'mfa_required') ? 401 : 400,
}));

vi.mock('../../../../../lib/admin-booking-ops', () => ({
  ADMIN_OVERRIDE_TARGETS: ['cancelled', 'completed'],
  setBookingStatus,
}));

const { POST } = await import('./route');
const BOOKING_ID = 'b0000000-0000-4000-8000-000000000001';

describe('POST /api/bookings/[id]/status', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireAdminPermission.mockResolvedValue({ db: {}, user: { id: 'admin-1' } });
  });

  it('scrubs raw database errors from setBookingStatus to booking_status_failed', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      setBookingStatus.mockResolvedValueOnce({
        ok: false,
        error: 'update on table "bookings" violates foreign key constraint "fk_status"',
        status: 400,
      });
      const res = await POST(
        new Request(`http://local/api/bookings/${BOOKING_ID}/status`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ status: 'cancelled', reason: 'customer requested' }),
        }) as any,
        { params: Promise.resolve({ id: BOOKING_ID }) },
      );
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: 'booking_status_failed' });
      expect(errSpy).toHaveBeenCalled();
    } finally {
      errSpy.mockRestore();
    }
  });
});
