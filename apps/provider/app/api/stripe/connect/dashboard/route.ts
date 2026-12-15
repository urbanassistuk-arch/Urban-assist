import { type NextRequest, NextResponse } from 'next/server';
import { createServiceRole, getSupabaseServer } from '@urban-assist/db/server';
import { createDashboardLoginLink, createPayoutOnboardingLink } from '@urban-assist/integrations/stripe';
import { rateLimited, stripeConnectRateLimit } from '@urban-assist/integrations/redis';
import { getRouteRole } from '@urban-assist/db/route-auth';

export async function POST(req: NextRequest) {
  const db = await getSupabaseServer();
  const { user, denied } = await getRouteRole(db, 'provider');
  if (!user) return denied;

  const rlRes = await stripeConnectRateLimit().limit(user.id);
  if (!rlRes.success) return rateLimited(rlRes);

  try {
    const result = await createDashboardLoginLink(createServiceRole(), user.id);
    return NextResponse.json(result);
  } catch (loginErr: unknown) {
    // Stripe only issues a dashboard login link once onboarding is complete, and
    // not at all if the saved account no longer exists. In both cases the way to
    // change bank details is (re)onboarding, so send the provider there instead.
    console.warn('[stripe-connect] dashboard link failed, falling back to onboarding:', loginErr);
    try {
      const returnUrl = new URL('/earnings', req.nextUrl.origin).toString();
      const result = await createPayoutOnboardingLink(createServiceRole(), user.id, returnUrl);
      return NextResponse.json(result);
    } catch (e: unknown) {
      // Stripe's text ("Expired API Key provided: sk_test_…") is ops detail, not provider copy.
      console.error('[stripe-connect] onboarding fallback failed:', e);
      return NextResponse.json(
        { error: 'We could not open your bank details right now. Please try again later or contact support.' },
        { status: 502 },
      );
    }
  }
}
