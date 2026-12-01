import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServiceRole, getSupabaseServer } from '@urban-assist/db/server';
import { releaseProviderEarnings } from '@urban-assist/integrations/stripe';
import { payoutRateLimit, rateLimited } from '@urban-assist/integrations/redis';
import { readOptionalJson, userFacingError } from '@urban-assist/utils';
import { getRouteRole } from '@urban-assist/db/route-auth';

// Release amounts are derived from completed bookings and settled payments.
// A legacy amountPence value in the request body is parsed (so malformed
// bodies are visible) and intentionally ignored.
const Schema = z
  .object({
    amountPence: z.coerce.number().int().min(0).optional(),
  })
  .catch({});

export async function POST(req: NextRequest) {
  const db = await getSupabaseServer();
  const { user, denied } = await getRouteRole(db, 'provider');
  if (!user) return denied;

  const rlRes = await payoutRateLimit().limit(user.id);
  if (!rlRes.success) return rateLimited(rlRes, 'too_many_requests', 3600);

  const json = await readOptionalJson(req);
  if (!json.ok) return json.response;

  try {
    Schema.parse(json.body);
    const result = await releaseProviderEarnings(createServiceRole(), user.id);
    return NextResponse.json(result);
  } catch (error: unknown) {
    // Our own guard copy ("Connect onboarding incomplete…") is safe; Stripe/DB text is not.
    console.error('[stripe-payout] release failed:', error);
    return NextResponse.json(
      { error: userFacingError(error, 'We could not send your withdrawal right now. Please try again later or contact support.') },
      { status: 400 },
    );
  }
}

