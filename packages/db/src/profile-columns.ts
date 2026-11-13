/**
 * Every profiles column the session role may read (#98). `email` and `phone` are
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
