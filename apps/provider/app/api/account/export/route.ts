import { NextResponse } from 'next/server';
import { createServiceRole, getSupabaseServer } from '@urban-assist/db/server';
import { exportUserData } from '@urban-assist/domain';
import { writeRateLimit } from '@urban-assist/integrations/redis';
import { getRouteUser } from '@urban-assist/db/route-auth';

export const dynamic = 'force-dynamic';

export async function POST() {
  const db = await getSupabaseServer();
  const { user, denied } = await getRouteUser(db);
  if (!user) return denied;

  // Twin of the customer route (audit #18): heaviest account read — bound export scrapes.
  const { success: rlOk } = await writeRateLimit('account-export').limit(user.id);
  if (!rlOk) return NextResponse.json({ error: 'too_many_requests' }, { status: 429 });

  // Service role, session-validated: a GDPR export must include email, which
  // left the authenticated column grant in #98 (and select('*') fails on a
  // column-granted table). Every query inside is pinned to user.id.
  const data = await exportUserData(createServiceRole(), user.id);
  return new NextResponse(JSON.stringify(data, null, 2), {
    headers: {
      'Content-Type': 'application/json',
      'Content-Disposition': `attachment; filename="urban-assist-data-${user.id}.json"`,
    },
  });
}
