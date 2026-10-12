import { beforeEach, describe, expect, it, vi } from 'vitest';

const captureException = vi.fn();
vi.mock('@sentry/nextjs', () => ({ captureException: (...args: unknown[]) => captureException(...args) }));

import { logAdminAction } from './admin-audit';

function fakeDb(result: { data: unknown; error: { message: string } | null }) {
  const rpc = vi.fn(async (_fn: string, _args: Record<string, unknown>) => result);
  return { db: { rpc }, rpc };
}

describe('logAdminAction', () => {
  beforeEach(() => {
    captureException.mockReset();
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('maps the input onto append_admin_action_log and lets the RPC rank the role', async () => {
    const { db, rpc } = fakeDb({ data: 42, error: null });
    const req = new Request('http://admin.test/x', {
      headers: { 'user-agent': 'vitest', 'cf-connecting-ip': '203.0.113.9' },
    });
    const id = await logAdminAction(db, { id: 'actor-1' }, {
      action: 'TICKET_STATUS_SET',
      entityType: 'support_ticket',
      entityId: 'ticket-1',
      context: { status: 'resolved' },
      request: req,
    });
    expect(id).toBe(42);
    expect(rpc).toHaveBeenCalledWith('append_admin_action_log', {
      p_actor_user_id: 'actor-1',
      p_actor_role_code: null,
      p_action_type: 'TICKET_STATUS_SET',
      p_entity_type: 'support_ticket',
      p_entity_id: 'ticket-1',
      p_context: { status: 'resolved' },
      // cf-connecting-ip is deliberately NOT trusted yet (client-ip-trust rule);
      // the point is that the helper goes through getClientIp, not the raw header.
      p_ip_address: null,
      p_user_agent: 'vitest',
    });
  });

  it('defaults entity id, context and request metadata', async () => {
    const { db, rpc } = fakeDb({ data: 7, error: null });
    await logAdminAction(db, { id: 'actor-1' }, { action: 'DASHBOARD_SYNC', entityType: 'dashboard' });
    expect(rpc.mock.calls[0][1]).toMatchObject({
      p_entity_id: null,
      p_context: {},
      p_ip_address: null,
      p_user_agent: null,
    });
  });

  it('never throws: an RPC error is reported to Sentry and returns null', async () => {
    const { db } = fakeDb({ data: null, error: { message: 'forbidden' } });
    await expect(
      logAdminAction(db, { id: 'nobody' }, { action: 'X', entityType: 'y' }),
    ).resolves.toBeNull();
    expect(captureException).toHaveBeenCalledTimes(1);
  });

  it('never throws: a rejected rpc call is reported and returns null', async () => {
    const db = { rpc: vi.fn(async () => { throw new Error('network'); }) };
    await expect(
      logAdminAction(db, { id: 'a' }, { action: 'X', entityType: 'y' }),
    ).resolves.toBeNull();
    expect(captureException).toHaveBeenCalledTimes(1);
  });
});
