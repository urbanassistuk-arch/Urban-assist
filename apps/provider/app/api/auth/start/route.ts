// Start phone OTP for providers — UK and Indian mobiles, rate-limited via Upstash if configured.
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createServiceRole, getSupabaseServer } from '@urban-assist/db/server';
import { otpIpRateLimit, otpPhoneRateLimit } from '@urban-assist/integrations/redis';
import { getClientIp, normaliseMobile } from '@urban-assist/utils';
import { isProviderRoleAllowed } from '../../../../lib/auth-login';

// Mirrors the customer app's phone schema (customer/api/auth/start): the wire
// shape is `{ phone }` here (no email mode, no referral), validated up front
// so a non-string body cannot reach normaliseMobile.
const Schema = z.object({
  phone: z.string().trim().min(1).max(32),
});

function tooManyAttempts() {
  return NextResponse.json(
    { error: 'Too many attempts — try again in a few minutes.' },
    { status: 429 },
  );
}

export async function POST(req: NextRequest) {
  const parsed = Schema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Enter a valid mobile number (UK starting 07/+447 or India +91).' },
      { status: 400 },
    );
  }
  const phone = normaliseMobile(parsed.data.phone);
  if (!phone) {
    return NextResponse.json(
      { error: 'Enter a valid mobile number (UK starting 07/+447 or India +91).' },
      { status: 400 },
    );
  }

  // Two buckets, mirroring the customer flow: a loose per-IP budget bounds
  // enumeration across many numbers (tolerates CGNAT), and a tight per-number
  // budget bounds SMS cost abuse even when the caller rotates IPs.
  const ip = getClientIp(req.headers);
  if (ip) {
    const { success } = await otpIpRateLimit().limit(`ip:${ip}`);
    if (!success) return tooManyAttempts();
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
    // Code only: the full error can echo the phone number.
    console.error('[auth/start] role_for_phone failed', profileLookupError.code);
    return NextResponse.json({ error: 'auth_check_failed' }, { status: 503 });
  }
  if (!isProviderRoleAllowed(existingRole)) {
    return NextResponse.json({ error: 'wrong_app' }, { status: 403 });
  }

  // Tight per-number budget, checked after validation so mistyping cannot burn the
  // real number's allowance. normaliseMobile already canonicalised to E.164.
  const { success: phoneOk } = await otpPhoneRateLimit().limit(`phone:${phone}`);
  if (!phoneOk) return tooManyAttempts();

  const db = await getSupabaseServer();
  const { error } = await db.auth.signInWithOtp({
    phone,
    options: {
      shouldCreateUser: true,
      // handle_new_user trigger reads this to create the profile with the provider role.
      data: { role: 'provider' },
    },
  });

  // Admin-blocked (PR1): GoTrue refuses the OTP for a banned user.
  if (error?.code === 'user_banned') {
    return NextResponse.json({ error: 'suspended' }, { status: 403 });
  }
  // Opaque like the customer twin (audit #18): GoTrue's raw message differs by account
  // state, which turned this endpoint into a phone-number probe.
  if (error) {
    console.error('[auth/start] provider OTP send failed', error.status);
    return NextResponse.json({ error: 'Could not send a code. Check the number and try again.' }, { status: 400 });
  }
  return NextResponse.json({ ok: true, phone });
}
