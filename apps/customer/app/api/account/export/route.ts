import { NextResponse } from 'next/server';
import { createServiceRole, getSupabaseServer } from '@urban-assist/db/server';
import { accountExportRateLimit, rateLimited } from '@urban-assist/integrations/redis';
import { exportUserData } from '@urban-assist/domain';
import { getRouteUser } from '@urban-assist/db/route-auth';

export const dynamic = 'force-dynamic';

export async function POST() {
  const db = await getSupabaseServer();
  const { user, denied } = await getRouteUser(db);
  if (!user) return denied;

  // Full-data export is the heaviest read on the account surface — 3 per hour per user.
  const rlRes = await accountExportRateLimit().limit(user.id);
  if (!rlRes.success) return rateLimited(rlRes, 'too_many_requests', 3600);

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
