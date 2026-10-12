import { z } from 'zod';
import { normaliseMobile } from '@urban-assist/utils';
import { logAdminAction } from './admin-audit';

// User management helpers (PR11, modules 1 and 15): profile edit, sessions,
// devices. All through the service role; every mutation audited.

export const ProfileEditInput = z.object({
  full_name: z.string().trim().min(1).max(120),
  phone: z.string().trim().max(32).optional().or(z.literal('')),
});

/** Pure: form → profile patch, or the field that is wrong. */
export function profilePatchFromInput(raw: unknown):
  | { ok: true; patch: { full_name: string; phone?: string | null } }
  | { ok: false; error: string } {
  const parsed = ProfileEditInput.safeParse(raw);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? 'invalid' };
  const patch: { full_name: string; phone?: string | null } = { full_name: parsed.data.full_name };
  if (parsed.data.phone !== undefined) {
    if (parsed.data.phone === '') patch.phone = null;
    else {
      const e164 = normaliseMobile(parsed.data.phone);
      if (!e164) return { ok: false, error: 'Enter a valid UK (07…/+44) or India (+91) mobile number' };
      patch.phone = e164;
    }
  }
  return { ok: true, patch };
}

type Db = any;
type Actor = { id: string };
type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string; status: number };

export async function updateUserProfile(
  db: Db,
  actor: Actor,
  input: { userId: string; role: 'customer' | 'provider'; raw: unknown; request?: Request | null },
): Promise<Result> {
  const parsed = profilePatchFromInput(input.raw);
  if (!parsed.ok) return { ok: false, error: parsed.error, status: 400 };
  const { data: before, error: readErr } = await db
    .from('profiles')
    .select('id, full_name, phone')
    .eq('id', input.userId)
    .eq('role', input.role)
    .maybeSingle();
  if (readErr) return { ok: false, error: readErr.message, status: 400 };
  if (!before) return { ok: false, error: `${input.role}_not_found`, status: 404 };
  const { error } = await db.from('profiles').update(parsed.patch).eq('id', input.userId);
  if (error) return { ok: false, error: error.message, status: 400 };
  await logAdminAction(db, actor, {
    action: 'PROFILE_UPDATE',
    entityType: input.role,
    entityId: input.userId,
    context: { before: { full_name: before.full_name, phone: before.phone }, after: parsed.patch },
    request: input.request ?? null,
  });
  return { ok: true };
}

export type UserSession = {
  id: string;
  created_at: string;
  updated_at: string | null;
  user_agent: string | null;
  ip: string | null;
  aal: string | null;
};

export type UserDevice = { token: string; device: string | null; updated_at: string | null };

export async function listUserSessions(db: Db, userId: string): Promise<UserSession[]> {
  const { data, error } = await db.rpc('admin_list_user_sessions', { p_user_id: userId });
  if (error) throw new Error(error.message);
  return (data ?? []) as UserSession[];
}

export async function listUserDevices(db: Db, userId: string): Promise<UserDevice[]> {
  const { data, error } = await db
    .from('fcm_tokens')
    .select('token, device, updated_at')
    .eq('profile_id', userId)
    .order('updated_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as UserDevice[];
}

/** Ends every session (refresh tokens die); the user signs in again on their next visit. */
export async function revokeUserSessions(
  db: Db,
  actor: Actor,
  input: { userId: string; role: 'customer' | 'provider'; reason: string; request?: Request | null },
): Promise<Result<{ revoked: number }>> {
  const { data, error } = await db.rpc('admin_revoke_user_sessions', { p_user_id: input.userId });
  if (error) return { ok: false, error: error.message, status: 400 };
  await logAdminAction(db, actor, {
    action: 'USER_SESSIONS_REVOKED',
    entityType: input.role,
    entityId: input.userId,
    context: { revoked: Number(data ?? 0), reason: input.reason },
    request: input.request ?? null,
  });
  return { ok: true, revoked: Number(data ?? 0) };
}

/** Removes one push device so it stops receiving notifications. */
export async function removeUserDevice(
  db: Db,
  actor: Actor,
  input: { userId: string; role: 'customer' | 'provider'; token: string; request?: Request | null },
): Promise<Result> {
  const { data, error } = await db
    .from('fcm_tokens')
    .delete()
    .eq('profile_id', input.userId)
    .eq('token', input.token)
    .select('token');
  if (error) return { ok: false, error: error.message, status: 400 };
  if (!data?.length) return { ok: false, error: 'device_not_found', status: 404 };
  await logAdminAction(db, actor, {
    action: 'DEVICE_REVOKE',
    entityType: input.role,
    entityId: input.userId,
    context: { token_suffix: input.token.slice(-8) },
    request: input.request ?? null,
  });
  return { ok: true };
}

/** Pure: a readable device/browser line for the sessions tile. */
export function describeUserAgent(ua: string | null | undefined): string {
  if (!ua) return 'Unknown device';
  const os = /iPhone|iPad/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : 'Other';
  const browser = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
  return `${browser} on ${os}`;
}
