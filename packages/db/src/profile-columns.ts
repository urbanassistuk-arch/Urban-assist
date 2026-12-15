import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Every profiles column the caller's OWN row has. SERVICE ROLE ONLY since 20261215130000:
 * the six PRIVATE_PROFILE_COLUMNS are no longer granted to the session role, so a session
 * client must use getOwnProfile() instead. Originally (#98) the session-readable list. `email` and `phone` are
 * deliberately absent: the `read provider public fields` policy exposes provider
 * ROWS to all signed-in users and RLS cannot filter columns, so any column granted
 * to `authenticated` is readable on every provider's row. Flows that legitimately
 * need them read via service_role behind a session check (own account page, GDPR
 * export, register prefill), or — for the caller's own phone — the
 * my_profile_phone() RPC (audit #9, 20261114130000).
 *
 * `select('*')` fails outright on a column-granted table — use this instead.
 */
export const OWN_PROFILE_COLUMNS =
  'id, role, full_name, avatar_url, kyc_status, rating_avg, rating_count, acceptance_rate, is_online, last_seen_at, created_at, stripe_account_id, business_name, years_experience, bio, travel_radius_miles, registration_completed, is_blocked, bg_consent, notification_prefs, dbs_verified_until, kyc_decided_at' as const;

/**
 * The public shape of a provider, for anon and cross-user reads. Narrower than
 * OWN_PROFILE_COLUMNS: anon holds column grants on exactly these (20260831183444,
 * extended by 20260922104500 for the DBS badge). Naming a column anon lacks returns
 * 42501; omitting one it has returns silently empty, which reads as "not checked".
 */
export const PUBLIC_PROVIDER_COLUMNS =
  'id, role, full_name, avatar_url, rating_avg, rating_count, kyc_status, acceptance_rate, dbs_verified_until' as const;

/** Not granted to the session role (Aikido 20, 20261215130000): owner reads via my_profile_private(). */
export const PRIVATE_PROFILE_COLUMNS = ['stripe_account_id', 'is_blocked', 'kyc_decided_at', 'notification_prefs', 'bg_consent', 'last_seen_at'] as const;

/** OWN_PROFILE_COLUMNS minus the private ones: what a session client may select on profiles. */
export const SESSION_PROFILE_COLUMNS =
  'id, role, full_name, avatar_url, kyc_status, rating_avg, rating_count, acceptance_rate, is_online, created_at, business_name, years_experience, bio, travel_radius_miles, registration_completed, dbs_verified_until' as const;

/**
 * The caller's own profile in the OWN_PROFILE_COLUMNS shape, from a SESSION client: public
 * columns by select, private ones from my_profile_private() (which only ever returns
 * auth.uid()'s row — so they are merged only when profileId is the caller).
 */
export async function getOwnProfile(db: SupabaseClient, profileId: string) {
  const [row, priv] = await Promise.all([
    db.from('profiles').select(SESSION_PROFILE_COLUMNS).eq('id', profileId).single(),
    db.rpc('my_profile_private').maybeSingle(),
  ]);
  if (row.error || !row.data) return { data: null, error: row.error };
  let own = priv.data as Record<string, unknown> | null;
  // Deploy-order bridge: until 20261215130000 is applied the RPC does not exist, but the
  // columns are still granted, so read them directly. After the migration the RPC succeeds
  // and this branch never runs (a direct read would then 42501).
  // ponytail: delete this fallback once 20261215130000 is live everywhere.
  if (priv.error) {
    const direct = await db
      .from('profiles')
      .select(`id, ${PRIVATE_PROFILE_COLUMNS.join(', ')}`)
      .eq('id', profileId)
      .maybeSingle();
    own = (direct.data as Record<string, unknown> | null) ?? null;
  }
  const p = own?.id === profileId ? own : null;
  return {
    data: {
      ...(row.data as Record<string, unknown>),
      stripe_account_id: (p?.stripe_account_id as string | null) ?? null,
      is_blocked: (p?.is_blocked as boolean | null) ?? false,
      kyc_decided_at: (p?.kyc_decided_at as string | null) ?? null,
      notification_prefs: p?.notification_prefs ?? null,
      bg_consent: (p?.bg_consent as boolean | null) ?? false,
      last_seen_at: (p?.last_seen_at as string | null) ?? null,
    } as any,
    error: null,
  };
}
