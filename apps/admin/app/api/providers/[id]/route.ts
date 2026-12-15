import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { z } from 'zod';

import { getAdminProviderDetail } from '../../../../lib/admin-providers';
import { extractErrorMessage, isUuid, isValidPostcodePattern, readJson, safeRouteError } from '@urban-assist/utils';
import { requireAdminRole } from '../../../../lib/admin-auth';
import { setAuthBan } from '../../../../lib/admin-ban';
import { logAdminAction } from '../../../../lib/admin-audit';
import { MessageSchema, sendAdminNotification } from '../../../../lib/admin-notifications';
import { removeUserDevice, revokeUserSessions, updateUserProfile } from '../../../../lib/admin-users';
import { permissionsFromRoles } from '../../../../lib/admin-policy';
import { getRequestContext } from '../../../../lib/request-context';

export const dynamic = 'force-dynamic';

export async function GET(_req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  if (!isUuid(params.id)) return NextResponse.json({ error: 'provider_not_found' }, { status: 404 });
  try {
    const data = await getAdminProviderDetail(params.id);
    return NextResponse.json(data);
  } catch (e: unknown) {
    const raw = extractErrorMessage(e).trim();
    const status = raw === 'forbidden' ? 403 : raw === 'unauthorized' || raw === 'mfa_required' ? 401 : 404;
    const message = safeRouteError(e, 'provider_load_failed');
    if (message === 'provider_load_failed') console.error('[admin/providers] GET failed:', e);
    return NextResponse.json({ error: message }, { status });
  }
}

const MutationSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('block'), reason: z.string().trim().min(3).max(500) }),
  z.object({ action: z.literal('unblock'), reason: z.string().trim().max(500).optional().default('') }),
  z.object({ action: z.literal('note'), note: z.string().trim().min(1).max(4000) }),
  // Push + in-app message to this provider (PR4). Same roles as a note.
  MessageSchema.extend({ action: z.literal('message') }),
  // PR11: profile edit, sign out everywhere, remove a push device (ops roles).
  z.object({ action: z.literal('profile'), full_name: z.string().trim().min(1).max(120), phone: z.string().trim().max(32).optional() }),
  z.object({ action: z.literal('revoke_sessions'), reason: z.string().trim().max(300).optional().default('') }),
  z.object({ action: z.literal('remove_device'), token: z.string().min(8).max(4096) }),
  z.object({
    action: z.literal('configure'),
    categoryIds: z.array(z.string().uuid()).max(50),
    serviceAreas: z.array(z.object({
      categoryId: z.string().uuid().nullable(),
      postcodePattern: z
        .string()
        .trim()
        .min(2)
        .max(8)
        .refine(
          isValidPostcodePattern,
          'Enter a valid UK postcode area, district, or postcode (e.g. PO1, SO23, SW1A).',
        ),
    })).max(100),
  }),
]);

