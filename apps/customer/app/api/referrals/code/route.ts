import { NextResponse } from 'next/server';
import { getSupabaseServer } from '@urban-assist/db/server';
import { getOrCreateReferralCode } from '../../../../lib/referrals';
import { getRouteRole } from '@urban-assist/db/route-auth';

export const dynamic = 'force-dynamic';

// Get-or-create the caller's referral code. The referrals table is
// SELECT-only under RLS, so creation runs with the service role.
export async function POST() {
  const db = await getSupabaseServer();
  const { user, denied } = await getRouteRole(db, 'customer');
  if (!user) return denied;

  try {
    return NextResponse.json({ code: await getOrCreateReferralCode(user.id) });
  } catch {
    return NextResponse.json({ error: 'could_not_create_code' }, { status: 500 });
  }
}
