import { beforeEach, describe, expect, it, vi } from 'vitest';

const requireAdminPermission = vi.fn();
const getSupabaseServer = vi.fn();
const assignTicket = vi.fn();
const updateTicketStatus = vi.fn();
const setTicketStatus = vi.fn();
const assignTicketHelper = vi.fn();
const setTicketPriority = vi.fn();

vi.mock('../../../../lib/admin-auth', () => ({ requireAdminPermission }));
vi.mock('@urban-assist/db/server', () => ({
  getSupabaseServer,
  createServiceRole: vi.fn(),
}));
vi.mock('@urban-assist/domain/admin', () => ({ assignTicket, updateTicketStatus }));
vi.mock('../../../../lib/admin-tickets', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../../lib/admin-tickets')>();
  return {
    ...actual,
    setTicketStatus,
    assignTicket: assignTicketHelper,
    setTicketPriority,
  };
});

const { PATCH } = await import('./route');

function patch(body: unknown) {
  return PATCH(
    new Request('http://local/api/tickets/d0000000-0000-4000-8000-000000000001', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }) as any,
    { params: Promise.resolve({ id: 'd0000000-0000-4000-8000-000000000001' }) },
  );
}

describe('admin ticket mutation authorization boundary', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getSupabaseServer.mockResolvedValue({});
  });

  it.each([
    ['unauthorized', 401],
    ['mfa_required', 401],
    ['forbidden', 403],
  ])('returns %s before reading or mutating the ticket', async (error, status) => {
    requireAdminPermission.mockRejectedValueOnce(new Error(error));

    const res = await patch({ status: 'in_review' });

    expect(requireAdminPermission).toHaveBeenCalledWith('can_manage_tickets');
    expect(res.status).toBe(status);
    await expect(res.json()).resolves.toEqual({ error });
    expect(updateTicketStatus).not.toHaveBeenCalled();
    expect(assignTicket).not.toHaveBeenCalled();
  });

  it('returns 401 (never 400) for anonymous callers even with an invalid body', async () => {
    requireAdminPermission.mockRejectedValueOnce(new Error('unauthorized'));

    const res = await patch({});

    expect(res.status).toBe(401);
    await expect(res.json()).resolves.toEqual({ error: 'unauthorized' });
    expect(updateTicketStatus).not.toHaveBeenCalled();
    expect(assignTicket).not.toHaveBeenCalled();
  });

  it('preserves 403 status for plain { message } auth errors', async () => {
    requireAdminPermission.mockRejectedValueOnce({ message: 'forbidden' });
    const res = await patch({ status: 'in_review' });
    expect(res.status).toBe(403);
    await expect(res.json()).resolves.toEqual({ error: 'forbidden' });
  });

  it('scrubs raw database errors returned from ticket helpers', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      requireAdminPermission.mockResolvedValue({ db: {}, user: { id: 'admin-1' } });

      setTicketStatus.mockResolvedValueOnce({
        ok: false,
        error: 'violates row-level security policy for table "tickets"',
        status: 400,
      });
      const resStatus = await patch({ status: 'in_review' });
      expect(resStatus.status).toBe(400);
      await expect(resStatus.json()).resolves.toEqual({ error: 'ticket_update_failed' });

      assignTicketHelper.mockResolvedValueOnce({
        ok: false,
        error: 'insert or update on table "tickets" violates foreign key constraint',
        status: 400,
      });
      const resAssign = await patch({ assigned_to: null });
      expect(resAssign.status).toBe(400);
      await expect(resAssign.json()).resolves.toEqual({ error: 'ticket_assign_failed' });
    } finally {
      errSpy.mockRestore();
    }
  });
});
