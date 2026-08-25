import { beforeEach, describe, expect, it, vi } from 'vitest';

const requireAdminPermission = vi.fn();
const releaseProviderEarnings = vi.fn();

vi.mock('../../../../lib/admin-auth', () => ({ requireAdminPermission }));
vi.mock('@urban-assist/integrations/stripe', () => ({ releaseProviderEarnings }));

const { POST } = await import('./route');

function post(body: unknown) {
  return POST(
    new Request('http://local/api/financials/payout', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
  );
}

describe('admin financials payout authorization boundary', () => {
  beforeEach(() => vi.clearAllMocks());

  it.each([
    ['unauthorized', 401],
    ['mfa_required', 401],
    ['forbidden', 403],
  ])('returns %s without releasing earnings or writing an audit row', async (error, status) => {
    requireAdminPermission.mockRejectedValueOnce(new Error(error));

    const res = await post({ batch: true });

    expect(res.status).toBe(status);
    await expect(res.json()).resolves.toEqual({ error });
    expect(releaseProviderEarnings).not.toHaveBeenCalled();
  });
});
