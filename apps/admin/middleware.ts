import type { NextRequest } from 'next/server';
import { updateSupabaseSession } from '@urban-assist/db/middleware';

export function middleware(request: NextRequest) {
  // /robots.txt stays public: crawlers never have a session, and a 307 to
  // /login would leave the disallow rules unreadable (PR1). Static content,
  // no auth or data involved.
  const isPublicPath = request.nextUrl.pathname === '/login' || request.nextUrl.pathname === '/robots.txt';
  return updateSupabaseSession(request, {
    isProtectedRoute: !isPublicPath,
    requireAdmin: true,
    requireAal2: true,
  });
}

export const config = {
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
};
