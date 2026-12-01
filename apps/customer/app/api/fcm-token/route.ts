import type { NextRequest} from 'next/server';
import { NextResponse } from 'next/server';
import { getSupabaseServer } from '@urban-assist/db/server';
import { writeRateLimit } from '@urban-assist/integrations/redis';
import { registerToken } from '@urban-assist/integrations/firebase';
import { z } from 'zod';
import { getRouteUser } from '@urban-assist/db/route-auth';
import { readJson } from '@urban-assist/utils';

const Schema = z.object({
  token: z.string().trim().min(1).max(4096),
  device: z.string().trim().max(100).optional(),
});

export async function POST(req: NextRequest) {
  const db = await getSupabaseServer();
  const { user, denied } = await getRouteUser(db);
  if (!user) return denied;
  // Push-token registration fans out to FCM — bound per-user rewrite floods.
  // ponytail: limits where abuse costs money or data; the rest are read-only or admin aal2.
  const { success: rlOk } = await writeRateLimit('fcm-token').limit(user.id);
  if (!rlOk) return NextResponse.json({ error: 'too_many_requests' }, { status: 429 });
  const json = await readJson(req);
  if (!json.ok) return json.response;
  const parsed = Schema.safeParse(json.body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid_fcm_token' }, { status: 400 });
  }
  const { token, device } = parsed.data;
  await registerToken(db as any, user.id, token, device);
  return NextResponse.json({ ok: true });
}

