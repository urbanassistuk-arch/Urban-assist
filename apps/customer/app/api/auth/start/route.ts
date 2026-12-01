// Start OTP — rate-limited via Upstash if configured.
import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { createServiceRole, getSupabaseServer } from '@urban-assist/db/server';
import {
  otpIpRateLimit,
  otpPhoneDailyRateLimit,
  otpPhoneRateLimit,
  rateLimited,
} from '@urban-assist/integrations/redis';
import { getClientIp, inPhoneE164, normaliseMobile, readJson, ukPhoneE164 } from '@urban-assist/utils';
import { z } from 'zod';
import { isCustomerRoleAllowed } from '../../../../lib/auth-login';

const TOO_MANY_ATTEMPTS = 'Too many attempts — try again in a few minutes.';

export async function POST(req: NextRequest) {
  // Keyed on trusted proxy headers only. This was the raw X-Forwarded-For header, which a
  // client sets freely, so a different value per request meant a different Redis bucket and
  // the cap did nothing: unmetered SMS spend and phone enumeration.
  //
  // 30 per 15 minutes, not 5: this bucket has to tolerate a real person mistyping their
  // number and carrier CGNAT, where thousands of mobile subscribers share one egress address.
  // Per-number cost abuse is bounded by the phone bucket further down instead.
  // Only applied when a trusted IP is actually available. rateLimitKey's shared-bucket
  // fallback is right for telemetry but wrong here: if the platform headers were ever absent
  // in production, every signup in the world would contend for one allowance and the flow
  // would break for everyone. Cost abuse is bounded by the per-number bucket below, which
  // always applies, so skipping this one degrades enumeration protection rather than
  // availability.
  const ip = getClientIp(req.headers);
  if (ip) {
    const ipLimiter = otpIpRateLimit();
    const ipRes = await ipLimiter.limit(`ip:${ip}`);
    if (!ipRes.success) return rateLimited(ipRes, TOO_MANY_ATTEMPTS);
  }

  const json = await readJson(req);
  if (!json.ok) return json.response;
  const payload =
    typeof json.body === 'object' && json.body !== null && !Array.isArray(json.body)
      ? (json.body as Record<string, unknown>)
      : {};
  const { mode, value, referralCode: rawReferralCode } = payload;
  const referralResult = z.string().trim().max(32).optional().safeParse(rawReferralCode);
  if (!referralResult.success) {
    return NextResponse.json({ error: 'Invalid referral code' }, { status: 400 });
  }
  const referralCode = referralResult.data || undefined;
  if (typeof value !== 'string' || !value) {
    return NextResponse.json({ error: 'Missing value' }, { status: 400 });
  }

  // STRICTLY phone-only authentication
  if (mode !== 'phone') {
    return NextResponse.json({ error: 'Only phone verification is supported.' }, { status: 400 });
  }

  const phone = normaliseMobile(value);
  const isUK = phone !== null && ukPhoneE164.safeParse(phone).success;
  const isIndia = phone !== null && inPhoneE164.safeParse(phone).success;

  if (!isUK && !isIndia) {
    return NextResponse.json(
      {
        error: 'We only support registration with valid UK (+44) or Indian (+91) mobile numbers at this time.',
      },
      { status: 400 },
    );
  }

  // Keyed on the target E.164 number and checked before role_for_phone so a bombed number
  // is rejected at Redis and never touches Postgres or Twilio. Checked after validation so
  // mistyped numbers cannot burn a real number's allowance.
  const phoneKey = `phone:${phone}`;
  const phoneRes = await otpPhoneRateLimit().limit(phoneKey);
  if (!phoneRes.success) return rateLimited(phoneRes, TOO_MANY_ATTEMPTS);

  const dailyRes = await otpPhoneDailyRateLimit().limit(phoneKey);
  if (!dailyRes.success) return rateLimited(dailyRes, TOO_MANY_ATTEMPTS, 86_400);

  // Role lives against auth.users.phone (digits-only), not profiles.phone —
  // profile phones drift in format AND value, so an .eq() there misses accounts.
  const admin = createServiceRole();
  const { data: existingRole, error: profileLookupError } = await (admin as any).rpc(
    'role_for_phone',
    { p_phone: phone! },
  );

  if (profileLookupError) {
    // Silent 503 here made a dead Supabase project look like a generic sign-in failure.
    // Code only: the full error can echo the phone number.
    console.error('[auth/start] role_for_phone failed', profileLookupError.code);
    return NextResponse.json({ error: 'auth_check_failed' }, { status: 503 });
  }

  if (!isCustomerRoleAllowed(existingRole)) {
    return NextResponse.json({ error: 'wrong_app' }, { status: 403 });
  }

  const db = await getSupabaseServer();
  const { error } = await db.auth.signInWithOtp({
    phone: phone!,
    options: {
      shouldCreateUser: true,
      data: referralCode ? { referral_code: referralCode } : undefined,
    },
  });

  // A banned (admin-blocked, PR1) account gets a named reason; everything else
  // stays opaque so the response cannot be used to probe numbers.
  if (error?.code === 'user_banned') {
    return NextResponse.json({ error: 'suspended' }, { status: 403 });
  }
  if (error) return NextResponse.json({ error: 'otp_send_failed' }, { status: 400 });
  return NextResponse.json({ ok: true });
}
