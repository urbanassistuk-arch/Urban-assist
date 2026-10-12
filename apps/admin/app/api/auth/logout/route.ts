import { type NextRequest, NextResponse } from 'next/server';
import { getSupabaseServer } from '@urban-assist/db/server';
import { auditAdminSessionEvent } from '../../../../lib/admin-login';

export async function POST(req: NextRequest) {
  const db = await getSupabaseServer();
  // Read the user before signOut so the logout has an actor (PR2). A
  // non-admin or missing user is silently skipped by the audit helper.
  const {
    data: { user },
  } = await db.auth.getUser();
  await db.auth.signOut();
  if (user) await auditAdminSessionEvent(user.id, 'ADMIN_LOGOUT', req);
  return NextResponse.redirect(new URL('/login', req.nextUrl.origin));
}
