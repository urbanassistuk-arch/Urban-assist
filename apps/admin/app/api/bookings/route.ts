import type { NextRequest} from 'next/server';
import { NextResponse } from 'next/server';
import { getSupabaseServer } from '@urban-assist/db/server';
import { pageParams } from '@urban-assist/utils';
import { listBookings } from '@urban-assist/domain';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const db = await getSupabaseServer();
    const { limit, offset } = pageParams(new URL(req.url).searchParams);
    const result = await listBookings(db, limit, offset);
    return NextResponse.json(result);
  } catch (e: any) {
    const status = e.message === 'forbidden' ? 403 : e.message === 'unauthorized' || e.message === 'mfa_required' ? 401 : 400;
    return NextResponse.json({ error: e.message }, { status });
  }
}
