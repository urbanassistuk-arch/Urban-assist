import { NextResponse } from 'next/server';
import { createServiceRole, getSupabaseServer } from '@urban-assist/db/server';
import { listPendingKyc } from '@urban-assist/domain/admin';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const db = await getSupabaseServer();
    const data = await listPendingKyc(db, createServiceRole());
    return NextResponse.json(data);
  } catch (e: any) {
    const status = e.message === 'forbidden' ? 403 : e.message === 'unauthorized' || e.message === 'mfa_required' ? 401 : 400;
    return NextResponse.json({ error: e.message }, { status });
  }
}
