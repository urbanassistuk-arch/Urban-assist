import { beforeEach, describe, expect, it, vi } from 'vitest';

const requireAdminPermission = vi.fn();

vi.mock('../../../../../lib/admin-auth', () => ({ requireAdminPermission }));
vi.mock('@urban-assist/integrations/stripe', () => ({
  refundPaymentIntent: vi.fn(),
  stripe: vi.fn(),
}));
vi.mock('@urban-assist/integrations/firebase', () => ({ appendBookingStatus: vi.fn() }));

const { POST } = await import('./route');

function post(body: unknown) {
  return POST(
    new Request('http://local/api/tickets/d0000000-0000-4000-8000-000000000001/actions', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }) as any,
    { params: Promise.resolve({ id: 'd0000000-0000-4000-8000-000000000001' }) },
  );
}

describe('admin ticket actions authorization boundary', () => {
  beforeEach(() => vi.clearAllMocks());

  it.each([
    ['unauthorized', 401],
    ['mfa_required', 401],
    ['forbidden', 403],
  ])('returns %s before reading or mutating the ticket', async (error, status) => {
    requireAdminPermission.mockRejectedValueOnce(new Error(error));

    const res = await post({ action: 'credit', amount_pence: 100, reason: 'goodwill' });

    expect(res.status).toBe(status);
    await expect(res.json()).resolves.toEqual({ error });
  });
});
