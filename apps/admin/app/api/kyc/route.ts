import { NextResponse } from 'next/server';
import { createServiceRole, getSupabaseServer } from '@urban-assist/db/server';
import { listPendingKyc } from '@urban-assist/domain/admin';
import { extractErrorMessage, safeRouteError } from '@urban-assist/utils';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const db = await getSupabaseServer();
    const data = await listPendingKyc(db, createServiceRole());
    return NextResponse.json(data);
  } catch (e: unknown) {
    const raw = extractErrorMessage(e).trim();
    const status = raw === 'forbidden' ? 403 : raw === 'unauthorized' || raw === 'mfa_required' ? 401 : 400;
    const message = safeRouteError(e, 'kyc_load_failed');
    if (message === 'kyc_load_failed') console.error('[admin/kyc] GET failed:', e);
    return NextResponse.json({ error: message }, { status });
  }
}
