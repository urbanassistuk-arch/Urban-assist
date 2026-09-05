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

/**
 * Where the global Book CTA renders. The rule is: only where a PRICE exists and
 * no page-owned bar already sits in the bottom slot. Today that set is empty —
 *
 * - `/services/[cat]/[sub]/[service]` (4 segments) owns a real `StickyBookBar`
 *   with the SKU price and a `/book/[id]` link (UA-01). The global bar there
 *   sent people back to `/browse?category=` under a "Book now" label.
 * - `/services/[cat]/[sub]` (3 segments) prices every row and owns
 *   `MobileBookingSummary` once something is selected; the global bar had no
 *   price and linked to the same browse grid (UA-07).
 * - `/browse`, `/services`, `/services/[cat]` carry no price at all, so the bar
 *   was a 73px self-referential strip over the tiles that are the real CTA.
 *
 * The component and `resolveCta` stay so a future surface with a price but no
 * bar of its own can opt back in here without rebuilding the plumbing.
 */
export function showsGlobalCta(pathname: string | null): boolean {
  if (!pathname) return false;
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
