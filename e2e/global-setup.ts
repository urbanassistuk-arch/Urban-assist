import { createClient } from '@supabase/supabase-js';
import type { FullConfig } from '@playwright/test';
import { supabaseConfig } from './support/env';

// Admin credentials for the login+TOTP spec. Defaults are local-only; override
// via env when running against a different local setup.
const ADMIN_EMAIL = (process.env.E2E_ADMIN_EMAIL ?? 'e2e-admin@urban-assist.test').toLowerCase();
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD ?? 'e2e-Super-Admin-Passw0rd!';
const ADMIN_NAME = process.env.E2E_ADMIN_NAME ?? 'E2E Super Admin';

/**
 * Fails fast with an actionable message when the prerequisites are missing,
 * then guarantees the super_admin account the admin spec logs in with exists.
 * Mirrors scripts/bootstrap-admin.mjs inline so `pnpm e2e` is one command.
 */
export default async function globalSetup(_config: FullConfig) {
  // Preview target (`pnpm attack` with CUSTOMER_URL/PROVIDER_URL/ADMIN_URL): no
  // local stack to bootstrap. The admin probes then need E2E_ADMIN_EMAIL and
  // E2E_ADMIN_PASSWORD for an account that exists on that deployment.
  if (process.env.CUSTOMER_URL ?? process.env.PROVIDER_URL ?? process.env.ADMIN_URL) {
    if (!process.env.E2E_ADMIN_EMAIL || !process.env.E2E_ADMIN_PASSWORD) {
      throw new Error('[e2e] Remote target: set E2E_ADMIN_EMAIL and E2E_ADMIN_PASSWORD.');
    }
    return;
  }

  const { url, anonKey, serviceKey } = supabaseConfig();

  if (!anonKey || !serviceKey) {
    throw new Error(
      '[e2e] apps/customer/.env.local is missing. Run supabase start and capture the local ' +
        'keys first — see e2e/README.md.',
    );
  }

  let health: Response;
  try {
    health = await fetch(`${url}/auth/v1/health`, {
      headers: { apikey: anonKey },
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    throw new Error('[e2e] Local Supabase is not reachable. Run `supabase start` first.');
  }
  if (!health.ok) {
    throw new Error(`[e2e] Local Supabase responded ${health.status} — run \`supabase start\`.`);
  }

  // Guarantee the super_admin account (idempotent; same shape as bootstrap-admin).
  const admin = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  let userId: string | undefined;
  {
    const perPage = 200;
    for (let page = 1; !userId; page += 1) {
      const { data, error } = await admin.auth.admin.listUsers({ page, perPage });
      if (error) throw error;
      userId = data.users.find((u) => u.email?.toLowerCase() === ADMIN_EMAIL)?.id;
      if (!userId && data.users.length < perPage) break;
    }
  }

  if (!userId) {
    const { data, error } = await admin.auth.admin.createUser({
      email: ADMIN_EMAIL,
      password: ADMIN_PASSWORD,
      email_confirm: true,
      user_metadata: { full_name: ADMIN_NAME },
    });
    if (error) throw error;
    userId = data.user.id;
  }

  const { error: profileErr } = await admin.from('profiles').upsert({
    id: userId,
    email: ADMIN_EMAIL,
    full_name: ADMIN_NAME,
    role: 'admin',
  });
  if (profileErr) throw profileErr;

  const { data: role, error: roleErr } = await admin
    .from('admin_roles')
    .select('id')
    .eq('code', 'super_admin')
    .single();
  if (roleErr) throw roleErr;

  const { error: memberErr } = await admin.from('admin_user_roles').upsert(
    { user_id: userId, role_id: role.id, created_by: userId },
    { onConflict: 'user_id,role_id' },
  );
  if (memberErr) throw memberErr;

  // A verified TOTP factor from a previous run survives; the login route only
  // clears unverified factors, which would strand the spec at enrollment with a
  // stale challenge. Reset factors so every run enrolls fresh and prints its
  // own "Manual key".
  {
    const { data: factorData } = await admin.auth.admin.mfa.listFactors({ userId });
    for (const factor of factorData?.factors ?? []) {
      await admin.auth.admin.mfa.deleteFactor({ id: factor.id, userId });
    }
  }

  // Hand the credentials to the workers.
  process.env.E2E_ADMIN_EMAIL = ADMIN_EMAIL;
  process.env.E2E_ADMIN_PASSWORD = ADMIN_PASSWORD;
}
