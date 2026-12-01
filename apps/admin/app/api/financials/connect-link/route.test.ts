import { beforeEach, describe, expect, it, vi } from 'vitest';
import { _clearMemoryRateLimitsForTests } from '@urban-assist/integrations/redis';

const requireAdminPermission = vi.fn();
const createPayoutOnboardingLink = vi.fn();

vi.mock('../../../../lib/admin-auth', () => ({ requireAdminPermission }));
vi.mock('../../../../lib/admin-audit', () => ({ logAdminAction: vi.fn() }));
vi.mock('@urban-assist/integrations/stripe', () => ({ createPayoutOnboardingLink }));

const { POST } = await import('./route');

function postRaw(body: string) {
  return POST(
    new Request('http://local/api/financials/connect-link', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body,
    }),
  );
}

const PROVIDER_ID = 'd0000000-0000-4000-8000-000000000001';

describe('admin financials connect-link authorization, rate limit & safety', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    _clearMemoryRateLimitsForTests();
  });

  it.each([
    ['unauthorized', 401],
    ['mfa_required', 401],
    ['forbidden', 403],
  ])('returns %s without calling Stripe', async (error, status) => {
    requireAdminPermission.mockRejectedValueOnce(new Error(error));

    const res = await postRaw(JSON.stringify({ providerId: PROVIDER_ID }));

    expect(res.status).toBe(status);
    await expect(res.json()).resolves.toEqual({ error });
    expect(createPayoutOnboardingLink).not.toHaveBeenCalled();
  });

  it('preserves 401/403 status for plain { message } auth errors', async () => {
    requireAdminPermission.mockRejectedValueOnce({ message: 'forbidden' });
    const res = await postRaw(JSON.stringify({ providerId: PROVIDER_ID }));
    expect(res.status).toBe(403);
    await expect(res.json()).resolves.toEqual({ error: 'forbidden' });
  });

  it('returns 400 invalid_json on malformed JSON', async () => {
    requireAdminPermission.mockResolvedValueOnce({ db: {}, user: { id: 'admin-1' } });

    const res = await postRaw('{bad');

    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({ error: 'invalid_json' });
  });

  it('scrubs unexpected database errors to internal_server_error', async () => {
    requireAdminPermission.mockResolvedValueOnce({ db: {}, user: { id: 'admin-1' } });
    createPayoutOnboardingLink.mockRejectedValueOnce(new Error('column "stripe_secret" does not exist'));

    const res = await postRaw(JSON.stringify({ providerId: PROVIDER_ID }));

    expect(res.status).toBe(500);
    await expect(res.json()).resolves.toEqual({ error: 'internal_server_error' });
  });

  it('rate-limits after 20 requests per 15 minutes', async () => {
    requireAdminPermission.mockResolvedValue({ db: {}, user: { id: 'admin-rl' } });
    createPayoutOnboardingLink.mockResolvedValue({ url: 'https://connect.stripe.com/onboard', expires_at: 9999999999 });

    for (let i = 0; i < 20; i++) {
      const res = await postRaw(JSON.stringify({ providerId: PROVIDER_ID }));
      expect(res.status).toBe(200);
    }

    const limited = await postRaw(JSON.stringify({ providerId: PROVIDER_ID }));
    expect(limited.status).toBe(429);
    expect(limited.headers.get('Retry-After')).toBeTruthy();
    await expect(limited.json()).resolves.toEqual({ error: 'too_many_requests' });
  });
});
