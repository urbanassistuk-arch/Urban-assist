import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServiceRole, getSupabaseServer } from '@urban-assist/db/server';
import { releaseProviderEarnings } from '@urban-assist/integrations/stripe';
import { userFacingError } from '@urban-assist/utils';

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
  const { data: { user } } = await db.auth.getUser();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  try {
    Schema.parse(await req.json().catch(() => ({})));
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

