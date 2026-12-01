import type { NextRequest } from 'next/server';
import { updateSupabaseSession } from '@urban-assist/db/middleware';

// /offline is the service worker's navigation fallback: it is precached at SW
// install and served when the network is down, so it must be reachable without
// a session — otherwise the precache stores the /login redirect under that key.
// /robots.txt must be reachable without a session too: crawlers never have one,
// and a 307 to /login would leave the disallow rules unreadable (PR1).
// /manifest.webmanifest is fetched unauthenticated on every navigation; gating
// it 307s into login HTML which the browser then fails to parse as JSON.
// /sw.js and /firebase-messaging-sw.js are service worker SCRIPTS: browsers refuse
// to register a worker whose script redirects, so gating them 307'd into /login and
// no provider device ever installed a worker (no offline pages, no asset cache, no
// /offline fallback, no web push). Found on-device 2026-11-05. They contain no data.
const PUBLIC_PATHS = new Set([
  '/login',
  '/wrong-app',
  '/offline',
  '/robots.txt',
  '/manifest.webmanifest',
  '/sw.js',
  '/firebase-messaging-sw.js',
]);

export function proxy(request: NextRequest) {
  return updateSupabaseSession(request, {
    isProtectedRoute: !PUBLIC_PATHS.has(request.nextUrl.pathname),
  });
}

export const config = {
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
};
