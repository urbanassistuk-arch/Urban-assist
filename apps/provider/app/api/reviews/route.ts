import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServiceRole, getSupabaseServer } from '@urban-assist/db/server';
import { writeRateLimit } from '@urban-assist/integrations/redis';
import { submitReview } from '@urban-assist/domain';
import { getRouteUser } from '@urban-assist/db/route-auth';
import { extractErrorMessage, readJson, safeRouteError } from '@urban-assist/utils';

const Schema = z.object({
  booking_id: z.string().uuid(),
  rating: z.number().int().min(1).max(5),
  comment: z.string().max(2000).optional().nullable(),
});

export async function POST(req: NextRequest) {
  const { user, denied } = await getRouteUser(await getSupabaseServer());
  if (!user) return denied;

  const { success } = await writeRateLimit('reviews').limit(user.id);
  if (!success) return NextResponse.json({ error: 'too_many_requests' }, { status: 429 });

  const json = await readJson(req);
  if (!json.ok) return json.response;
  const parsed = Schema.safeParse(json.body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  try {
    await submitReview(createServiceRole(), {
      bookingId: parsed.data.booking_id,
      userId: user.id,
      rating: parsed.data.rating,
      comment: parsed.data.comment,
    });
    return NextResponse.json({ ok: true });
  } catch (error: unknown) {
    const raw = extractErrorMessage(error).trim();
    const status =
      raw === 'review_already_submitted' ? 409 : raw === 'forbidden' ? 403 : 400;
    const message = safeRouteError(error, 'review_submission_failed');
    if (message === 'review_submission_failed') console.error('[provider/reviews] failed:', error);
    return NextResponse.json({ error: message }, { status });
  }
}
