import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { localSupabaseEnv, localSupabaseUrl } from '../../../test-support/local-supabase';

// PR12: compute_daily_metrics is idempotent, UK-day bounded, and the history
// table + functions stay off the client keys.
const LOCAL_URL = localSupabaseUrl();
const ANON_KEY = localSupabaseEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY');
const SERVICE_KEY = localSupabaseEnv('SUPABASE_SERVICE_ROLE_KEY');

async function localSupabaseReachable(): Promise<boolean> {
  if (!ANON_KEY || !SERVICE_KEY) return false;
  try {
    const res = await fetch(`${LOCAL_URL}/auth/v1/health`, {
      headers: { apikey: ANON_KEY },
      signal: AbortSignal.timeout(5000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

const reachable = await localSupabaseReachable();

describe.skipIf(!reachable)('daily_metrics (PR12)', () => {
  let service: SupabaseClient;
  let anon: SupabaseClient;
  // A day nothing else touches: far in the past, so counts are deterministic (0)
  // unless the seed has rows there, and the UK-day window still has to resolve.
  const DAY = '2001-07-15';

  beforeAll(() => {
    const opts = { auth: { persistSession: false, autoRefreshToken: false } };
    service = createClient(LOCAL_URL, SERVICE_KEY!, opts);
    anon = createClient(LOCAL_URL, ANON_KEY!, opts);
  });

  afterAll(async () => {
    await service.from('daily_metrics').delete().eq('day', DAY);
  });

  it('computes an idempotent row for a UK day', async () => {
    const first = await service.rpc('compute_daily_metrics', { p_day: DAY });
    expect(first.error).toBeNull();
    expect(first.data).toMatchObject({ day: DAY });
    const second = await service.rpc('compute_daily_metrics', { p_day: DAY });
    expect(second.error).toBeNull();
    const { computed_at: _a, ...a } = first.data as any;
    const { computed_at: _b, ...b } = second.data as any;
    expect(b).toEqual(a);

    const { data: rows, error } = await service.rpc('get_daily_metrics', { p_from: DAY, p_to: DAY });
    expect(error).toBeNull();
    expect(rows).toHaveLength(1);
    expect(rows![0]).toMatchObject({ day: DAY, bookings_created: 0, signups_customer: 0 });
  });

  it('matches a direct count for today', async () => {
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(new Date());
    const { data, error } = await service.rpc('compute_daily_metrics', { p_day: today });
    expect(error).toBeNull();
    const { data: bounds } = await service.rpc('london_day_bounds', { p_day: today });
    const b = (Array.isArray(bounds) ? bounds[0] : bounds) as { day_start: string; day_end: string };
    const { count } = await service
      .from('bookings')
      .select('id', { count: 'exact', head: true })
      .gte('created_at', b.day_start)
      .lt('created_at', b.day_end);
    expect((data as any).bookings_created).toBe(count ?? 0);
  });

  it('is service_role only', async () => {
    expect((await anon.from('daily_metrics').select('day').limit(1)).error?.code).toBe('42501');
    expect((await anon.rpc('compute_daily_metrics', { p_day: DAY })).error?.code).toBe('42501');
    expect((await anon.rpc('get_daily_metrics', { p_from: DAY, p_to: DAY })).error?.code).toBe('42501');
  });
});
