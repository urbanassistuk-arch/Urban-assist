import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { ROLE_OPTIONS, permissionsFromRoles } from '../../../apps/admin/lib/admin-policy';
import { localSupabaseEnv, localSupabaseUrl, signInWithTestOtp } from '../../../test-support/local-supabase';

// Third leg of the admin permission triangle. The two TS copies are pinned against
// each other by apps/admin/lib/admin-policy-parity.test.ts; this suite pins the SQL
// projection — public.admin_role_permits (split out of admin_has_permission in
// 20261114090000) — to the same policy for EVERY (role, permission) pair, so RLS
// cannot silently disagree with what the app enforces. admin_has_permission itself
// is admin_role_permits AND aal2; the last test pins that a password-only (aal1)
// session gets nothing from it. The namespaces differ (TS can_manage_* / can_view_audit_log vs SQL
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

    await signInWithTestOtp(authed, TEST_PHONE);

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
    await authed?.auth.signOut({ scope: 'local' });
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
        const { data, error } = await authed.rpc('admin_role_permits', {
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
    const { data, error } = await authed.rpc('admin_role_permits', {
      permission: 'manage_nonexistent',
    });
    expect(error).toBeNull();
    expect(Boolean(data)).toBe(false);
  });

  // The aal1 window: the admin login sets a session after the PASSWORD step, before
  // TOTP. RLS must grant nothing on that session, or a stolen password alone could
  // read every provider's KYC documents straight from PostgREST/Storage.
  it('admin_has_permission is false for every permission on a password-only (aal1) session', async () => {
    const { error: insertErr } = await service.from('admin_user_roles').insert({
      user_id: TEST_USER,
      role_id: roleIds.super_admin,
    });
    expect(insertErr).toBeNull();

    // Sanity: the role IS there, so a false below is the aal gate, not a missing role.
    const { data: roleOk } = await authed.rpc('admin_role_permits', { permission: 'manage_kyc' });
    expect(Boolean(roleOk)).toBe(true);

    for (const perm of Object.keys(permissionsFromRoles(['super_admin']))) {
      const { data, error } = await authed.rpc('admin_has_permission', {
        permission: sqlPermissionName(perm),
      });
      expect(error, perm).toBeNull();
      expect(Boolean(data), `${perm} at aal1`).toBe(false);
    }
  });
});
