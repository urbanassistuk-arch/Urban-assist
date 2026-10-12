import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { z } from 'zod';

import { runQualityAction } from '../../../../lib/admin-ratings';
import { setReviewHidden } from '../../../../lib/admin-moderation';
import { requireAdminPermission } from '../../../../lib/admin-auth';

export const dynamic = 'force-dynamic';

const BodySchema = z.object({
  action: z.enum(['warn', 'open_ticket', 'restrict_category', 'hide', 'unhide']),
  reviewId: z.string().uuid(),
  note: z.string().trim().max(500).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const { db, user } = await requireAdminPermission('can_manage_users');

    const parsed = BodySchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    }

    // Hide/unhide (PR9, moderation): the review stays on the booking; the
    // public read policy and the rating aggregate ignore it.
    if (parsed.data.action === 'hide' || parsed.data.action === 'unhide') {
      const reason = parsed.data.note?.trim() ?? '';
      if (parsed.data.action === 'hide' && reason.length < 3) {
        return NextResponse.json({ error: 'reason_required' }, { status: 400 });
      }
      const r = await setReviewHidden(db, user, {
        reviewId: parsed.data.reviewId,
        hidden: parsed.data.action === 'hide',
        reason: reason || 'unhidden',
        request: req,
      });
      if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status });
      return NextResponse.json({ ok: true, ticketId: null });
    }

    const result = await runQualityAction({ ...parsed.data, action: parsed.data.action });
    if (!result.ok) {
      const status = result.error === 'Review not found.' ? 404 : 400;
      return NextResponse.json({ error: result.error }, { status });
    }

    return NextResponse.json({
      ok: true,
      ticketId: result.ticketId ?? null,
    });
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'quality_action_failed';
    const status =
      message === 'forbidden' ? 403 : message === 'unauthorized' || message === 'mfa_required' ? 401 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
