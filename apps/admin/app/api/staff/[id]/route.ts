import { NextResponse } from 'next/server';
import { z } from 'zod';
import { isUuid, readJson, safeRouteError } from '@urban-assist/utils';
import { adminActionRateLimit, rateLimited } from '@urban-assist/integrations/redis';
import { getAuthErrorStatus, requireAdminPermission } from '../../../../lib/admin-auth';
import { deactivateAdmin, generateAdminResetLink, resetAdminMfa } from '../../../../lib/admin-staff';

export const dynamic = 'force-dynamic';

// Admin account lifecycle (PR14). can_manage_admins = super_admin only, aal2.
//   DELETE          → deactivate (roles stripped, profile demoted, sessions ended, auth banned)
//   POST {action}   → 'reset_link' (one-time set-password link) | 'reset_mfa' (drop TOTP factors)
const ActionSchema = z.object({ action: z.enum(['reset_link', 'reset_mfa']) });

export async function DELETE(req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  if (!isUuid(params.id)) return NextResponse.json({ error: 'admin_not_found' }, { status: 404 });
  try {
    const { db, user } = await requireAdminPermission('can_manage_admins');
    const rlRes = await adminActionRateLimit('staff-write', 20, '15 m').limit(user.id);
    if (!rlRes.success) return rateLimited(rlRes);
    const r = await deactivateAdmin(db, user, { targetId: params.id, request: req });
    if (!r.ok) return NextResponse.json({ error: safeRouteError(r.error, 'deactivate_failed') }, { status: r.status });
    return NextResponse.json({ ok: true, revoked: r.revoked });
  } catch (error: unknown) {
    const status = getAuthErrorStatus(error) ?? 500;
    if (status === 500) console.error('[admin/staff/id] DELETE failed:', error);
    return NextResponse.json({ error: safeRouteError(error, 'deactivate_failed') }, { status });
  }
}

export async function POST(req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  if (!isUuid(params.id)) return NextResponse.json({ error: 'admin_not_found' }, { status: 404 });
  try {
    const { db, user } = await requireAdminPermission('can_manage_admins');
    const rlRes = await adminActionRateLimit('staff-write', 20, '15 m').limit(user.id);
    if (!rlRes.success) return rateLimited(rlRes);
    const json = await readJson(req);
    if (!json.ok) return json.response;
    const parsed = ActionSchema.safeParse(json.body);
    if (!parsed.success) return NextResponse.json({ error: 'invalid_action' }, { status: 400 });
    if (parsed.data.action === 'reset_link') {
      const r = await generateAdminResetLink(db, user, { targetId: params.id, purpose: 'reset', request: req });
      if (!r.ok) return NextResponse.json({ error: safeRouteError(r.error, 'link_generation_failed') }, { status: r.status });
      return NextResponse.json({ ok: true, link: r.link, email: r.email });
    }
    const r = await resetAdminMfa(db, user, { targetId: params.id, request: req });
    if (!r.ok) return NextResponse.json({ error: safeRouteError(r.error, 'mfa_reset_failed') }, { status: r.status });
    return NextResponse.json({ ok: true, removed: r.removed });
  } catch (error: unknown) {
    const status = getAuthErrorStatus(error) ?? 500;
    if (status === 500) console.error('[admin/staff/id] POST failed:', error);
    return NextResponse.json({ error: safeRouteError(error, 'action_failed') }, { status });
  }
}
