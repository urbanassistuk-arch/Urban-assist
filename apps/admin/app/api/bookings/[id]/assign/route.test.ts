import { beforeEach, describe, expect, it, vi } from 'vitest';

const requireAdminPermission = vi.fn();
const AssignmentEngine = vi.fn();

vi.mock('../../../../../lib/admin-auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../../../lib/admin-auth')>();
  return { ...actual, requireAdminPermission };
});
vi.mock('../../../../../lib/assignment-engine', () => ({
  AssignmentEngine,
  resolveAssignmentStrategy: vi.fn((strategy: string) => strategy),
}));
vi.mock('@urban-assist/integrations/firebase', () => ({
  appendBookingStatus: vi.fn(),
  sendPush: vi.fn(),
}));

const { POST } = await import('./route');

function post(body: unknown) {
  return POST(
    new Request('http://local/api/bookings/b0000000-0000-4000-8000-000000000001/assign', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }) as any,
    { params: Promise.resolve({ id: 'b0000000-0000-4000-8000-000000000001' }) },
  );
}

describe('admin booking assignment authorization boundary', () => {
  beforeEach(() => vi.clearAllMocks());

  it.each([
    ['unauthorized', 401],
    ['mfa_required', 401],
    ['forbidden', 403],
  ])('returns %s before constructing the assignment engine', async (error, status) => {
    requireAdminPermission.mockRejectedValueOnce(new Error(error));

    const res = await post({
      provider_id: 'a0000000-0000-4000-8000-000000000001',
    });

    expect(res.status).toBe(status);
    await expect(res.json()).resolves.toEqual({ error });
    expect(AssignmentEngine).not.toHaveBeenCalled();
  });
});
