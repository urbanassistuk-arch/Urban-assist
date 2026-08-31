import type { NextRequest } from 'next/server';
import { updateSupabaseSession } from '@urban-assist/db/middleware';

/**
 * Auth is required at the point of commitment, not at discovery (PRODUCT.md
 * principle 2). `/browse` and `/providers` are deliberately absent: every
 * public "Book now" CTA routes to them, so gating them put a login wall
 * between the visitor and the catalogue they came to look at.
 *
 * `/about` is absent for the same reason plus a second one: it is the page
 * every trust CTA on the site links to, and gating it meant Googlebot got a
 * 307 to /login instead of the content. A `noindex` cannot fix that -- a
 * crawler never reaches the page to read it.
 *
 * `/help` is absent on the /about argument exactly: its FAQ answers "Who are
 * the professionals?", "When am I charged?" and "How do refunds work?" -- the
 * questions a prospect asks before signing up, so they cannot sit behind a
 * login. The page itself hides the ticket form and history from guests.
 *
 * Anything added here must also be kept OUT of PUBLIC_PREFIXES in
 * app/(dashboard)/layout.tsx, and vice versa. The layout runs its own check
 * and shows guests a login card, so a route un-gated in only one of the two
 * places is still gated.
 */
const PROTECTED_PREFIXES = [
  '/account',
  '/book',
  '/bookings',
  '/cart',
  '/chat',
  '/messages',
  '/notifications',
  '/referrals',
  '/reviews',
  '/saved',
];

export function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const isProtectedRoute =
    PROTECTED_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));

  return updateSupabaseSession(request, { isProtectedRoute });
}

export const config = {
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
};
