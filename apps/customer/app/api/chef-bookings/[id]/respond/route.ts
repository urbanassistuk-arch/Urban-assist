// Customer response to a chef booking (wireframe S4, annotation 9):
// accept  — quoted → confirmed (price already fixed on the call)
// discuss — appends a customer message to notes; status stays 'quoted' so the
//           admin re-opens the negotiation instead of a cold cancel
// cancel  — requested|quoted → cancelled
// RLS + column grants (update limited to status, notes) are the DB backstop;
// exact transitions are enforced here.
import type { NextRequest } from 'next/server';
import { NextResponse, after } from 'next/server';
import { z } from 'zod';
import { getSupabaseServer } from '@urban-assist/db/server';
import { isUuid, readJson } from '@urban-assist/utils';
import { runChefTriage } from '@urban-assist/domain/chef';
import { getRouteRole } from '@urban-assist/db/route-auth';
import { chefDiscussRateLimit } from '@urban-assist/integrations/redis';

const Schema = z.object({
  action: z.enum(['accept', 'discuss', 'cancel']),
  message: z.string().max(1000).optional(),
  // The price the customer saw when they pressed Accept. A requote between
  // render and click makes the conditional update match zero rows → 409, and
  // the realtime subscription has the new price on screen by then.
  quoted_price_pence: z.number().int().nonnegative().optional(),
});

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!isUuid(id)) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  const db = await getSupabaseServer();
  const { user, denied } = await getRouteRole(db, 'customer');
  if (!user) return denied;

  const json = await readJson(req);
  if (!json.ok) return json.response;
  const parsed = Schema.safeParse(json.body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  const { data: row } = await db
    .from('chef_bookings')
    .select('id, status, notes, quoted_price_pence')
    .eq('id', id)
    .maybeSingle(); // RLS scopes to own rows
  if (!row) return NextResponse.json({ error: 'not_found' }, { status: 404 });

  const { action, message } = parsed.data;

  // The pre-checks above give a precise error; the .eq('status') on every
  // write is what makes it safe. RLS returns zero rows (not an error) when
  // the admin moved the booking between our read and write, so a bare update
  // would report success on a booking that is now cancelled or re-quoted.
  if (action === 'accept') {
    if (row.status !== 'quoted' || row.quoted_price_pence == null) {
      return NextResponse.json({ error: 'not_quoted' }, { status: 409 });
    }
    let q = db.from('chef_bookings').update({ status: 'confirmed' }).eq('id', id).eq('status', 'quoted');
    if (parsed.data.quoted_price_pence != null) q = q.eq('quoted_price_pence', parsed.data.quoted_price_pence);
    const { data, error } = await q.select('id');
    if (error) {
      console.error('[chef-bookings/respond] accept failed:', error);
      return NextResponse.json({ error: 'chef_booking_failed' }, { status: 400 });
    }
    if (!data?.length) return NextResponse.json({ error: 'quote_changed' }, { status: 409 });
    return NextResponse.json({ ok: true, status: 'confirmed' });
  }

  if (action === 'cancel') {
    if (!['requested', 'quoted'].includes(row.status)) {
      return NextResponse.json({ error: 'not_cancellable' }, { status: 409 });
    }
    const { data, error } = await db
      .from('chef_bookings')
      .update({ status: 'cancelled' })
      .eq('id', id)
      .in('status', ['requested', 'quoted'])
      .select('id');
    if (error) {
      console.error('[chef-bookings/respond] cancel failed:', error);
      return NextResponse.json({ error: 'chef_booking_failed' }, { status: 400 });
    }
    if (!data?.length) return NextResponse.json({ error: 'not_cancellable' }, { status: 409 });
    return NextResponse.json({ ok: true, status: 'cancelled' });
  }

  // discuss
  if (row.status !== 'quoted') {
    return NextResponse.json({ error: 'not_quoted' }, { status: 409 });
  }
  const { success: rlOk } = await chefDiscussRateLimit().limit(`${user.id}:${id}`);
  if (!rlOk) return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ');
  const appended = `${row.notes ? `${row.notes}\n` : ''}[Customer, ${stamp}] Wants to discuss: ${message?.trim() || 'please call again'}`;
  const { data, error } = await db
    .from('chef_bookings')
    .update({ notes: appended.slice(0, 4000) })
    .eq('id', id)
    .eq('status', 'quoted')
    .select('id');
  if (error) {
    console.error('[chef-bookings/respond] discuss failed:', error);
    return NextResponse.json({ error: 'chef_booking_failed' }, { status: 400 });
  }
  if (!data?.length) return NextResponse.json({ error: 'not_quoted' }, { status: 409 });

  // Re-run triage: "actually my son has a peanut allergy" arrives on exactly
  // this branch, which is the case the badges exist to catch. Same after() as
  // the insert — post-response, never blocking.
  after(() => runChefTriage(id));

  return NextResponse.json({ ok: true, status: 'quoted' });
}
