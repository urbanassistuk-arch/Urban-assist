import type { NextRequest } from 'next/server';
import { updateSupabaseSession } from '@urban-assist/db/middleware';

// /offline is the service worker's navigation fallback: it is precached at SW
// install and served when the network is down, so it must be reachable without
// a session — otherwise the precache stores the /login redirect under that key.
const PUBLIC_PATHS = new Set(['/login', '/offline']);

export function middleware(request: NextRequest) {
  return updateSupabaseSession(request, {
    isProtectedRoute: !PUBLIC_PATHS.has(request.nextUrl.pathname),
  });
}

export const config = {
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
};
