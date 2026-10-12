import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { localSupabaseEnv, localSupabaseUrl, signInWithTestOtp } from '../../../test-support/local-supabase';

// PR1: blocking a user must end their sessions, not just flip profiles.is_blocked.
// The RPC path is asserted here (CI only — no Docker locally); the auth-level
// ban that the admin app layers on top is exercised by the e2e security probe.
const LOCAL_URL = localSupabaseUrl();
const ANON_KEY = localSupabaseEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY');
const SERVICE_KEY = localSupabaseEnv('SUPABASE_SERVICE_ROLE_KEY');

// Only phones …0001-…0004 carry a fixed test OTP. rls.db.test.ts signs in as
// 0001 and 0003, the parity suite as 0004, so the pending provider 0002 is the
// one seeded account whose sessions this suite can revoke without tripping a
// parallel suite. The actor (customer 0005) wears ops_admin: has_admin_role
// reads admin_user_roles only, and nobody signs in as 0005 in vitest.
const TARGET_USER = 'a0000000-0000-4000-8000-000000000002';
const TARGET_PHONE = '447700900002';
const ACTOR_USER = 'a0000000-0000-4000-8000-000000000005';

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

describe.skipIf(!reachable)('admin block revokes sessions (PR1)', () => {
  let service: SupabaseClient;
  let anon: SupabaseClient;
  let authed: SupabaseClient;

  const setBlocked = (blocked: boolean) =>
    service.rpc('admin_set_provider_blocked', {
      p_provider_id: TARGET_USER,
      p_is_blocked: blocked,
      p_reason: blocked ? 'db test: session revoke' : 'db test cleanup',
      p_actor_user_id: ACTOR_USER,
    });

  beforeAll(async () => {
    service = createClient(LOCAL_URL, SERVICE_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    anon = createClient(LOCAL_URL, ANON_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    authed = createClient(LOCAL_URL, ANON_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: role, error: roleErr } = await service
      .from('admin_roles')
      .select('id')
      .eq('code', 'ops_admin')
      .single();
    if (roleErr) throw roleErr;
    const { error: memberErr } = await service
      .from('admin_user_roles')
      .upsert({ user_id: ACTOR_USER, role_id: role.id }, { onConflict: 'user_id,role_id' });
    if (memberErr) throw memberErr;

    const { error: resetErr } = await setBlocked(false);
    if (resetErr) throw resetErr;
    await signInWithTestOtp(authed, TARGET_PHONE);
  });

  afterAll(async () => {
    await setBlocked(false);
    await service.from('admin_user_roles').delete().eq('user_id', ACTOR_USER);
    await authed?.auth.signOut({ scope: 'local' }).catch(() => {});
  });

  it('anon and authenticated cannot call admin_revoke_user_sessions', async () => {
    for (const client of [anon, authed]) {
      const { error } = await client.rpc('admin_revoke_user_sessions', { p_user_id: TARGET_USER });
      expect(error).not.toBeNull();
      // 42501 = EXECUTE revoked. If the grant ever leaks back, the function's
      // own service_role check still raises 'forbidden'.
      expect(error!.code === '42501' || /forbidden/.test(error!.message)).toBe(true);
    }
  });

  it('blocking a provider deletes their sessions so refresh fails', async () => {
    const { data: before } = await authed.auth.getSession();
    expect(before.session?.refresh_token).toBeTruthy();

    const { data, error } = await setBlocked(true);
    expect(error).toBeNull();
    expect(data).toBe(true);

    const refreshed = await authed.auth.refreshSession({
      refresh_token: before.session!.refresh_token,
    });
    expect(refreshed.error).not.toBeNull();
    expect(refreshed.data.session).toBeNull();

    // Audit context carries the count, so ops can see the block really ended access.
    const { data: rows, error: logErr } = await service.rpc('get_admin_action_logs', {
      p_actor_user_id: ACTOR_USER,
      p_entity_type: 'provider',
      p_limit: 10,
    });
    expect(logErr).toBeNull();
    const row = (rows ?? []).find(
      (r: any) => r.entity_id === TARGET_USER && r.action_type === 'BLOCK_PROVIDER',
    );
    expect(row).toBeTruthy();
    expect(Number(row.context?.sessions_revoked)).toBeGreaterThanOrEqual(1);
  });
});
