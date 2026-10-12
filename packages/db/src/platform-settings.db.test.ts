import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { beforeAll, describe, expect, it } from 'vitest';
import { localSupabaseEnv, localSupabaseUrl } from '../../../test-support/local-supabase';

// PR3: platform_settings is readable by anon only for public rows and never
// writable from a client key. Grants are mirrored in seed.sql.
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

describe.skipIf(!reachable)('platform_settings grants (PR3)', () => {
  let anon: SupabaseClient;
  let service: SupabaseClient;
  const PRIVATE_KEY = `pr3_private_${Date.now()}`;

  beforeAll(async () => {
    anon = createClient(LOCAL_URL, ANON_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    service = createClient(LOCAL_URL, SERVICE_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { error } = await service
      .from('platform_settings')
      .insert({ key: PRIVATE_KEY, value: { secret: true }, is_public: false });
    if (error) throw error;
  });

  it('anon reads the seeded public rows and nothing private', async () => {
    const { data, error } = await anon.from('platform_settings').select('key, value, is_public');
    expect(error).toBeNull();
    const keys = (data ?? []).map((r) => r.key);
    expect(keys).toEqual(expect.arrayContaining(['maintenance', 'min_build_time']));
    expect(keys).not.toContain(PRIVATE_KEY);
    expect((data ?? []).every((r) => r.is_public)).toBe(true);
  });

  it('anon cannot write', async () => {
    const upd = await anon
      .from('platform_settings')
      .update({ value: { customer: true, provider: true, message: 'pwned' } })
      .eq('key', 'maintenance')
      .select('key');
    // 42501 = no UPDATE grant. If the grant ever leaks back, RLS (no update
    // policy) still yields zero rows.
    if (upd.error) expect(upd.error.code).toBe('42501');
    else expect(upd.data).toEqual([]);

    const ins = await anon
      .from('platform_settings')
      .insert({ key: `pr3_anon_${Date.now()}`, value: {}, is_public: true });
    expect(ins.error).not.toBeNull();

    const { data } = await service
      .from('platform_settings')
      .select('value')
      .eq('key', 'maintenance')
      .single();
    expect((data?.value as { message?: string })?.message).not.toBe('pwned');
  });
});
