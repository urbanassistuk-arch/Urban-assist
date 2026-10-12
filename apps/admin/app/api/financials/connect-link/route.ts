import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createPayoutOnboardingLink } from '@urban-assist/integrations/stripe';
import { requireAdminPermission } from '../../../../lib/admin-auth';
import { logAdminAction } from '../../../../lib/admin-audit';
import { providerAppUrl } from '@urban-assist/utils';

export const dynamic = 'force-dynamic';

const Schema = z.object({
  providerId: z.string().uuid(),
});

export async function POST(req: Request) {
  try {
    const { db, user } = await requireAdminPermission('can_manage_payments');
    const parsed = Schema.safeParse(await req.json());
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
    const message = error instanceof Error ? error.message : 'internal_server_error';
    const status =
      message === 'unauthorized' || message === 'mfa_required'
        ? 401
        : message === 'forbidden'
          ? 403
          : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
