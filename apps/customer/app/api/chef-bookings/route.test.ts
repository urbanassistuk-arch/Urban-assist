import { beforeEach, describe, expect, it, vi } from 'vitest';

const getUser = vi.fn();
const insert = vi.fn();
const runChefTriage = vi.fn();
const limitChef = vi.fn();
let userRole: string | null = 'customer';

vi.mock('next/server', async (importOriginal) => {
  const actual = await importOriginal<typeof import('next/server')>();
  return { ...actual, after: (fn: () => void) => fn() };
});
vi.mock('@urban-assist/db/server', () => ({
  getSupabaseServer: vi.fn(async () => ({
    auth: { getUser },
    from: (table: string) =>
      table === 'profiles'
        ? {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: userRole ? { role: userRole } : null,
                  error: null,
                }),
              }),
            }),
          }
        : {
            insert: (payload: unknown) => {
              insert(payload);
              return { select: () => ({ single: async () => ({ data: { id: 'chef-1' }, error: null }) }) };
            },
          },
  })),
}));
vi.mock('@urban-assist/domain/chef', () => ({ runChefTriage }));
vi.mock('@urban-assist/integrations/redis', () => ({
  chefBookingRateLimit: () => ({ limit: limitChef }),
  rateLimited: (res: { reset?: number } | undefined, error = 'too_many_requests', fallback = 60) => {
    const secs = res?.reset ? Math.max(1, Math.ceil((res.reset - Date.now()) / 1000)) : fallback;
    return Response.json({ error }, { status: 429, headers: { 'Retry-After': String(secs) } });
  },
}));

const { POST } = await import('./route');

function post(body: unknown) {
  return POST(
    new Request('http://local/api/chef-bookings', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }) as any,
  );
}

const VALID = {
  event_type: 'dinner_party',
  event_date: '2030-06-15',
  time_slot: 'evening',
  guest_count: 6,
  cuisine: ['British'],
  dishes_count: 3,
  venue_type: 'home_kitchen',
  helpers_count: 1,
  address: '10 Downing Street, London',
};

describe('POST /api/chef-bookings', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    userRole = 'customer';
    getUser.mockResolvedValue({ data: { user: { id: 'customer-1' } } });
    limitChef.mockResolvedValue({ success: true, reset: Date.now() + 3600_000 });
  });

  it('returns 403 for a provider session and writes nothing', async () => {
    userRole = 'provider';

    const res = await post(VALID);

    expect(res.status).toBe(403);
    await expect(res.json()).resolves.toEqual({ error: 'forbidden' });
    expect(insert).not.toHaveBeenCalled();
  });

  it('returns 400 on malformed JSON', async () => {
    const res = await POST(
      new Request('http://local/api/chef-bookings', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{bad',
      }) as any,
    );

    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({ error: 'invalid_json' });
  });

  it('returns 401 without a session and skips triage', async () => {
    getUser.mockResolvedValueOnce({ data: { user: null } });

    const res = await post(VALID);

    expect(res.status).toBe(401);
    expect(insert).not.toHaveBeenCalled();
    expect(runChefTriage).not.toHaveBeenCalled();
  });

  it('returns 429 with Retry-After when quota is spent before DB insert or LLM triage', async () => {
    limitChef.mockResolvedValueOnce({ success: false, reset: Date.now() + 1800_000 });

    const res = await post(VALID);

    expect(res.status).toBe(429);
    expect(Number(res.headers.get('Retry-After'))).toBeGreaterThanOrEqual(1);
    expect(insert).not.toHaveBeenCalled();
    expect(runChefTriage).not.toHaveBeenCalled();
  });

  it('inserts booking and schedules runChefTriage within quota', async () => {
    const res = await post(VALID);

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ id: 'chef-1' });
    expect(insert).toHaveBeenCalledTimes(1);
    expect(runChefTriage).toHaveBeenCalledWith('chef-1');
  });
});
