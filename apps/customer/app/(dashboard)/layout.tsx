import type { NavItem } from '@urban-assist/ui';
import { AppShell } from '@urban-assist/ui';
import { Home, CalendarClock, UserRound, MessageSquare, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import { getSupabaseServer } from '@urban-assist/db/server';
import { NotificationBell } from './notification-bell';
import { PushRegistrar } from './push-registrar';
import { CartLink } from '../../components/cart-link';
import { LoginCard } from '../../components/login-card';
import { SiteHeader } from '../../components/site-header';
import { getAllServices } from '../../lib/catalog';

const nav: NavItem[] = [
  { href: '/', label: 'Home', icon: <Home className="h-5 w-5" /> },
  { href: '/services', label: 'Services', icon: <Sparkles className="h-5 w-5" /> },
  { href: '/bookings', label: 'Bookings', icon: <CalendarClock className="h-5 w-5" /> },
  { href: '/messages', label: 'Chat', icon: <MessageSquare className="h-5 w-5" /> },
  { href: '/account', label: 'Account', icon: <UserRound className="h-5 w-5" /> },
];

// Discovery is anonymous: home, the marketing catalogue, search results and
// provider profiles, and the /about trust page every trust CTA links to.
// Must stay in step with middleware's PROTECTED_PREFIXES —
// a route missing here still bounces guests to the login card.
// /browse is here because the narrow (max-w-3xl) shell left its sidebar+grid
// ~460px of content width at 1440: provider names truncated to one letter and
// the VIEW PROFILE button sat on top of the rate.
// The account-side routes want the width for the same reason, one breakpoint
// milder: at 1440 the 768px shell left ~430px of dead space either side of a
// booking list, a thread and a cart. But they do not lay themselves out, so they
// get the shell's page-width container (max-w-page + gutters) rather than the
// bare full-bleed the catalogue pages own — bare left them edge to edge at 1920.
const WIDE_ROUTES = ['/', '/services', '/browse'];
const CONTAINED_ROUTES = ['/bookings', '/messages', '/account', '/cart'];
const PUBLIC_PREFIXES = ['/about', '/help', '/services', '/browse', '/providers'];
// The funnel renders for guests too (UA-04): the cart is localStorage and the
// wizard's own POST answers 401 → /login?redirect= with the draft kept. These
// are NOT in PUBLIC_PREFIXES because a signed-in non-customer on /book should
// still bounce to their own app, as before.
const GUEST_PREFIXES = [...PUBLIC_PREFIXES, '/cart', '/book'];
const matchesPrefix = (pathname: string, prefixes: string[]) =>
  pathname === '/' || prefixes.some((p) => pathname === p || pathname.startsWith(p + '/'));
const isPublicPath = (pathname: string) => matchesPrefix(pathname, PUBLIC_PREFIXES);
const isGuestPath = (pathname: string) => matchesPrefix(pathname, GUEST_PREFIXES);

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const db = await getSupabaseServer();
  const { data: { user } } = await db.auth.getUser();

  const headersList = await headers();
  const pathname = headersList.get('x-next-pathname') || headersList.get('x-invoke-path') || '/';
  const isChefRoute = pathname.startsWith('/services/chef-on-demand');

  // Header search reads the DB-backed catalogue (PR5). Same cached tree the
  // catalogue pages use (300 s data cache + per-request cache()), so this
  // costs no extra query; the search box no longer carries a static copy.
  const searchServices = (await getAllServices()).map((s) => ({
    id: s.id,
    slug: s.slug,
    name: s.name,
    categorySlug: s.categorySlug,
    categoryName: s.categoryName,
    subcategorySlug: s.subcategorySlug,
    subcategoryName: s.subcategoryName,
  }));

  if (!user) {
    if (isGuestPath(pathname)) {
      return (
        <AppShell
          nav={nav}
          brand="Urban Assist"
          wideRoutes={WIDE_ROUTES}
          containedRoutes={CONTAINED_ROUTES}
          hideBottomNav={isChefRoute}
          topNav={
            <SiteHeader
              services={searchServices}
              right={
                <>
                  <CartLink />
                  <Link
                    href="/login"
                    className="tap inline-flex items-center rounded-full border border-hairline px-4 text-body-sm font-semibold text-ink transition-colors hover:bg-bg"
                  >
                    Sign in
                  </Link>
                </>
              }
            />
          }
        >
          {children}
        </AppShell>
      );
    }
    return (
      <div className="mx-auto max-w-xl px-5 py-12">
        <LoginCard redirectTo={pathname} />
      </div>
    );
  }

  const [{ data: profile }, { count }] = await Promise.all([
    db.from('profiles').select('role').eq('id', user.id).single(),
    db
      .from('notifications')
      .select('*', { count: 'exact', head: true })
      .eq('profile_id', user.id)
      .is('read_at', null),
  ]);
  // Non-customers may still view the public browse pages; the wrong-app
  // bounce only applies to customer-only surfaces.
  if (profile?.role !== 'customer' && !isPublicPath(pathname)) redirect('/api/auth/wrong-app');

  return (
    <AppShell
      nav={nav}
      brand="Urban Assist"
      wideRoutes={WIDE_ROUTES}
      containedRoutes={CONTAINED_ROUTES}
      hideBottomNav={isChefRoute}
      topNav={
        <SiteHeader
          services={searchServices}
          right={
            <>
              <CartLink />
              <NotificationBell initialUnread={count ?? 0} />
            </>
          }
        />
      }
    >
      <PushRegistrar />
      {children}
    </AppShell>
  );
}
