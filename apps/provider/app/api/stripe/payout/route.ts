import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServiceRole, getSupabaseServer } from '@urban-assist/db/server';
import { releaseProviderEarnings } from '@urban-assist/integrations/stripe';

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
    const message = error instanceof Error ? error.message : 'failed_to_payout';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

