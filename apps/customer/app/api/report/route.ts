import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSupabaseServer } from '@urban-assist/db/server';
import { writeRateLimit } from '@urban-assist/integrations/redis';
import { getRouteUser } from '@urban-assist/db/route-auth';
import { readJson } from '@urban-assist/utils';

// Report a review, message or profile (PR9, moderation). The row is written
// as the signed-in user (RLS: reporter_id must be auth.uid()); the admin
// moderation queue reads it through the service role. One open report per
// reporter per target (unique index) — a repeat is a 409, not a flood.
const Schema = z.object({
  target_type: z.enum(['review', 'message', 'profile']),
  target_id: z.string().uuid(),
  reason: z.string().trim().min(3).max(1000),
});

export async function POST(req: NextRequest) {
  const db = await getSupabaseServer();
  const { user, denied } = await getRouteUser(db);
  if (!user) return denied;

  const { success } = await writeRateLimit('report').limit(user.id);
  if (!success) return NextResponse.json({ error: 'too_many_requests' }, { status: 429 });

  const json = await readJson(req);
  if (!json.ok) return json.response;
  const parsed = Schema.safeParse(json.body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  const { error } = await db.from('user_reports').insert({
    reporter_id: user.id,
    target_type: parsed.data.target_type,
    target_id: parsed.data.target_id,
    reason: parsed.data.reason,
  });
  if (error) {
    if (error.code === '23505') return NextResponse.json({ error: 'already_reported' }, { status: 409 });
    return NextResponse.json({ error: 'report_failed' }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
