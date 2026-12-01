import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createPayoutOnboardingLink } from '@urban-assist/integrations/stripe';
import { adminActionRateLimit, rateLimited } from '@urban-assist/integrations/redis';
import { requireAdminPermission } from '../../../../lib/admin-auth';
import { logAdminAction } from '../../../../lib/admin-audit';
import { extractErrorMessage, providerAppUrl, readJson, safeRouteError } from '@urban-assist/utils';

export const dynamic = 'force-dynamic';

const Schema = z.object({
  providerId: z.string().uuid(),
});

export async function POST(req: Request) {
  try {
    const { db, user } = await requireAdminPermission('can_manage_payments');
    const rlRes = await adminActionRateLimit('connect-link', 20, '15 m').limit(user.id);
    if (!rlRes.success) return rateLimited(rlRes);
    const json = await readJson(req);
    if (!json.ok) return json.response;
    const parsed = Schema.safeParse(json.body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    }

    const providerOrigin = providerAppUrl();
    const returnUrl = `${providerOrigin}/earnings`;

    const result = await createPayoutOnboardingLink(db, parsed.data.providerId, returnUrl);

    await logAdminAction(db, user, {
      action: 'CONNECT_ONBOARD_LINK',
      entityType: 'provider',
      entityId: parsed.data.providerId,
      context: { expires_at: result.expires_at },
      request: req,
    });

    return NextResponse.json({ success: true, ...result });
  } catch (error: unknown) {
    const raw = extractErrorMessage(error).trim();
    const status =
      raw === 'unauthorized' || raw === 'mfa_required'
        ? 401
        : raw === 'forbidden'
          ? 403
          : 500;
    if (status === 500) console.error('[admin/financials/connect-link] failed:', error);
    return NextResponse.json({ error: safeRouteError(error, 'internal_server_error') }, { status });
  }
}
