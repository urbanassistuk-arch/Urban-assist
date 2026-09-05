'use client';

import { usePathname } from 'next/navigation';
import { StickyBookBar } from './sticky-book-bar';
import { useCart } from './cart-context';
import { hasBottomTabs, resolveCta, showsGlobalCta } from '../lib/global-mobile-cta';

/**
 * Global mobile sticky Book CTA. Renders only where `showsGlobalCta` says a
 * price exists and no page-owned bar sits in the bottom slot — currently no
 * route (see lib/global-mobile-cta.ts). Kept wired so a future surface can opt
 * in without rebuilding the plumbing. Task surfaces (bookings, account,
 * messages, ...) never show it: there it is an ad over the user's content.
 */
export function GlobalMobileCta() {
  const pathname = usePathname();
  const { cart, hydrated } = useCart();

  if (!showsGlobalCta(pathname)) return null;
  // A selected service owns the bottom slot: MobileBookingSummary renders its
  // "Continue" bar at the same fixed position, and stacking both left Continue
  // buried under this bar — every tap landed on "Book now" instead.
  if (hydrated && cart) return null;

  const tabs = hasBottomTabs(pathname);
  const cta = resolveCta(pathname);

  return (
    <>
      {/* In-flow clearance: this component mounts after the page content, so a
          spacer here extends the scroll height by the bar's footprint — without
          it the fixed bar permanently covers the last rows of every funnel page. */}
      <div aria-hidden className="h-20 lg:hidden" />
      <StickyBookBar
        label={cta.label}
        subtitle={cta.subtitle}
        href={cta.href}
        ctaLabel={cta.ctaLabel}
        zClassName="z-sticky"
        // --tabbar-clearance is the single source for tab-bar height (ui/globals.css)
        bottomClassName={tabs ? 'above-tabbar' : 'bottom-0'}
        safeArea={!tabs}
      />
    </>
  );
}
