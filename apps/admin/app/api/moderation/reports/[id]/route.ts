import { NextResponse } from 'next/server';
import { z } from 'zod';
import { isUuid } from '@urban-assist/utils';
import { getAuthErrorStatus, requireAdminPermission } from '../../../../../lib/admin-auth';
import { REPORT_OUTCOMES, resolveUserReport } from '../../../../../lib/admin-moderation';

export const dynamic = 'force-dynamic';

const Schema = z.object({
  outcome: z.enum(REPORT_OUTCOMES),
  resolution: z.string().trim().min(3).max(1000),
});

// Close a user report (PR9). Hiding the reported review or opening a ticket
// are separate calls the moderation page makes first; this records the verdict.
export async function POST(req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  if (!isUuid(params.id)) return NextResponse.json({ error: 'report_not_found' }, { status: 404 });
  try {
    const { db, user } = await requireAdminPermission('can_manage_users');
    const parsed = Schema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    const r = await resolveUserReport(db, user, {
      reportId: params.id,
      outcome: parsed.data.outcome,
      resolution: parsed.data.resolution,
      request: req,
    });
    if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status });
    return NextResponse.json({ ok: true });
  } catch (error: any) {
    const status = getAuthErrorStatus(error) ?? 500;
    return NextResponse.json({ error: error?.message ?? 'resolve_failed' }, { status });
  }
}
