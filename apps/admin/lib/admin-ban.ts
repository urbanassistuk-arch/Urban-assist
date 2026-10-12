import type { SupabaseClient } from '@supabase/supabase-js';

// Blocking lives in two places on purpose. profiles.is_blocked is the product
// flag (matching, booking creation, admin lists). The auth-level ban is what
// actually ends access: GoTrue refuses sign-in and token refresh for a banned
// user, which covers every page AND every /api/* route (the proxy excludes
// /api, so a middleware check alone would leave the API open). The block RPCs
// delete auth.sessions in the same transaction, so the in-flight refresh token
// dies with the flag.
//
// 100 years is Supabase's own "permanent" example; 'none' lifts the ban.
const PERMANENT_BAN = '876000h';

export async function setAuthBan(
  db: SupabaseClient,
  userId: string,
  blocked: boolean,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { error } = await db.auth.admin.updateUserById(userId, {
    ban_duration: blocked ? PERMANENT_BAN : 'none',
  });
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}
