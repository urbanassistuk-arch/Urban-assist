import { NextResponse } from 'next/server';
import { getSupabaseServer } from '@urban-assist/db/server';
import { createFirebaseCustomToken } from '@urban-assist/integrations/firebase';
import { getRouteUser } from '@urban-assist/db/route-auth';
import { safeRouteError } from '@urban-assist/utils';

export const dynamic = 'force-dynamic';

export async function POST() {
  const { user, denied } = await getRouteUser(await getSupabaseServer());
  if (!user) return denied;

  try {
    return NextResponse.json({ token: await createFirebaseCustomToken(user.id) });
  } catch (error: unknown) {
    console.error('[provider/firebase/token] failed:', error);
    return NextResponse.json({ error: safeRouteError(error, 'firebase_token_failed') }, { status: 503 });
  }
}
