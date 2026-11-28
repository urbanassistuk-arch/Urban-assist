import { NextResponse } from 'next/server';
import { createServiceRole, getSupabaseServer } from '@urban-assist/db/server';
import { writeRateLimit } from '@urban-assist/integrations/redis';
import { exportUserData } from '@urban-assist/domain';
import { getRouteUser } from '@urban-assist/db/route-auth';

export const dynamic = 'force-dynamic';

export async function POST() {
  const db = await getSupabaseServer();
  const { user, denied } = await getRouteUser(db);
  if (!user) return denied;

  // Full-data export is the heaviest read on the account surface — bound
  // per-user export scrapes.
  // ponytail: limits where abuse costs money or data; the rest are read-only or admin aal2.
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
