// Self-service support tickets. With no admin inbox in V1,
// a webhook is fired via pg_net trigger on the database level.
import type { NextRequest} from 'next/server';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServiceRole, getSupabaseServer } from '@urban-assist/db/server';
import { writeRateLimit } from '@urban-assist/integrations/redis';
import { detectCrisis, readJson, safeRouteError } from '@urban-assist/utils';
import { emailSupportTicket } from '@urban-assist/domain/notifications';
import { getRouteUser } from '@urban-assist/db/route-auth';

const Schema = z.object({
  booking_id: z.string().uuid().optional().nullable(),
  category: z.string().min(2).max(60),
  description: z.string().min(10).max(2000),
  evidence_url: z.string().url().optional().nullable(),
});

export async function POST(req: NextRequest) {
  const db = await getSupabaseServer();
  const { user, denied } = await getRouteUser(db);
  if (!user) return denied;

  const { success } = await writeRateLimit('support').limit(user.id);
  if (!success) return NextResponse.json({ error: 'too_many_requests' }, { status: 429 });

  const json = await readJson(req);
  if (!json.ok) return json.response;
  const parsed = Schema.safeParse(json.body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  if (parsed.data.booking_id) {
    const { data: booking } = await db
      .from('bookings')
      .select('id, customer_id')
      .eq('id', parsed.data.booking_id)
      .maybeSingle();

    if (!booking || booking.customer_id !== user.id) {
      return NextResponse.json({ error: 'booking_not_found' }, { status: 404 });
    }
  }

  const { data, error } = await db
    .from('support_tickets')
    .insert({
      raised_by: user.id,
      booking_id: parsed.data.booking_id ?? null,
      category: parsed.data.category,
      description: parsed.data.description,
      evidence_url: parsed.data.evidence_url ?? null,
    })
    .select('id, booking_id, category, description, evidence_url, status, created_at')
    .single();

  if (error) {
    console.error('[customer/support] insert failed:', error);
    return NextResponse.json({ error: safeRouteError(error, 'support_ticket_failed') }, { status: 400 });
  }

  // Crisis language never blocks the ticket — detection only adds a
  // safeguarding ticket for the admin inbox and a flag for the client.
  const crisis = detectCrisis(parsed.data.description);
  if (crisis) {
    try {
      await createServiceRole()
        .from('support_tickets')
        .insert({
          raised_by: user.id,
          booking_id: parsed.data.booking_id ?? null,
          category: 'safeguarding',
          description: `Auto-flag: crisis language in support ${data.id}`,
        });
    } catch (flagError) {
      console.error('[support] safeguarding flag insert failed', flagError);
    }
  }

  // Ops notification. Best-effort and after the insert: the ticket is already
  // saved, so a mail failure must not report the ticket as lost.
  //
  // This replaced the pg_net webhook from 0014_support_tickets.sql, which was
  // dead (no Vault secret → the trigger no-op'd, and the edge function was never
  // wired). Trigger, function and edge function were removed in 20261012120000.
  try {
    await emailSupportTicket(createServiceRole(), data, user.id);
  } catch (emailErr) {
    console.error('[support] ops email failed', emailErr instanceof Error ? emailErr.message : emailErr);
  }

  return NextResponse.json({ ...data, crisis });
}
