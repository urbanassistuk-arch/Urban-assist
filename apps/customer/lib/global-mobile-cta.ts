/**
 * Path helpers for the global mobile Book CTA.
 * Pure so route edge cases (e.g. /book vs /bookings) stay unit-tested.
 *
 * The bar is FUNNEL-ONLY by design. It used to render on every screen
 * (account, bookings, messages, ...) as a permanent "Book now" strip — on a
 * task surface that is an ad, not an action, it duplicated the same intent
 * under a different label per route, and it covered the bottom of every list
 * because no page reserved clearance for it. Discovery surfaces are the only
 * places where "book" is genuinely the next step.
 */

/** Discovery-funnel routes: the only places the global Book CTA renders. */
export function showsGlobalCta(pathname: string | null): boolean {
  if (!pathname) return false;
  // Chef on Demand carries its own sticky CTA and is deliberately not in the
  // browse catalog — the global bar would double-stack over it and link to an
  // empty /browse?category=chef-on-demand page.
  if (pathname === '/services/chef-on-demand' || pathname.startsWith('/services/chef-on-demand/'))
    return false;
  if (pathname === '/services' || pathname.startsWith('/services/')) return true;
  if (pathname === '/browse' || pathname.startsWith('/browse/')) return true;
  return false;
}

/**
 * Bottom tab bar present.
 *
 * Must mirror `AppShell.shouldHideBottomNav` + the customer route groups: every
 * page inside `app/(dashboard)` renders AppShell and therefore has tabs — that
 * includes `/services/*`, which this used to deny, which put the Book CTA
 * underneath the tab bar on all four service routes. Only the pages outside the
 * group (`/privacy`, `/terms`, `/coming-soon`, `/login`) have no tabs.
 */
const TABLESS_PREFIXES = ['/privacy', '/terms', '/coming-soon', '/login'];

export function hasBottomTabs(pathname: string | null): boolean {
  if (!pathname) return false;
  if (TABLESS_PREFIXES.some((p) => pathname === p || pathname.startsWith(p + '/'))) return false;
  // Mirrors AppShell.shouldHideBottomNav — immersive flows drop the tab bar.
  if (pathname === '/book' || pathname.startsWith('/book/')) return false;
  if (pathname.endsWith('/success')) return false;
  if (/^\/bookings\/[^/]+\/rate\/?$/.test(pathname)) return false;
  return true;
}

export function resolveCta(pathname: string | null): {
  label: string;
  subtitle?: string;
  href: string;
  ctaLabel: string;
} {
  const path = pathname ?? '/';

  if (path.startsWith('/services/')) {
    const parts = path.split('/').filter(Boolean);
    // Category only — no `q`. The slug-derived query ("home cleaning") rarely
    // substring-matches provider service titles ("Regular House Cleaning"),
    // so passing it sent users to an empty "0 providers found" browse page.
    if (parts.length >= 4) {
      return {
        label: 'Ready',
        subtitle: 'Book this service',
        href: `/browse?category=${encodeURIComponent(parts[1]!)}`,
        ctaLabel: 'Book now',
      };
    }
    if (parts.length >= 3) {
      return {
        label: 'Ready',
        subtitle: 'See the services',
        href: `/browse?category=${encodeURIComponent(parts[1]!)}`,
        ctaLabel: 'Book now',
      };
    }
    if (parts.length >= 2) {
      return {
        label: 'Ready',
        subtitle: 'See the services',
        href: `/browse?category=${encodeURIComponent(parts[1]!)}`,
        ctaLabel: 'Browse services',
      };
    }
  }

  if (path === '/services') {
    return {
      label: 'Services',
      subtitle: 'Search every service',
      href: '/browse',
      ctaLabel: 'Browse services',
    };
  }

  // /browse: send people who can't find what they want back to the catalogue.
  return {
    label: 'Urban Assist',
    subtitle: 'Book trusted home help',
    href: '/services',
    ctaLabel: 'All services',
  };
}
