// Provider registration — collects UK sole-trader details after phone auth.
// Sets registration_completed=true, which unlocks the dashboard (see (app)/layout.tsx guard).
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getSupabaseServer, createServiceRole } from '@urban-assist/db/server';
import { lookupPostcode } from '@urban-assist/integrations/postcode';
import { writeRateLimit } from '@urban-assist/integrations/redis';
import { rateLimitKey, readJson, UK_POSTCODE_RE } from '@urban-assist/utils';
import { getRouteUser } from '@urban-assist/db/route-auth';

const NINO_RE = /^[A-CEGHJ-PR-TW-Z]{2}\d{6}[A-D]$/i;

function isAtLeast18(iso: string): boolean {
  const dob = new Date(iso);
  if (Number.isNaN(dob.getTime())) return false;
  const cutoff = new Date();
  cutoff.setFullYear(cutoff.getFullYear() - 18);
  return dob <= cutoff;
}

const Schema = z.object({
  // Identity & contact
  full_name: z.string().trim().min(2),
  email: z.string().trim().email(),
  date_of_birth: z
    .string()
    .refine(isAtLeast18, { message: 'You must be at least 18 years old.' }),
  // Business
  business_name: z.string().trim().min(2),
  nino: z.string().trim().regex(NINO_RE, 'Invalid National Insurance number.'),
  utr_number: z
    .string()
    .trim()
    .regex(/^\d{10}$/, 'UTR must be exactly 10 digits.')
    .optional()
    .or(z.literal('').transform(() => undefined)),
  years_experience: z.number().int().min(0).max(60),
  bio: z.string().trim().max(500),
  postcode: z.string().trim().regex(UK_POSTCODE_RE, 'Invalid UK postcode.'),
  travel_radius_miles: z.number().int().min(1).max(50),
  // Bank payout
  bank_account_holder_name: z.string().trim().min(2),
  bank_sort_code: z.string().regex(/^\d{6}$/, 'Sort code must be exactly 6 digits.'),
  bank_account_number: z.string().regex(/^\d{8}$/, 'Account number must be exactly 8 digits.'),
});

export async function POST(req: NextRequest) {
  // Pre-auth key: onboarding writes PII + bank details through the service
  // role, so flood protection must apply before the session check.
  // ponytail: limits where abuse costs money or data; the rest are read-only or admin aal2.
  const { success: rlOk } = await writeRateLimit('register').limit(rateLimitKey(req.headers));
  if (!rlOk) return NextResponse.json({ error: 'too_many_requests' }, { status: 429 });

  const { user, denied } = await getRouteUser(await getSupabaseServer());
  if (!user) return denied;

  // Role eligibility gate. Registration completes onboarding for a profile that
  // was ALREADY created as a provider (handle_new_user assigns the role from OTP
  // metadata); it must never grant the role itself. The DB trigger
  // guard_profile_protected_columns blocks role changes from user JWTs, but this
  // handler writes through the service role, which that trigger deliberately
  // exempts — so without this check a customer session could promote itself.
  const admin = createServiceRole();
  const { data: candidate, error: candidateErr } = await admin
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .maybeSingle();
  if (candidateErr) {
    return NextResponse.json({ error: 'auth_check_failed' }, { status: 503 });
  }
  if (!candidate || candidate.role !== 'provider') {
    return NextResponse.json({ error: 'wrong_app' }, { status: 403 });
  }

  const json = await readJson(req);
  if (!json.ok) return json.response;
  const parsed = Schema.safeParse(json.body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }
  const body = parsed.data;

  // Geocode the operating postcode for the matching engine.
  const loc = await lookupPostcode(body.postcode);
  if (!loc) {
    return NextResponse.json(
      { error: 'Postcode not recognised — check and try again.' },
      { status: 400 },
    );
  }

  const { data: profileUpdated, error: profileErr } = await admin
    .from('profiles')
    .update({
      full_name: body.full_name,
      email: body.email,
      business_name: body.business_name,
      years_experience: body.years_experience,
      bio: body.bio || null,
      travel_radius_miles: body.travel_radius_miles,
      registration_completed: true,
    })
    .eq('id', user.id)
    .eq('role', 'provider')
    .select('id')
    .maybeSingle();
  if (profileErr) {
    console.error('[provider/register] profile update failed:', profileErr.code);
    return NextResponse.json({ error: 'registration_failed' }, { status: 400 });
  }
  if (!profileUpdated) {
    return NextResponse.json({ error: 'wrong_app' }, { status: 403 });
  }

  const { error: sensitiveErr } = await (admin as any)
    .from('provider_sensitive_details')
    .upsert(
      {
        provider_id: user.id,
        nino: body.nino.toUpperCase(),
        utr_number: body.utr_number ?? null,
        bank_account_holder_name: body.bank_account_holder_name,
        bank_sort_code: body.bank_sort_code,
        bank_account_number: body.bank_account_number,
        date_of_birth: body.date_of_birth,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'provider_id' },
    );
  if (sensitiveErr) {
    console.error('[provider/register] sensitive details upsert failed:', sensitiveErr.code);
    return NextResponse.json({ error: 'registration_failed' }, { status: 400 });
  }

  const { error: locErr } = await admin
    .from('provider_location')
    .upsert(
      { provider_id: user.id, lat: loc.lat, lng: loc.lng, updated_at: new Date().toISOString() },
      { onConflict: 'provider_id' },
    );
  if (locErr) {
    console.error('[provider/register] location upsert failed:', locErr.code);
    return NextResponse.json({ error: 'registration_failed' }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}
