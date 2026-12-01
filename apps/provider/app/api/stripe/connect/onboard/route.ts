import { type NextRequest, NextResponse } from 'next/server';
import { getSupabaseServer, createServiceRole } from '@urban-assist/db/server';
import { createPayoutOnboardingLink } from '@urban-assist/integrations/stripe';
import { rateLimited, stripeConnectRateLimit } from '@urban-assist/integrations/redis';
import { getRouteRole } from '@urban-assist/db/route-auth';

export async function POST(req: NextRequest) {
  const db = await getSupabaseServer();
  const { user, denied } = await getRouteRole(db, 'provider');
  if (!user) return denied;

  const rlRes = await stripeConnectRateLimit().limit(user.id);
  if (!rlRes.success) return rateLimited(rlRes);

  const returnUrl = new URL('/earnings', req.nextUrl.origin).toString();

  try {
    // createPayoutOnboardingLink writes profiles.stripe_account_id, which migration
    // 202608020001 removed from the authenticated grant. Scoped to the caller's own id.
    const result = await createPayoutOnboardingLink(createServiceRole(), user.id, returnUrl);
    return NextResponse.json(result);
  } catch (e: unknown) {
    console.error('[stripe-connect] onboarding link failed:', e);
    return NextResponse.json(
      { error: 'We could not start payout setup right now. Please try again later or contact support.' },
      { status: 502 },
    );
  }
}

