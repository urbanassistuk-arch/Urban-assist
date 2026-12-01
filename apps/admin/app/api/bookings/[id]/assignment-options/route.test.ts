import { beforeEach, describe, expect, it, vi } from 'vitest';

const requireAdminPermission = vi.fn();

vi.mock('../../../../../lib/admin-auth', () => ({ requireAdminPermission }));
vi.mock('../../../../../lib/assignment-engine', () => ({
  AssignmentEngine: vi.fn(),
  resolveAssignmentStrategy: vi.fn((s: string) => s),
}));

const { GET } = await import('./route');
const BOOKING_ID = 'b0000000-0000-4000-8000-000000000001';

describe('GET /api/bookings/[id]/assignment-options error mapping', () => {
  beforeEach(() => vi.clearAllMocks());

  it('preserves 401/403 status for plain { message } auth errors and scrubs DB errors', async () => {
    requireAdminPermission.mockRejectedValueOnce({ message: 'forbidden' });
    const denied = await GET(
      new Request(`http://local/api/bookings/${BOOKING_ID}/assignment-options`),
      { params: Promise.resolve({ id: BOOKING_ID }) },
    );
    expect(denied.status).toBe(403);
    await expect(denied.json()).resolves.toEqual({ error: 'forbidden' });

    requireAdminPermission.mockRejectedValueOnce({ message: 'mfa_required' });
    const mfa = await GET(
      new Request(`http://local/api/bookings/${BOOKING_ID}/assignment-options`),
      { params: Promise.resolve({ id: BOOKING_ID }) },
    );
    expect(mfa.status).toBe(401);
    await expect(mfa.json()).resolves.toEqual({ error: 'mfa_required' });

    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      requireAdminPermission.mockRejectedValueOnce({ message: 'column "secret" does not exist' });
      const dbErr = await GET(
        new Request(`http://local/api/bookings/${BOOKING_ID}/assignment-options`),
        { params: Promise.resolve({ id: BOOKING_ID }) },
      );
      expect(dbErr.status).toBe(400);
      await expect(dbErr.json()).resolves.toEqual({ error: 'assignment_options_failed' });
    } finally {
      errSpy.mockRestore();
    }
  });
});