export async function PATCH(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  if (!isUuid(params.id)) return NextResponse.json({ error: 'provider_not_found' }, { status: 404 });
  try {
    const preliminary = await requireAdminRole(['super_admin', 'ops_admin', 'support_agent']);

    const json = await readJson(req);
    if (!json.ok) return json.response;
    const parsed = MutationSchema.safeParse(json.body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    }

    const body = parsed.data;
    if (
      body.action !== 'note' &&
      body.action !== 'message' &&
      body.action !== 'profile' &&
      body.action !== 'revoke_sessions' &&
      body.action !== 'remove_device' &&
      !permissionsFromRoles(preliminary.roles).can_manage_providers
    ) {
      throw new Error('forbidden');
    }
    const authorization = preliminary;
    const context = getRequestContext(req);
    const db = authorization.db as any;

    if (body.action === 'block' || body.action === 'unblock') {
      const { data, error } = await db.rpc('admin_set_provider_blocked', {
        p_provider_id: params.id,
        p_is_blocked: body.action === 'block',
        p_reason: body.reason,
        p_actor_user_id: authorization.user.id,
        p_ip_address: context.ipAddress,
        p_user_agent: context.userAgent,
      });
      if (error) throw error;
      // The RPC flips the flag and revokes sessions; the auth ban is what stops
      // the next sign-in (PR1). Surface a ban failure instead of reporting success.
      const ban = await setAuthBan(db, params.id, body.action === 'block');
      if (!ban.ok) {
        console.error('[admin/providers] setAuthBan failed:', ban.error);
        return NextResponse.json(
          { error: 'auth_ban_failed', isBlocked: data },
          { status: 502 },
        );
      }
      return NextResponse.json({ isBlocked: data });
    }

    if (body.action === 'profile') {
      const r = await updateUserProfile(db, authorization.user, {
        userId: params.id,
        role: 'provider',
        raw: { full_name: body.full_name, phone: body.phone ?? '' },
        request: req,
      });
      if (!r.ok) {
        const error = safeRouteError(r.error, 'profile_update_failed', { allowProse: true });
        if (error === 'profile_update_failed') console.error('[admin/providers/profile]', r.error);
        return NextResponse.json({ error }, { status: r.status });
      }
      return NextResponse.json({ ok: true });
    }
    if (body.action === 'revoke_sessions') {
      const r = await revokeUserSessions(db, authorization.user, {
        userId: params.id,
        role: 'provider',
        reason: body.reason || 'admin: provider page',
        request: req,
      });
      if (!r.ok) {
        const error = safeRouteError(r.error, 'revoke_sessions_failed');
        if (error === 'revoke_sessions_failed') console.error('[admin/providers/revoke_sessions]', r.error);
        return NextResponse.json({ error }, { status: r.status });
      }
      return NextResponse.json({ ok: true, revoked: r.revoked });
    }
    if (body.action === 'remove_device') {
      const r = await removeUserDevice(db, authorization.user, {
        userId: params.id,
        role: 'provider',
        token: body.token,
        request: req,
      });
      if (!r.ok) {
        const error = safeRouteError(r.error, 'remove_device_failed');
        if (error === 'remove_device_failed') console.error('[admin/providers/remove_device]', r.error);
        return NextResponse.json({ error }, { status: r.status });
      }
      return NextResponse.json({ ok: true });
    }

    if (body.action === 'message') {
      // Aikido 1.11: this route may only message providers, not customers or staff.
      const { data: target } = await db.from('profiles').select('role').eq('id', params.id).maybeSingle();
      if (target?.role !== 'provider') return NextResponse.json({ error: 'not_found' }, { status: 404 });
      const message = { title: body.title, body: body.body, link: body.link };
      const result = await sendAdminNotification(db, params.id, message);
      if (!result.ok) {
        const error = safeRouteError(result.error, 'notification_failed');
        if (error === 'notification_failed') console.error('[admin/providers/message]', result.error);
        return NextResponse.json({ error }, { status: 400 });
      }
      await logAdminAction(db, authorization.user, {
        action: 'NOTIFICATION_SEND',
        entityType: 'provider',
        entityId: params.id,
        context: { notification_id: result.id, title: message.title },
        request: req,
      });
      return NextResponse.json({ notificationId: result.id });
    }

    if (body.action === 'note') {
      const { data, error } = await db.rpc('admin_add_provider_note', {
        p_provider_id: params.id,
        p_note: body.note,
        p_actor_user_id: authorization.user.id,
        p_ip_address: context.ipAddress,
        p_user_agent: context.userAgent,
      });
      if (error) throw error;
      return NextResponse.json({ noteId: data });
    }

    const { data, error } = await db.rpc('admin_configure_provider', {
      p_provider_id: params.id,
      p_category_ids: body.categoryIds,
      p_service_areas: body.serviceAreas.map((area) => ({
        category_id: area.categoryId,
        postcode_pattern: area.postcodePattern,
      })),
      p_actor_user_id: authorization.user.id,
      p_ip_address: context.ipAddress,
      p_user_agent: context.userAgent,
    });
    if (error) throw error;
    return NextResponse.json(data);
  } catch (error: unknown) {
    const raw = extractErrorMessage(error).trim();
    const status = raw === 'forbidden' ? 403 : raw === 'unauthorized' || raw === 'mfa_required' ? 401 : 400;
    const message = safeRouteError(error, 'provider_update_failed');
    if (message === 'provider_update_failed') console.error('[admin/providers] PATCH failed:', error);
    return NextResponse.json({ error: message }, { status });
  }
}
