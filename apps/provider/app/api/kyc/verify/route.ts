import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServiceRole, getSupabaseServer } from '@urban-assist/db/server';
import { writeRateLimit } from '@urban-assist/integrations/redis';
import { submitProviderDocumentsForReview } from '@urban-assist/domain/providers';
import { getRouteRole } from '@urban-assist/db/route-auth';
import { readJson, safeRouteError } from '@urban-assist/utils';

const Schema = z.object({
  bg_consent: z.boolean(),
});

export async function POST(req: Request) {
  const db = await getSupabaseServer();
  const { user, denied } = await getRouteRole(db, 'provider');
  if (!user) return denied;

  // KYC submissions trigger document review work — bound resubmission floods.
  // ponytail: limits where abuse costs money or data; the rest are read-only or admin aal2.
  const { success: rlOk } = await writeRateLimit('kyc-verify').limit(user.id);
  if (!rlOk) return NextResponse.json({ error: 'too_many_requests' }, { status: 429 });

  const json = await readJson(req);
  if (!json.ok) return json.response;
  const parsed = Schema.safeParse(json.body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  try {
    const admin = createServiceRole();
    const { error } = await admin
      .from('profiles')
      .update({ kyc_status: 'pending', bg_consent: parsed.data.bg_consent })
      .eq('id', user.id);
    if (error) throw error;

    const result = await submitProviderDocumentsForReview(db, admin, user.id);
    return NextResponse.json(result);
  } catch (e: unknown) {
    console.error('[kyc/verify] failed:', e);
    return NextResponse.json({ error: safeRouteError(e, 'verification_failed') }, { status: 400 });
  }
}

