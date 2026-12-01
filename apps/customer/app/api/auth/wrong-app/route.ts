import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { getSupabaseServer } from '@urban-assist/db/server';
import { authCookieName, hasAuthCookie } from '@urban-assist/db/middleware';
import { safeInternalPath } from '@urban-assist/utils';

async function extractRedirect(request: NextRequest): Promise<string | null> {
  let raw: string | null = null;
  const contentType = request.headers.get('content-type') ?? '';
  if (
    contentType.includes('application/x-www-form-urlencoded') ||
    contentType.includes('multipart/form-data')
  ) {
    const form = await request.formData().catch(() => null);
    const val = form?.get('redirect');
    if (typeof val === 'string' && val.trim()) raw = val;
  }
  if (!raw) {
    const q = request.nextUrl.searchParams.get('redirect');
    if (q && q.trim()) raw = q;
  }
  if (!raw) return null;
  return safeInternalPath(raw, '/');
}

export async function POST(request: NextRequest) {
  if (hasAuthCookie(request.cookies.getAll(), authCookieName())) {
    const db = await getSupabaseServer();
    await db.auth.signOut();
  }

  const redirect = await extractRedirect(request);
  const loginUrl = request.nextUrl.clone();
  loginUrl.pathname = '/login';
  loginUrl.search = '';
  loginUrl.searchParams.set('error', 'wrong_app');
  // Keep the original destination so a re-login with the right account returns there.
  if (redirect) loginUrl.searchParams.set('redirect', redirect);
  return NextResponse.redirect(loginUrl, 303);
}
