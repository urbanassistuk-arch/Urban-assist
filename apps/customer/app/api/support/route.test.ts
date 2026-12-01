import { beforeEach, describe, expect, it, vi } from 'vitest';

const getUser = vi.fn();
const single = vi.fn();

vi.mock('@urban-assist/db/server', () => ({
  getSupabaseServer: vi.fn(async () => ({
    auth: { getUser },
    from: () => ({ insert: () => ({ select: () => ({ single }) }) }),
  })),
  createServiceRole: vi.fn(() => ({ from: () => ({ insert: vi.fn() }) })),
}));
vi.mock('@urban-assist/integrations/redis', () => ({
  writeRateLimit: () => ({ limit: async () => ({ success: true }) }),
}));
vi.mock('@urban-assist/domain/notifications', () => ({ emailSupportTicket: vi.fn() }));

const { POST } = await import('./route');

describe('customer POST /api/support safety', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getUser.mockResolvedValue({ data: { user: { id: 'cust-1' } } });
  });

  it('returns 401 without session', async () => {
    getUser.mockResolvedValueOnce({ data: { user: null } });
    const res = await POST(new Request('http://local/api/support', { method: 'POST', body: '{}' }) as any);
    expect(res.status).toBe(401);
  });

  it('returns 400 invalid_json on malformed JSON', async () => {
    const res = await POST(
      new Request('http://local/api/support', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{bad',
      }) as any,
    );
    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({ error: 'invalid_json' });
  });

  it('scrubs raw database errors to support_ticket_failed', async () => {
    single.mockResolvedValueOnce({
      data: null,
      error: { message: 'insert on table "support_tickets" violates check constraint' },
    });
    const res = await POST(
      new Request('http://local/api/support', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ category: 'billing', description: 'Needs help with my invoice' }),
      }) as any,
    );
    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({ error: 'support_ticket_failed' });
  });
});
