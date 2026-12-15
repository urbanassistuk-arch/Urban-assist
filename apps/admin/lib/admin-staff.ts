import { setAuthBan } from './admin-ban';
import { logAdminAction } from './admin-audit';
import { getRequestContext } from './request-context';

// Admin account lifecycle (PR14, module 6): deactivate, password/invite link,
// MFA reset. Super-admin only at the route (can_manage_admins). No email
// dependency: links are generated server-side and shown to the super admin to
// pass on (decision D12).

type Db = any;
type Actor = { id: string };
type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string; status: number };

export async function deactivateAdmin(
  db: Db,
  actor: Actor,
  input: { targetId: string; request?: Request | null },
): Promise<Result<{ revoked: number }>> {
  const ctx = input.request ? getRequestContext(input.request) : { ipAddress: null, userAgent: null };
  const { data, error } = await db.rpc('admin_deactivate_user', {
    p_target_user_id: input.targetId,
    p_actor_user_id: actor.id,
    p_ip_address: ctx.ipAddress,
    p_user_agent: ctx.userAgent,
  });
  if (error) {
    const m = String(error.message ?? '');
    const status = /forbidden/.test(m) ? 403 : /admin_not_found/.test(m) ? 404 : /cannot_/.test(m) ? 409 : 400;
    return { ok: false, error: m, status };
  }
  // The RPC ended sessions and demoted the profile; the ban stops a fresh
  // sign-in from recreating an aal1 session. Report a ban failure rather
  // than claiming success.
  const ban = await setAuthBan(db, input.targetId, true);
  if (!ban.ok) return { ok: false, error: `deactivated_but_ban_failed: ${ban.error}`, status: 502 };
  return { ok: true, revoked: Number(data ?? 0) };
}

/** Where the recovery link lands: the admin app's /reset-password page. */
export function resetPasswordRedirect(request: Request): string {
  const base =
    process.env.ADMIN_APP_URL ||
    process.env.NEXT_PUBLIC_ADMIN_APP_URL ||
    new URL(request.url).origin;
  return `${base.replace(/\/+$/, '')}/reset-password`;
}

/**
 * A one-time link that lets the admin set a new password (used both to
 * onboard a new admin and to reset a locked-out one). Returned, not sent.
 */
export async function generateAdminResetLink(
  db: Db,
  actor: Actor,
  input: { targetId: string; purpose: 'invite' | 'reset'; request: Request },
): Promise<Result<{ link: string; email: string }>> {
  const { data: profile } = await db
    .from('profiles')
    .select('id, email, role')
    .eq('id', input.targetId)
    .maybeSingle();
  if (!profile?.email || profile.role !== 'admin') return { ok: false, error: 'admin_not_found', status: 404 };

  const { data, error } = await db.auth.admin.generateLink({
    type: 'recovery',
    email: profile.email,
    options: { redirectTo: resetPasswordRedirect(input.request) },
  });
  if (error || !data?.properties?.action_link) {
    return { ok: false, error: error?.message ?? 'link_generation_failed', status: 502 };
  }
  await logAdminAction(db, actor, {
    action: input.purpose === 'invite' ? 'ADMIN_INVITE_LINK' : 'ADMIN_RESET_PASSWORD',
    entityType: 'admin_user',
    entityId: input.targetId,
    // The link itself is a credential: never written to the audit row.
    context: { email: profile.email },
    request: input.request,
  });
  return { ok: true, link: data.properties.action_link as string, email: profile.email as string };
}

/** Deletes every TOTP factor so the admin re-enrols on next login. */
export async function resetAdminMfa(
  db: Db,
  actor: Actor,
  input: { targetId: string; request?: Request | null },
): Promise<Result<{ removed: number }>> {
  // Aikido 1.12: staff tooling only touches staff, same check as generateAdminResetLink.
  const { data: profile } = await db.from('profiles').select('role').eq('id', input.targetId).maybeSingle();
  if (profile?.role !== 'admin') return { ok: false, error: 'admin_not_found', status: 404 };

  const { data, error } = await db.auth.admin.mfa.listFactors({ userId: input.targetId });
  if (error) return { ok: false, error: error.message, status: 502 };
  const factors = (data?.factors ?? []) as { id: string }[];
  for (const f of factors) {
    const { error: delErr } = await db.auth.admin.mfa.deleteFactor({ id: f.id, userId: input.targetId });
    if (delErr) return { ok: false, error: delErr.message, status: 502 };
  }
  await logAdminAction(db, actor, {
    action: 'ADMIN_RESET_MFA',
    entityType: 'admin_user',
    entityId: input.targetId,
    context: { factors_removed: factors.length },
    request: input.request ?? null,
  });
  return { ok: true, removed: factors.length };
}

/** Pure: a throwaway password for accounts created via the invite link (never shown). */
export function randomPassword(bytes: Uint8Array = crypto.getRandomValues(new Uint8Array(24))): string {
  return `Tmp-${Buffer.from(bytes).toString('base64url')}`;
}
