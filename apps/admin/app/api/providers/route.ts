import type { NextRequest} from 'next/server';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSupabaseServer } from '@urban-assist/db/server';
import { pageParams } from '@urban-assist/utils';
import { listProviders } from '@urban-assist/domain';

export const dynamic = 'force-dynamic';

const QuerySchema = z.object({
  kyc_status: z.enum(['pending', 'approved', 'rejected']).optional(),
});

export async function GET(req: NextRequest) {
  try {
    const db = await getSupabaseServer();
    const searchParams = new URL(req.url).searchParams;
    const { limit, offset } = pageParams(searchParams);
    const parsed = QuerySchema.safeParse({ kyc_status: searchParams.get('kyc_status') ?? undefined });
    if (!parsed.success) return NextResponse.json({ error: 'invalid_kyc_status' }, { status: 400 });
    const result = await listProviders(db, limit, offset, parsed.data.kyc_status);
    return NextResponse.json(result);
  } catch (e: any) {
    const status = e.message === 'forbidden' ? 403 : e.message === 'unauthorized' || e.message === 'mfa_required' ? 401 : 400;
    return NextResponse.json({ error: e.message }, { status });
  }
}
