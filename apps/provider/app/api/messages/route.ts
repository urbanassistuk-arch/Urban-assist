import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServiceRole, getSupabaseServer } from '@urban-assist/db/server';
import { writeRateLimit } from '@urban-assist/integrations/redis';
import { sendBookingMessage } from '@urban-assist/domain/messages';
import { detectCrisis } from '@urban-assist/utils';

const Schema = z.object({
  booking_id: z.string().uuid(),
  content: z.string().trim().min(1).max(2000),
});

export async function POST(req: NextRequest) {
  const {
    data: { user },
  } = await (await getSupabaseServer()).auth.getUser();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const { success } = await writeRateLimit('messages').limit(user.id);
  if (!success) return NextResponse.json({ error: 'too_many_requests' }, { status: 429 });

  const parsed = Schema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  try {
    const message = await sendBookingMessage(createServiceRole(), {
      bookingId: parsed.data.booking_id,
      senderId: user.id,
      content: parsed.data.content,
    });
    // Crisis language never blocks or delays the message — detection only adds
    // a safeguarding ticket for the admin inbox and a flag for the client.
    const crisis = detectCrisis(parsed.data.content);
    if (crisis) {
      try {
        await createServiceRole()
          .from('support_tickets')
          .insert({
            raised_by: user.id,
            booking_id: parsed.data.booking_id,
            category: 'safeguarding',
            description: `Auto-flag: crisis language in messages ${message.id}`,
          });
      } catch (flagError) {
        console.error('[messages] safeguarding flag insert failed', flagError);
      }
    }
    return NextResponse.json({ ...message, crisis });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'message_send_failed';
    const status = message === 'forbidden' ? 403 : message === 'booking_not_found' ? 404 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
