import type { NextRequest} from 'next/server';
import { NextResponse } from 'next/server';
import { getSupabaseServer } from '@urban-assist/db/server';
import { registerToken } from '@urban-assist/integrations/firebase';
import { writeRateLimit } from '@urban-assist/integrations/redis';
import { z } from 'zod';
import { getRouteUser } from '@urban-assist/db/route-auth';
import { readJson, readOptionalJson } from '@urban-assist/utils';

const Schema = z.object({
  token: z.string().trim().min(1).max(4096),
  device: z.string().trim().max(100).optional(),
});

const DeleteSchema = z.object({
  token: z.string().trim().min(1).max(4096).optional().nullable(),
});

export async function POST(req: NextRequest) {
  const db = await getSupabaseServer();
  const { user, denied } = await getRouteUser(db);
  if (!user) return denied;
  // Twin of the customer route (audit #18): bound per-user token rewrite floods.
  const { success: rlOk } = await writeRateLimit('fcm-token').limit(user.id);
  if (!rlOk) return NextResponse.json({ error: 'too_many_requests' }, { status: 429 });
  const json = await readJson(req);
  if (!json.ok) return json.response;
  const parsed = Schema.safeParse(json.body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid_fcm_token' }, { status: 400 });
  }
  const { token, device } = parsed.data;
  await registerToken(db as any, user.id, token, device);
  return NextResponse.json({ ok: true });
}

/**
 * Turn push off for this device. Without this the settings toggle would be
 * cosmetic — browser permission cannot be revoked from script, so the only real
 * off-switch is dropping the token the dispatcher sends to.
 *
 * Scoped to the caller's own profile_id as well as the token, so possessing a
 * token string is not enough to unregister someone else's device.
 */
export async function DELETE(req: NextRequest) {
  const db = await getSupabaseServer();
  const { user, denied } = await getRouteUser(db);
  if (!user) return denied;

  const json = await readOptionalJson(req);
  if (!json.ok) return json.response;
  const parsed = DeleteSchema.safeParse(json.body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid_fcm_token' }, { status: 400 });
  }
  const token = parsed.data.token ?? null;

  let q = db.from('fcm_tokens').delete().eq('profile_id', user.id);
  // No token supplied: the caller is turning push off everywhere for this account.
  if (token) q = q.eq('token', token);

  const { error } = await q;
  if (error) {
    console.error('[fcm-token] delete failed', error.code);
    return NextResponse.json({ error: 'fcm_token_delete_failed' }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
