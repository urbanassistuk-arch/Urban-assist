// Start phone OTP for providers — UK and Indian mobiles, rate-limited via Upstash if configured.
import { NextRequest, NextResponse } from 'next/server';
import { createServiceRole, getSupabaseServer } from '@urban-assist/db/server';
import { otpRateLimit } from '@urban-assist/integrations/redis';
import { normaliseMobile } from '@urban-assist/utils';
import { isProviderRoleAllowed } from '../../../../lib/auth-login';

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const phone = normaliseMobile(typeof body?.phone === 'string' ? body.phone : '');
  if (!phone) {
    return NextResponse.json(
      { error: 'Enter a valid mobile number (UK starting 07/+447 or India +91).' },
      { status: 400 },
    );
  }

  // Rate limit per phone number (falls back to IP if limiter keys need it).
  const limiter = otpRateLimit();
  if (limiter) {
    const { success } = await limiter.limit(phone);
    if (!success) {
      return NextResponse.json(
        { error: 'Too many attempts — try again in a few minutes.' },
        { status: 429 },
      );
    }
  }

  // Mirror of the customer app's pre-OTP gate: a number that already belongs to a
  // customer account must not be able to pull provider OTPs, otherwise the login
  // flow routes the session into onboarding and /api/register would be the only
  // line of defence. role_for_phone reads auth.users.phone (digits-only) and is
  // service-role only; null means no account yet, which is the self-service
  // signup path (handle_new_user assigns the provider role from OTP metadata).
  const admin = createServiceRole();
  const { data: existingRole, error: profileLookupError } = await (admin as any).rpc(
    'role_for_phone',
    { p_phone: phone },
  );
  if (profileLookupError) {
    console.error('[auth/start] role_for_phone failed', profileLookupError.message);
    return NextResponse.json({ error: 'auth_check_failed' }, { status: 503 });
  }
  if (!isProviderRoleAllowed(existingRole)) {
    return NextResponse.json({ error: 'wrong_app' }, { status: 403 });
  }

  const db = await getSupabaseServer();
  const { error } = await db.auth.signInWithOtp({
    phone,
    options: {
      shouldCreateUser: true,
      // handle_new_user trigger reads this to create the profile with the provider role.
      data: { role: 'provider' },
    },
  });

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true, phone });
}
