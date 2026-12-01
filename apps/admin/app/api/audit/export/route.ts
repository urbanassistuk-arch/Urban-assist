import { NextResponse } from 'next/server';
import { z } from 'zod';
import { safeRouteError } from '@urban-assist/utils';
import { adminExportRateLimit, rateLimited } from '@urban-assist/integrations/redis';
import { getAuthErrorStatus, requireAdminRole } from '../../../../lib/admin-auth';
import { logAdminAction } from '../../../../lib/admin-audit';
import { ROLES_BY_PERMISSION } from '../../../../lib/admin-policy';
import { csvResponse, fetchAllRows } from '../../../../lib/csv-export';

export const dynamic = 'force-dynamic';

const DateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const UuidSchema = z.string().uuid();

export async function GET(request: Request) {
  try {
    const { db, user } = await requireAdminRole(ROLES_BY_PERMISSION.can_view_audit_log);
    const rlRes = await adminExportRateLimit().limit(user.id);
    if (!rlRes.success) return rateLimited(rlRes);
    const params = new URL(request.url).searchParams;
    const value = (key: string) => params.get(key)?.trim() || null;

    // Dates feed `from + 'T00:00:00'` string-concat into the RPC: reject
    // anything that is not a bare YYYY-MM-DD before it gets there.
    for (const key of ['from', 'to'] as const) {
      const v = value(key);
      if (v !== null && !DateSchema.safeParse(v).success) {
        return NextResponse.json({ error: `invalid_${key}` }, { status: 400 });
      }
    }
    for (const key of ['actor', 'entity_id'] as const) {
      const v = value(key);
      if (v !== null && !UuidSchema.safeParse(v).success) {
        return NextResponse.json({ error: `invalid_${key}` }, { status: 400 });
      }
    }

    const filters = {
      action_type: value('action_type'),
      entity_type: value('entity_type'),
      entity_id: value('entity_id'),
      actor: value('actor'),
      from: value('from'),
      to: value('to'),
    };
    // Paged through the RPC's own limit/offset: a set-returning RPC is capped at
    // PostgREST max_rows too, so p_limit 10_000 used to come back as 1000 (audit #8).
    const rows = await fetchAllRows((from, to) =>
      (db as any).rpc('get_admin_action_logs', {
        p_actor_user_id: user.id,
        p_action_type: filters.action_type,
        p_entity_type: filters.entity_type,
        p_entity_id: filters.entity_id,
        p_actor_filter: filters.actor,
        p_from: filters.from ? filters.from + 'T00:00:00' : null,
        p_to: filters.to ? filters.to + 'T23:59:59.999' : null,
        p_limit: to - from + 1,
        p_offset: from,
      }),
    );

    const csvRows = [
      ['created_at', 'actor_user_id', 'actor_role', 'action_type', 'entity_type', 'entity_id', 'context'],
      ...(rows ?? []).map((r: any) => [
        r.created_at,
        r.actor_user_id,
        r.actor_role_code,
        r.action_type,
        r.entity_type,
        r.entity_id,
        JSON.stringify(r.context ?? {}),
      ]),
    ];
    await logAdminAction(db, user, {
      action: 'EXPORT_AUDIT_CSV',
      entityType: 'audit_log',
      context: { filters, row_count: rows?.length ?? 0 },
      request,
    });

    return csvResponse('audit-log.csv', csvRows);
  } catch (error: unknown) {
    const status = getAuthErrorStatus(error) ?? 403;
    const message = safeRouteError(error, 'export_failed');
    if (message === 'export_failed') console.error('[admin/audit/export] failed:', error);
    return NextResponse.json({ error: message }, { status });
  }
}
