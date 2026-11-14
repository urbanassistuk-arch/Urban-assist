import { NextResponse } from 'next/server';
import { getSupabaseServer, createServiceRole } from '@urban-assist/db/server';
import { deleteUserAccount } from '@urban-assist/domain';
import { writeRateLimit } from '@urban-assist/integrations/redis';

export const dynamic = 'force-dynamic';

export async function POST() {
  const db = await getSupabaseServer();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  // Twin of the customer route (audit #18): irreversible — bound retry hammers per user.
  const { success: rlOk } = await writeRateLimit('account-delete').limit(user.id);
  if (!rlOk) return NextResponse.json({ error: 'too_many_requests' }, { status: 429 });

  const result = await deleteUserAccount(db, createServiceRole(), user.id);
  if (!result.ok) return NextResponse.json({ error: result.reason }, { status: 409 });
  return NextResponse.json({ ok: true });
}
