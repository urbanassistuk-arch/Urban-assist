import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getSupabaseServer, createServiceRole } from '@urban-assist/db/server';
import { getRouteRole } from '@urban-assist/db/route-auth';
import { readJson } from '@urban-assist/utils';

// Either a status change ({ online }) or a liveness heartbeat ({ heartbeat: true }).
// The heartbeat (P3b) only refreshes last_seen_at: matching treats a provider
// silent for longer than LIVENESS_WINDOW_MS as unavailable, so an open app must
// keep saying so — without GPS, so a denied location permission never costs jobs.
const Schema = z.union([
  z.object({ online: z.boolean() }),
  z.object({ heartbeat: z.literal(true) }),
]);

export async function POST(req: NextRequest) {
  const db = await getSupabaseServer();
  const { user, denied } = await getRouteRole(db, 'provider');
  if (!user) return denied;
  const json = await readJson(req);
  if (!json.ok) return json.response;
  const parsed = Schema.safeParse(json.body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid_online_status' }, { status: 400 });
  }
  const now = new Date().toISOString();
  const patch = 'online' in parsed.data
    ? { is_online: parsed.data.online, last_seen_at: now }
    : { last_seen_at: now };
  // is_online/last_seen_at are no longer client-writable — migration 202608020001
  // narrowed the authenticated UPDATE grant on profiles to five presentation columns.
  // The row is still pinned to the caller's own id, so service-role adds no reach.
  const { error } = await createServiceRole()
    .from('profiles')
    .update(patch)
    .eq('id', user.id);
  if (error) {
    console.error('[online] update failed:', error);
    return NextResponse.json({ error: 'online_update_failed' }, { status: 400 });
  }
  return NextResponse.json('online' in parsed.data ? { ok: true, online: parsed.data.online } : { ok: true });
}
