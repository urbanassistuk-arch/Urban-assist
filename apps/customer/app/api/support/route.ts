// Self-service support tickets. With no admin inbox in V1,
// a webhook is fired via pg_net trigger on the database level.
import type { NextRequest} from 'next/server';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServiceRole, getSupabaseServer } from '@urban-assist/db/server';
import { writeRateLimit } from '@urban-assist/integrations/redis';
import { detectCrisis } from '@urban-assist/utils';
import { emailSupportTicket } from '@urban-assist/domain/notifications';

const Schema = z.object({
  booking_id: z.string().uuid().optional().nullable(),
  category: z.string().min(2).max(60),
  description: z.string().min(10).max(2000),
  evidence_url: z.string().url().optional().nullable(),
});

export async function POST(req: NextRequest) {
  const db = await getSupabaseServer();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const { success } = await writeRateLimit('support').limit(user.id);
  if (!success) return NextResponse.json({ error: 'too_many_requests' }, { status: 429 });

  const parsed = Schema.safeParse(await req.json());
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

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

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
  // This is intended to replace the pg_net webhook in 0014_support_tickets.sql,
  // which appears to be dead for two independent reasons (both read from source,
  // neither observed in production): SUPPORT_NOTIFICATION_WEBHOOK is unset, so
  // the edge function no-ops; and net.http_post sends no Authorization header,
  // which that function rejects with 401. The trigger is still in place.
  try {
    await emailSupportTicket(createServiceRole(), data, user.id);
  } catch (emailErr) {
    console.error('[support] ops email failed', emailErr instanceof Error ? emailErr.message : emailErr);
  }

  return NextResponse.json({ ...data, crisis });
}
