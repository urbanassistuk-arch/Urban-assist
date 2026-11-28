import { NextResponse } from 'next/server';
import { getSupabaseServer } from '@urban-assist/db/server';
import { createFirebaseCustomToken } from '@urban-assist/integrations/firebase';
import { getRouteUser } from '@urban-assist/db/route-auth';

export const dynamic = 'force-dynamic';

export async function POST() {
  const { user, denied } = await getRouteUser(await getSupabaseServer());
  if (!user) return denied;

  try {
    return NextResponse.json({ token: await createFirebaseCustomToken(user.id) });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'firebase_token_failed';
    return NextResponse.json({ error: message }, { status: 503 });
  }
}
