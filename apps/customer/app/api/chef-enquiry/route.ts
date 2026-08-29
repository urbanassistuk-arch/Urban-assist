// Private Chef enquiries: quote-based concierge flow. The enquiry row is the
// booking record for V1 — an admin calls the customer and records the agreed
// price in the admin app. Logged-in customers only (admin needs a verified
// phone number to call).
import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSupabaseServer } from '@urban-assist/db/server';

const EVENT_TYPES = ['dinner_party', 'birthday', 'corporate', 'wedding', 'meal_prep', 'other'] as const;

const Schema = z.object({
  event_type: z.enum(EVENT_TYPES),
  event_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  guest_count: z.number().int().min(1).max(500),
  cuisine_preferences: z.string().max(500).optional(),
  dietary_requirements: z.string().max(500).optional(),
  budget_indication: z.string().max(60).optional(),
  postcode: z.string().max(10).optional(),
  notes: z.string().max(2000).optional(),
});

export async function POST(req: NextRequest) {
  const db = await getSupabaseServer();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const parsed = Schema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  // Date-only comparison in UTC; an enquiry for today is fine, yesterday is not.
  if (parsed.data.event_date < new Date().toISOString().slice(0, 10)) {
    return NextResponse.json({ error: 'event_date_past' }, { status: 400 });
  }

  const { data, error } = await db
    .from('chef_enquiries')
    .insert({
      customer_id: user.id,
      event_type: parsed.data.event_type,
      event_date: parsed.data.event_date,
      guest_count: parsed.data.guest_count,
      cuisine_preferences: parsed.data.cuisine_preferences || null,
      dietary_requirements: parsed.data.dietary_requirements || null,
      budget_indication: parsed.data.budget_indication || null,
      postcode: parsed.data.postcode || null,
      notes: parsed.data.notes || null,
    })
    .select('id')
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  return NextResponse.json({ id: data.id });
}
