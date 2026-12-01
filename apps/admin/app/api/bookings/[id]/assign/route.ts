import { NextResponse } from 'next/server';
import { z } from 'zod';
import { extractErrorMessage, isUuid, readJson, safeRouteError } from '@urban-assist/utils';
import { appendBookingStatus, sendPush } from '@urban-assist/integrations/firebase';
import { createServiceRole } from '@urban-assist/db/server';
import { emailBookingAssigned } from '@urban-assist/domain/notifications';
import { getAuthErrorStatus, requireAdminPermission } from '../../../../../lib/admin-auth';

import { AssignmentEngine, resolveAssignmentStrategy } from '../../../../../lib/assignment-engine';
import { getRequestContext } from '../../../../../lib/request-context';

const Schema = z.object({
  provider_id: z.string().uuid(),
  reason: z.string().trim().min(3).max(500).optional(),
  generate_otp: z.boolean().optional(),
  strategy: z.enum(['manual_admin', 'ml_recommendation']).default('manual_admin'),
});

export const dynamic = 'force-dynamic';

export async function POST(req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  if (!isUuid(params.id)) return NextResponse.json({ error: 'booking_not_found' }, { status: 404 });
  try {
    const { db, user, roles } = await requireAdminPermission('can_manage_bookings');
    const json = await readJson(req);
    if (!json.ok) return json.response;
    const parsed = Schema.safeParse(json.body);
    if (!parsed.success)
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

    const strategy = resolveAssignmentStrategy(parsed.data.strategy);
    const requestContext = getRequestContext(req);
    const engine = new AssignmentEngine(
      db as any,
      { id: user.id, roles },
      strategy,
      appendBookingStatus,
      (result) =>
        sendPush(db as any, result.provider_id, {
          title: result.action_type === 'REASSIGN_PROVIDER' ? 'Booking reassigned' : 'New booking',
          body: 'Open Urban Assist Provider to review the booking details.',
          data: {
            booking_id: result.booking_id,
            link: `/bookings/${result.booking_id}`,
          },
        }),
    );
    const assigned = await engine.assign({
      bookingId: params.id,
      providerId: parsed.data.provider_id,
      reason: parsed.data.reason,
      generateOtp: parsed.data.generate_otp,
      ipAddress: requestContext.ipAddress,
      userAgent: requestContext.userAgent,
    });

    // Best-effort, after the assignment is committed: a mail problem must not
    // fail an assignment the admin already made. Service-role client because
    // profiles.email is not readable by the authenticated role (20260901091221).
    try {
      await emailBookingAssigned(createServiceRole(), params.id);
    } catch (emailErr) {
      console.error(
        '[admin] assignment email failed',
        emailErr instanceof Error ? emailErr.message : emailErr,
      );
    }

    return NextResponse.json(assigned);
  } catch (error: unknown) {
    const raw = extractErrorMessage(error).trim();
    const status = raw === 'unauthorized'
      ? 401
      : raw === 'mfa_required'
        ? (getAuthErrorStatus(error) ?? 401)
      : raw.includes('forbidden')
        ? 403
        : raw.includes('already') || raw.includes('not_assignable')
          ? 409
          : 400;
    const message = raw.includes('preference_override_reason_required')
      ? 'Override reason required when assigning someone other than the customer’s preferred pro (min 3 characters).'
      : safeRouteError(error, 'assignment_failed');
    if (status >= 500 || message === 'assignment_failed') {
      console.error('[admin/bookings/assign] failed:', error);
    }
    return NextResponse.json({ error: message }, { status });
  }
}
