// Chef on Demand: lead capture, not payment. Insert with status 'requested';
// an admin calls, quotes, and the customer responds via [id]/respond.
// Explicit column list on select — chef_payout_pence/admin_notes are
// column-revoked, so '*' would error.
import type { NextRequest } from 'next/server';
import { NextResponse, after } from 'next/server';
import { z } from 'zod';
import { getSupabaseServer } from '@urban-assist/db/server';
import { runChefTriage } from '@urban-assist/domain/chef';
import { getRouteRole } from '@urban-assist/db/route-auth';
import { chefBookingRateLimit, rateLimited } from '@urban-assist/integrations/redis';
import { readJson } from '@urban-assist/utils';

const Schema = z.object({
  event_type: z.enum(['dinner_party', 'birthday', 'corporate', 'wedding', 'meal_prep', 'other']),
  event_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time_slot: z.enum(['lunch', 'evening', 'dinner']),
  guest_count: z.number().int().min(1).max(500),
  cuisine: z.array(z.string().max(40)).min(1).max(10),
  dishes_count: z.number().int().min(1).max(30),
  venue_type: z.enum(['home_kitchen', 'outdoor', 'community_hall']),
  helpers_count: z.number().int().min(0).max(10),
  address: z.string().min(3).max(300),
  dietary_requirements: z.string().max(500).optional(),
  notes: z.string().max(2000).optional(),
});

export async function POST(req: NextRequest) {
  const db = await getSupabaseServer();
  const { user, denied } = await getRouteRole(db, 'customer');
  if (!user) return denied;

  const json = await readJson(req);
  if (!json.ok) return json.response;
  const parsed = Schema.safeParse(json.body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  if (parsed.data.event_date < new Date().toISOString().slice(0, 10)) {
    return NextResponse.json({ error: 'event_date_past' }, { status: 400 });
  }

  // After validation: a rejected form submit must not spend the 5-per-hour budget.
  const rlRes = await chefBookingRateLimit().limit(user.id);
  if (!rlRes.success) return rateLimited(rlRes, 'too_many_requests', 3600);

  const { data, error } = await db
    .from('chef_bookings')
    .insert({
      customer_id: user.id,
      event_type: parsed.data.event_type,
      event_date: parsed.data.event_date,
      time_slot: parsed.data.time_slot,
      guest_count: parsed.data.guest_count,
      cuisine: parsed.data.cuisine,
      dishes_count: parsed.data.dishes_count,
      venue_type: parsed.data.venue_type,
      helpers_count: parsed.data.helpers_count,
      address: parsed.data.address,
      dietary_requirements: parsed.data.dietary_requirements || null,
      notes: parsed.data.notes || null,
    })
    .select('id')
    .single();

  if (error) {
    console.error('[chef-bookings] insert failed:', error);
    return NextResponse.json({ error: 'chef_booking_failed' }, { status: 400 });
  }

  // Triage runs AFTER the response is out. This route is on the booking path:
  // the customer's POST latency and response shape are unchanged, and a model
  // outage can never surface as a 500 on a request that already committed.
  after(() => runChefTriage(data.id));

  return NextResponse.json({ id: data.id });
}
