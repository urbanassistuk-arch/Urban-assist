import { NextResponse } from 'next/server';
import { lookupPostcode } from '@urban-assist/integrations/postcode';
import { getSupabaseServer } from '@urban-assist/db/server';

export async function GET(_req: Request, props: { params: Promise<{ code: string }> }) {
  const params = await props.params;
  const result = await lookupPostcode(params.code);
  if (!result) return NextResponse.json({ error: 'invalid_postcode' }, { status: 404 });
  // Coverage against the provider footprint: one indexed query, no cache (the
  // app uses this API nowhere hot). Fail-open — a coverage outage must not
  // block the funnel when the gate is off.
  let covered = false;
  try {
    const db = await getSupabaseServer();
    const { data } = await db.rpc('is_postcode_covered', { p_postcode: result.postcode });
    covered = data === true;
  } catch {
    covered = false;
  }
  return NextResponse.json({ ...result, covered });
}
