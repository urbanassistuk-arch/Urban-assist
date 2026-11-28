import { NextResponse } from 'next/server';
import { getSupabaseServer, createServiceRole } from '@urban-assist/db/server';
import { deleteUserAccount } from '@urban-assist/domain';
import { writeRateLimit } from '@urban-assist/integrations/redis';
import { getRouteUser } from '@urban-assist/db/route-auth';

export const dynamic = 'force-dynamic';

export async function POST() {
  const db = await getSupabaseServer();
  const { user, denied } = await getRouteUser(db);
  if (!user) return denied;

  // Twin of the customer route (audit #18): irreversible — bound retry hammers per user.
  const { success: rlOk } = await writeRateLimit('account-delete').limit(user.id);
  if (!rlOk) return NextResponse.json({ error: 'too_many_requests' }, { status: 429 });

  const result = await deleteUserAccount(db, createServiceRole(), user.id);
  if (!result.ok) return NextResponse.json({ error: result.reason }, { status: 409 });
  return NextResponse.json({ ok: true });
}
