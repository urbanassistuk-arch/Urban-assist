import { NextResponse } from 'next/server';
import { z } from 'zod';
import { isUuid, readJson, safeRouteError } from '@urban-assist/utils';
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
    const json = await readJson(req);
    if (!json.ok) return json.response;
    const parsed = Schema.safeParse(json.body);
    if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    const r = await resolveUserReport(db, user, {
      reportId: params.id,
      outcome: parsed.data.outcome,
      resolution: parsed.data.resolution,
      request: req,
    });
    if (!r.ok) {
      const error = safeRouteError(r.error, 'report_resolution_failed');
      if (error === 'report_resolution_failed') console.error('[admin/moderation/reports]', r.error);
      return NextResponse.json({ error }, { status: r.status });
    }
    return NextResponse.json({ ok: true });
  } catch (error: unknown) {
    const status = getAuthErrorStatus(error) ?? 500;
    if (status === 500) console.error('[admin/moderation/reports] failed:', error);
    return NextResponse.json({ error: safeRouteError(error, 'resolve_failed') }, { status });
  }
}
