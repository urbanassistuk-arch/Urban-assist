import { describe, expect, it } from 'vitest';
import { hasBottomTabs, resolveCta, showsGlobalCta } from './global-mobile-cta';

describe('showsGlobalCta', () => {
  // UA-01 / UA-07: every discovery surface now owns its bottom slot (detail →
  // StickyBookBar, SKU list → MobileBookingSummary) or has no price to show
  // (/browse, /services, /services/[cat]). A "Book now" that lands on the
  // browse grid is a dead end, so the global bar renders nowhere.
  it('never shows on the discovery funnel — the pages own their CTA', () => {
    expect(showsGlobalCta('/services')).toBe(false);
    expect(showsGlobalCta('/services/cleaning')).toBe(false);
    expect(showsGlobalCta('/services/cleaning/deep-clean')).toBe(false);
    expect(showsGlobalCta('/services/cleaning/deep-clean/oven')).toBe(false);
    expect(showsGlobalCta('/browse')).toBe(false);
    expect(showsGlobalCta('/browse/anything')).toBe(false);
    expect(showsGlobalCta(null)).toBe(false);
  });

  it('never shows on task surfaces — there it is an ad over content', () => {
    expect(showsGlobalCta('/account')).toBe(false);
    expect(showsGlobalCta('/bookings')).toBe(false);
    expect(showsGlobalCta('/bookings/abc')).toBe(false);
    expect(showsGlobalCta('/messages')).toBe(false);
    expect(showsGlobalCta('/notifications')).toBe(false);
    expect(showsGlobalCta('/saved')).toBe(false);
    expect(showsGlobalCta('/referrals')).toBe(false);
    expect(showsGlobalCta('/help')).toBe(false);
  });

  it('never shows on flows that own their own sticky action', () => {
    expect(showsGlobalCta('/')).toBe(false);
    // Chef on Demand: own sticky CTA + not in the browse catalog.
    expect(showsGlobalCta('/services/chef-on-demand')).toBe(false);
    expect(showsGlobalCta('/services/chef-on-demand/book')).toBe(false);
    expect(showsGlobalCta('/cart')).toBe(false);
    expect(showsGlobalCta('/book')).toBe(false);
    expect(showsGlobalCta('/book/svc-1')).toBe(false);
    expect(showsGlobalCta('/login')).toBe(false);
    expect(showsGlobalCta('/providers/p1')).toBe(false);
    expect(showsGlobalCta('/coming-soon')).toBe(false);
  });
});

describe('hasBottomTabs', () => {
  it('is true on bookings list (tabs + global CTA)', () => {
    expect(hasBottomTabs('/bookings')).toBe(true);
  });

  // Regression: /services* lives in app/(dashboard) and renders AppShell, so it
  // does have tabs. Claiming otherwise put the Book CTA under the tab bar.
  it('is true on every /services route', () => {
    expect(hasBottomTabs('/services')).toBe(true);
    expect(hasBottomTabs('/services/cleaning')).toBe(true);
    expect(hasBottomTabs('/services/cleaning/deep-clean')).toBe(true);
    expect(hasBottomTabs('/services/cleaning/deep-clean/oven')).toBe(true);
  });

  it('is false where AppShell hides the tab bar', () => {
    expect(hasBottomTabs('/book/x')).toBe(false);
    expect(hasBottomTabs('/book/success')).toBe(false);
    expect(hasBottomTabs('/bookings/abc/rate')).toBe(false);
  });

  it('is false outside the app shell', () => {
    expect(hasBottomTabs('/privacy')).toBe(false);
    expect(hasBottomTabs('/terms')).toBe(false);
    expect(hasBottomTabs('/coming-soon')).toBe(false);
  });
});

describe('resolveCta', () => {
  it('deep service routes browse the category — a slug-derived q empties the browse page', () => {
    expect(resolveCta('/services/cleaning/home-cleaning/regular-house-cleaning')).toMatchObject({
      ctaLabel: 'Book now',
      href: '/browse?category=cleaning',
    });
    expect(resolveCta('/services/cleaning/home-cleaning')).toMatchObject({
      ctaLabel: 'Book now',
      href: '/browse?category=cleaning',
    });
  });

  it('category routes browse the category', () => {
    expect(resolveCta('/services/cleaning')).toMatchObject({
      ctaLabel: 'Browse services',
      href: '/browse?category=cleaning',
    });
  });

  it('browse routes point back at the structured catalog', () => {
    expect(resolveCta('/browse')).toMatchObject({
      ctaLabel: 'All services',
      href: '/services',
    });
  });
});
