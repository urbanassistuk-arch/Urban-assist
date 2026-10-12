import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { localSupabaseEnv, localSupabaseUrl } from '../../../test-support/local-supabase';

// PR14: admin_deactivate_user strips roles, demotes the profile, ends
// sessions and audits; refuses self; service_role only. The last-super-admin
// guard is not asserted here: the parity suite hands super_admin to 0004
// concurrently, so the count is not stable under vitest's parallel files.
const LOCAL_URL = localSupabaseUrl();
const ANON_KEY = localSupabaseEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY');
const SERVICE_KEY = localSupabaseEnv('SUPABASE_SERVICE_ROLE_KEY');

// Spare seeded accounts nobody else signs in as (0007 actor, 0008 target).
const ACTOR = 'a0000000-0000-4000-8000-000000000007';
const TARGET = 'a0000000-0000-4000-8000-000000000008';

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

describe.skipIf(!reachable)('admin_deactivate_user (PR14)', () => {
  let service: SupabaseClient;
  let anon: SupabaseClient;
  let roleId: Record<string, string>;

  beforeAll(async () => {
    const opts = { auth: { persistSession: false, autoRefreshToken: false } };
    service = createClient(LOCAL_URL, SERVICE_KEY!, opts);
    anon = createClient(LOCAL_URL, ANON_KEY!, opts);
    const { data: roles } = await service.from('admin_roles').select('id, code');
    roleId = Object.fromEntries((roles ?? []).map((r: any) => [r.code, r.id]));
    await service.from('admin_user_roles').delete().in('user_id', [ACTOR, TARGET]);
    await service.from('admin_user_roles').insert([
      { user_id: ACTOR, role_id: roleId.super_admin },
      { user_id: TARGET, role_id: roleId.analyst },
    ]);
    await service.from('profiles').update({ role: 'admin' }).eq('id', TARGET);
  });

  afterAll(async () => {
    await service.from('admin_user_roles').delete().in('user_id', [ACTOR, TARGET]);
    await service.from('profiles').update({ role: 'customer' }).eq('id', TARGET);
  });

  it('refuses self and is service_role only', async () => {
    const self = await service.rpc('admin_deactivate_user', { p_target_user_id: ACTOR, p_actor_user_id: ACTOR });
    expect(self.error?.message).toMatch(/cannot_deactivate_self/);
    const outsider = await anon.rpc('admin_deactivate_user', { p_target_user_id: TARGET, p_actor_user_id: ACTOR });
    expect(outsider.error?.code).toBe('42501');
  });

  it('strips roles, demotes the profile and audits', async () => {
    const { data, error } = await service.rpc('admin_deactivate_user', {
      p_target_user_id: TARGET,
      p_actor_user_id: ACTOR,
    });
    expect(error).toBeNull();
    expect(typeof data).toBe('number');

    const { count } = await service.from('admin_user_roles').select('user_id', { count: 'exact', head: true }).eq('user_id', TARGET);
    expect(count).toBe(0);
    const { data: profile } = await service.from('profiles').select('role').eq('id', TARGET).single();
    expect(profile?.role).toBe('customer');
    const { data: isAdmin } = await service.rpc('is_admin_user', { user_id: TARGET });
    expect(isAdmin).toBe(false);

    const { data: logs } = await service.rpc('get_admin_action_logs', {
      p_actor_user_id: ACTOR,
      p_action_type: 'ADMIN_DEACTIVATE',
      p_entity_id: TARGET,
      p_limit: 5,
    });
    expect(logs?.length).toBeGreaterThanOrEqual(1);
    expect(logs![0].context?.previous_roles).toEqual(['analyst']);

    const again = await service.rpc('admin_deactivate_user', { p_target_user_id: TARGET, p_actor_user_id: ACTOR });
    expect(again.error?.message).toMatch(/admin_not_found/);
  });
});
