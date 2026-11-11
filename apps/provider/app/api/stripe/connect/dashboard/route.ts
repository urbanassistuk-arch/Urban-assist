import { type NextRequest, NextResponse } from 'next/server';
import { createServiceRole, getSupabaseServer } from '@urban-assist/db/server';
import { createDashboardLoginLink, createPayoutOnboardingLink } from '@urban-assist/integrations/stripe';

export async function POST(req: NextRequest) {
  const { data: { user } } = await (await getSupabaseServer()).auth.getUser();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  try {
    const result = await createDashboardLoginLink(await getSupabaseServer(), user.id);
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
