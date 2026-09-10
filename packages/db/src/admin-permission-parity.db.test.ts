import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { ROLE_OPTIONS, permissionsFromRoles } from '../../../apps/admin/lib/admin-policy';
import { localSupabaseEnv, localSupabaseUrl } from '../../../test-support/local-supabase';

// Third leg of the admin permission triangle. The two TS copies are pinned against
// each other by apps/admin/lib/admin-policy-parity.test.ts; this suite pins the SQL
// projection — public.admin_has_permission (202608170005) — to the same policy for
// EVERY (role, permission) pair, so RLS cannot silently disagree with what the app
// enforces. The namespaces differ (TS can_manage_* / can_view_audit_log vs SQL
// manage_* / view_audit_log); the mapping below IS part of the contract.
const LOCAL_URL = localSupabaseUrl();
const ANON_KEY = localSupabaseEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY');
const SERVICE_KEY = localSupabaseEnv('SUPABASE_SERVICE_ROLE_KEY');

// A seeded customer nobody else signs in as (…0004) wears each admin role in
// turn. It must NOT be the approved provider (…0001): rls.db.test.ts runs in
// parallel as that user, and while this fixture holds ops_admin/super_admin the
// service-areas policy legitimately shows it other providers' rows, so the
// "reads ONLY their own" assertion fails. Local stack only — never fabricate
// trust data anywhere shared.
const TEST_USER = 'a0000000-0000-4000-8000-000000000004';
const TEST_PHONE = '447700900004';
const TEST_OTP = '123456';

function sqlPermissionName(tsPerm: string): string {
  return tsPerm.replace('can_manage_', 'manage_').replace('can_view_audit_log', 'view_audit_log');
}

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

// GoTrue throttles repeat OTP requests for the same phone; retry only the throttle
// and rethrow anything else (copied from rls.db.test.ts).
async function requestOtpWithBackoff(client: SupabaseClient, phone: string, attempts = 4) {
  for (let i = 0; i < attempts; i++) {
    const { error } = await client.auth.signInWithOtp({ phone });
    if (!error) return;
    const throttled = /only request this after|rate limit|too many requests/i.test(error.message);
    if (!throttled || i === attempts - 1) throw error;
    await new Promise((r) => setTimeout(r, 1_100 * (i + 1)));
  }
}

describe.skipIf(!reachable)('admin_has_permission parity with the TS policy', () => {
  let service: SupabaseClient;
  let authed: SupabaseClient;
  let roleIds: Record<string, string>;

  async function stripRoles() {
    await service.from('admin_user_roles').delete().eq('user_id', TEST_USER);
  }

  beforeAll(async () => {
    service = createClient(LOCAL_URL, SERVICE_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    authed = createClient(LOCAL_URL, ANON_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    await requestOtpWithBackoff(authed, TEST_PHONE);
    const { error: verifyErr } = await authed.auth.verifyOtp({
      phone: TEST_PHONE,
      token: TEST_OTP,
      type: 'sms',
    });
    if (verifyErr) throw verifyErr;

    const { data: roles, error: rolesErr } = await service.from('admin_roles').select('id, code');
    if (rolesErr) throw rolesErr;
    roleIds = Object.fromEntries((roles ?? []).map((r: any) => [r.code, r.id]));
    expect(Object.keys(roleIds).sort()).toEqual(ROLE_OPTIONS.map((r) => r.code).sort());

    // This suite owns TEST_USER's role rows while it runs; seed fixtures do not
    // hand admin roles to providers, so anything here is ours or stale-local.
    await stripRoles();
  });

  afterEach(stripRoles);

  afterAll(async () => {
    await stripRoles();
    await authed?.auth.signOut();
  });

  it('agrees with permissionsFromRoles for every (role, permission) pair', async () => {
    for (const role of ROLE_OPTIONS) {
      const { error: insertErr } = await service.from('admin_user_roles').insert({
        user_id: TEST_USER,
        role_id: roleIds[role.code],
      });
      expect(insertErr, `${role.code}: fixture insert`).toBeNull();

      const expected = permissionsFromRoles([role.code]);
      for (const [perm, allowed] of Object.entries(expected)) {
        const { data, error } = await authed.rpc('admin_has_permission', {
          permission: sqlPermissionName(perm),
        });
        expect(error, `${role.code} × ${perm}`).toBeNull();
        expect(Boolean(data), `${role.code} × ${perm}`).toBe(allowed);
      }

      // Roles are additive, and afterEach only runs once the whole `it` ends —
      // without this the user still holds super_admin when ops_admin is tested,
      // so every permission answers true and the first mismatch is
      // `ops_admin × can_manage_users`.
      await stripRoles();
    }
  });

  it('returns false — not an error — for an unrecognised permission name', async () => {
    const { data, error } = await authed.rpc('admin_has_permission', {
      permission: 'manage_nonexistent',
    });
    expect(error).toBeNull();
    expect(Boolean(data)).toBe(false);
  });
});
