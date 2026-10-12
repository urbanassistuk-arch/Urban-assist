import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { localSupabaseEnv, localSupabaseUrl } from '../../../test-support/local-supabase';

// PR2: get_admin_action_logs(p_entity_id) returns only that entity's rows, and
// the function stays service_role-only. audit.admin_action_logs is append-only,
// so the fixture rows cannot be deleted — fresh UUIDs per run keep the
// assertions independent of history.
const LOCAL_URL = localSupabaseUrl();
const ANON_KEY = localSupabaseEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY');
const SERVICE_KEY = localSupabaseEnv('SUPABASE_SERVICE_ROLE_KEY');

// Seeded customer 0006 wears `analyst` for the run: is_admin_user only reads
// admin_user_roles, and no other suite touches 0006 (0004 → parity, 0005 →
// session-revoke).
const ACTOR_USER = 'a0000000-0000-4000-8000-000000000006';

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

describe.skipIf(!reachable)('get_admin_action_logs entity filter (PR2)', () => {
  let service: SupabaseClient;
  let anon: SupabaseClient;

  beforeAll(async () => {
    service = createClient(LOCAL_URL, SERVICE_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    anon = createClient(LOCAL_URL, ANON_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: role, error: roleErr } = await service
      .from('admin_roles')
      .select('id')
      .eq('code', 'analyst')
      .single();
    if (roleErr) throw roleErr;
    const { error } = await service
      .from('admin_user_roles')
      .upsert({ user_id: ACTOR_USER, role_id: role.id }, { onConflict: 'user_id,role_id' });
    if (error) throw error;
  });

  afterAll(async () => {
    await service.from('admin_user_roles').delete().eq('user_id', ACTOR_USER);
  });

  it('filters by entity id and keeps the other filters', async () => {
    const entityA = crypto.randomUUID();
    const entityB = crypto.randomUUID();
    for (const [entityId, action] of [
      [entityA, 'PR2_TEST_A'],
      [entityB, 'PR2_TEST_B'],
      [entityA, 'PR2_TEST_A2'],
    ] as const) {
      const { error } = await service.rpc('append_admin_action_log', {
        p_actor_user_id: ACTOR_USER,
        p_actor_role_code: null,
        p_action_type: action,
        p_entity_type: 'pr2_test',
        p_entity_id: entityId,
        p_context: {},
      });
      if (error) throw error;
    }

    const { data, error } = await service.rpc('get_admin_action_logs', {
      p_actor_user_id: ACTOR_USER,
      p_entity_id: entityA,
      p_limit: 50,
    });
    expect(error).toBeNull();
    const actions = (data ?? []).map((r: any) => r.action_type).sort();
    expect(actions).toEqual(['PR2_TEST_A', 'PR2_TEST_A2']);
    for (const row of data ?? []) {
      expect(row.entity_id).toBe(entityA);
      // The RPC ranks the role itself when the caller passes null.
      expect(row.actor_role_code).toBe('analyst');
    }

    const combined = await service.rpc('get_admin_action_logs', {
      p_actor_user_id: ACTOR_USER,
      p_entity_id: entityA,
      p_action_type: 'PR2_TEST_A2',
    });
    expect(combined.error).toBeNull();
    expect((combined.data ?? []).map((r: any) => r.action_type)).toEqual(['PR2_TEST_A2']);
  });

  it('stays service_role only', async () => {
    const { error } = await anon.rpc('get_admin_action_logs', {
      p_actor_user_id: ACTOR_USER,
      p_entity_id: crypto.randomUUID(),
    });
    expect(error?.code).toBe('42501');
  });
});
