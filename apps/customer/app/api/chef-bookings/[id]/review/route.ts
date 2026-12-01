// Customer rating for a completed chef booking. Ownership is checked against
// customer_id (RLS alone is not enough — admins can read every row); the insert then runs as service role because authenticated has SELECT only
// on chef_reviews. unique(chef_booking_id) makes a double submit a 409.
import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServiceRole, getSupabaseServer } from '@urban-assist/db/server';
import { writeRateLimit } from '@urban-assist/integrations/redis';
import { isUuid, readJson } from '@urban-assist/utils';
import { getRouteUser } from '@urban-assist/db/route-auth';

const Schema = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(2000).optional().nullable(),
});

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!isUuid(id)) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  const db = await getSupabaseServer();
  const { user, denied } = await getRouteUser(db);
  if (!user) return denied;

  const { success } = await writeRateLimit('reviews').limit(user.id);
  if (!success) return NextResponse.json({ error: 'too_many_requests' }, { status: 429 });

  const json = await readJson(req);
  if (!json.ok) return json.response;
  const parsed = Schema.safeParse(json.body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  const { data: row } = await db.from('chef_bookings').select('id, status, customer_id').eq('id', id).maybeSingle();
  // RLS also lets admins read every row, so ownership is checked explicitly.
  if (!row || row.customer_id !== user.id) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  if (row.status !== 'completed') return NextResponse.json({ error: 'not_completed' }, { status: 409 });

  const { error } = await createServiceRole()
    .from('chef_reviews')
    .insert({
      chef_booking_id: id,
      author_id: user.id,
      rating: parsed.data.rating,
      comment: parsed.data.comment || null,
    });
  if (error) {
    if (error.code === '23505') return NextResponse.json({ error: 'already_reviewed' }, { status: 409 });
    return NextResponse.json({ error: 'review_submission_failed' }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
