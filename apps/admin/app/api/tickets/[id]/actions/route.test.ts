import { beforeEach, describe, expect, it, vi } from 'vitest';
import { _clearMemoryRateLimitsForTests } from '@urban-assist/integrations/redis';

const requireAdminPermission = vi.fn();
const issueRefund = vi.fn();
const addTicketMessage = vi.fn().mockResolvedValue({ ok: true, id: 'msg-1' });

vi.mock('../../../../../lib/admin-auth', () => ({ requireAdminPermission }));
vi.mock('../../../../../lib/admin-audit', () => ({ logAdminAction: vi.fn() }));
vi.mock('../../../../../lib/admin-policy', () => ({ permissionsFromRoles: vi.fn(() => ({ can_manage_payments: true })) }));
vi.mock('../../../../../lib/admin-refunds', () => ({ issueRefund }));
vi.mock('../../../../../lib/admin-tickets', () => ({ addTicketMessage }));
vi.mock('@urban-assist/integrations/stripe', () => ({
  refundPaymentIntent: vi.fn(),
  stripe: vi.fn(),
}));
vi.mock('@urban-assist/integrations/firebase', () => ({ appendBookingStatus: vi.fn() }));

const { POST } = await import('./route');

function postRaw(body: string) {
  return POST(
    new Request('http://local/api/tickets/d0000000-0000-4000-8000-000000000001/actions', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body,
    }) as any,
    { params: Promise.resolve({ id: 'd0000000-0000-4000-8000-000000000001' }) },
  );
}

function post(body: unknown) {
  return postRaw(JSON.stringify(body));
}

describe('admin ticket actions authorization & safety', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    _clearMemoryRateLimitsForTests();
  });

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

  it('preserves 403 status for plain { message } auth errors', async () => {
    requireAdminPermission.mockRejectedValueOnce({ message: 'forbidden' });
    const res = await post({ action: 'credit', amount_pence: 100, reason: 'goodwill' });
    expect(res.status).toBe(403);
    await expect(res.json()).resolves.toEqual({ error: 'forbidden' });
  });

  it('refuses wallet credit to admins without the payments permission', async () => {
    const { permissionsFromRoles } = await import('../../../../../lib/admin-policy');
    vi.mocked(permissionsFromRoles).mockReturnValueOnce({ can_manage_payments: false } as any);
    const insert = vi.fn();
    const single = vi.fn().mockResolvedValue({ data: { id: 't1', raised_by: 'c1', bookings: null }, error: null });
    const db = { from: (t: string) => (t === 'wallet_ledger' ? { insert } : { select: () => ({ eq: () => ({ single }) }) }) };
    requireAdminPermission.mockResolvedValueOnce({ db, user: { id: 'admin-support' }, roles: ['support_admin'] });

    const res = await post({ action: 'credit', amount_pence: 100, reason: 'goodwill' });

    expect(res.status).toBe(403);
    expect(insert).not.toHaveBeenCalled();
  });

  it('returns 400 invalid_json on malformed JSON', async () => {
    requireAdminPermission.mockResolvedValueOnce({ db: {}, user: { id: 'admin-1' }, roles: ['ops_admin'] });

    const res = await postRaw('{bad');

    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({ error: 'invalid_json' });
  });

  it('scrubs raw database errors to ticket_action_failed', async () => {
    const db = {
      from: () => {
        throw new Error('column "internal_secret" does not exist');
      },
    };
    requireAdminPermission.mockResolvedValueOnce({ db, user: { id: 'admin-1' }, roles: ['ops_admin'] });

    const res = await post({ action: 'note', content: 'hello' });

    expect(res.status).toBe(500);
    await expect(res.json()).resolves.toEqual({ error: 'ticket_action_failed' });
  });

  it('rate-limits after 30 actions per 15 minutes', async () => {
    const single = vi.fn().mockResolvedValue({ data: { id: 't1', bookings: null }, error: null });
    const db = { from: () => ({ select: () => ({ eq: () => ({ single }) }) }) };
    requireAdminPermission.mockResolvedValue({ db, user: { id: 'admin-rl' }, roles: ['ops_admin'] });

    for (let i = 0; i < 30; i++) {
      const res = await post({ action: 'note', content: 'ok' });
      expect(res.status).toBe(200);
    }

    const limited = await post({ action: 'note', content: 'too many' });
    expect(limited.status).toBe(429);
    expect(limited.headers.get('Retry-After')).toBeTruthy();
    await expect(limited.json()).resolves.toEqual({ error: 'too_many_requests' });
  });

  it('scrubs helper Postgres errors from addTicketMessage and issueRefund', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const single = vi.fn().mockResolvedValue({
        data: {
          id: 't1',
          booking_id: 'b1',
          bookings: {
            id: 'b1',
            status: 'completed',
            payment_intent_id: 'pi_test_1',
            total_pence: 5000,
          },
        },
        error: null,
      });
      const db = { from: () => ({ select: () => ({ eq: () => ({ single }) }) }) };
      requireAdminPermission.mockResolvedValue({ db, user: { id: 'admin-scrub' }, roles: ['ops_admin'] });

      addTicketMessage.mockResolvedValueOnce({
        ok: false,
        error: 'new row violates row-level security policy for table "ticket_messages"',
        status: 400,
      });
      const noteRes = await post({ action: 'note', content: 'internal note' });
      expect(noteRes.status).toBe(400);
      await expect(noteRes.json()).resolves.toEqual({ error: 'ticket_action_failed' });

      issueRefund.mockResolvedValueOnce({
        ok: false,
        error: 'No such payment_intent: pi_secret_leak',
        status: 400,
      });
      const refundRes = await post({ action: 'refund', amount_pence: 500, reason: 'dispute refund' });
      expect(refundRes.status).toBe(400);
      const body = await refundRes.json();
      expect(body).toEqual({ error: 'refund_failed' });
      expect(JSON.stringify(body)).not.toContain('pi_secret_leak');
      expect(errSpy).toHaveBeenCalled();
    } finally {
      errSpy.mockRestore();
    }
  });
});
