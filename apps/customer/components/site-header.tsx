'use client';
// Urban-Company-style top navbar: logo · location · search · nav links · actions.
// The customer app's desktop nav — AppShell's bottom tab bar covers mobile.

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { MapPin, ChevronDown } from 'lucide-react';
import { PostcodeGate } from './postcode-gate';
import { ServiceSearch, type ServiceSearchItem } from './services/service-search';
import { Logo, cn } from '@urban-assist/ui';
import { formatOperatingCityList } from '@urban-assist/utils';

const ACTIVE_CITIES = formatOperatingCityList();

// Mirrors the `nav` array in app/(dashboard)/layout.tsx, which drives the
// lg:hidden tab bar. The two must stay in step: while this list was the shorter
// of the two, /messages and /account had no desktop entry point at all and were
// reachable only by typing the URL — tablet, which gets the tab bar, kept them.
// Protected hrefs are listed for guests too; /bookings already was, and the
// login card is the intended prompt.
const NAV_LINKS = [
  { href: '/', label: 'Home' },
  { href: '/services', label: 'Services' },
  // The full filterable catalogue (/browse h1 already reads "All services").
  // It is not in the mobile tab bar (five is the ceiling there), so the
  // desktop header is its only persistent entry.
  { href: '/browse', label: 'All services' },
  { href: '/bookings', label: 'Bookings' },
  { href: '/messages', label: 'Chat' },
  { href: '/account', label: 'Account' },
];

export function SiteHeader({
  right,
  services,
}: {
  right?: React.ReactNode;
  /** Searchable catalogue from the server (DB-backed tree, PR5). */
  services: ServiceSearchItem[];
}) {
  const pathname = usePathname();

  // Live service area: PostcodeGate stores `ua_location`; the chip shows the
  // saved postcode and opens an inline gate to change it (UC location control).
  const [postcode, setPostcode] = React.useState<string | null>(null);
  const [locOpen, setLocOpen] = React.useState(false);
  const locRef = React.useRef<HTMLDivElement | null>(null);
  const locTriggerRef = React.useRef<HTMLButtonElement | null>(null);

  React.useEffect(() => {
    try {
      const raw = localStorage.getItem('ua_location');
      if (raw) setPostcode(JSON.parse(raw).postcode ?? null);
    } catch {
      // Corrupt entry — keep the region default.
    }
  }, []);

  React.useEffect(() => {
    if (!locOpen) return;
    const onDown = (e: PointerEvent) => {
      if (locRef.current && !locRef.current.contains(e.target as Node)) setLocOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      // Escape returns focus to the chip that opened this. Without it focus is
      // left on a node that just unmounted and falls back to <body>, so a
      // keyboard user restarts from the top of the page.
      if (e.key === 'Escape') {
        setLocOpen(false);
        locTriggerRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [locOpen]);

  const locationLabel = postcode ?? 'London';
  const isChefRoute = pathname?.startsWith('/services/chef-on-demand');

  return (
    // The only header on every customer screen. UC's measured mobile behaviour:
    // the logo/location row scrolls away with the page and ONLY the search band
    // stays pinned (56px), giving the viewport back. ≥sm the whole single-row
    // header is sticky, as before. Pads for the notch when installed.
    // The mobile band is a SIBLING of <header> — sticky inside it would only
    // stick within the header's own height.
    <>
    <header className={cn('z-header bg-white pt-[env(safe-area-inset-top)] sm:sticky sm:top-0 sm:border-b sm:border-hairline', isChefRoute && 'hidden sm:block')}>
      <div className="mx-auto flex max-w-page items-center gap-x-4 px-4 py-2.5 sm:py-3 lg:px-6">
        {/* Logo */}
        <Link href="/" aria-label="Urban Assist home" className="flex min-h-[44px] min-w-[44px] shrink-0 items-center gap-2.5">
          <Logo alt="" />
          <span className="hidden text-body font-extrabold text-ink sm:inline">
            Urban Assist
          </span>
        </Link>

        {/* Location. UC keeps the area name visible on mobile — a postcode is
            short, so the label now shows at every breakpoint (truncated).
            aria-label still carries the full accessible name. */}
        <div ref={locRef} className="relative shrink-0">
          <button
            ref={locTriggerRef}
            aria-label={`Change location, currently ${locationLabel}`}
            aria-expanded={locOpen}
            aria-haspopup="dialog"
            onClick={() => setLocOpen((v) => !v)}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 text-body-sm font-medium text-ink sm:justify-start"
          >
            <MapPin className="h-4 w-4 text-accent" aria-hidden="true" />
            <span className="max-w-[5.5rem] truncate uppercase tracking-[0.02em] sm:max-w-none">
              {locationLabel}
            </span>
            <ChevronDown
              className={cn('h-3 w-3 text-muted transition-transform duration-fast', locOpen && 'rotate-180')}
              aria-hidden="true"
            />
          </button>
          {locOpen && (
            <div
              role="dialog"
              aria-label="Change your postcode"
              className="absolute left-0 top-full z-header mt-2 w-72 rounded-2xl border border-hairline bg-bg p-3 shadow-hero animate-fade-in"
            >
              <p className="mb-2 text-meta font-semibold text-ink">Where do you need help?</p>
              <PostcodeGate
                variant="compact"
                placeholder="e.g. SW1A 1AA"
                onSuccess={(loc) => {
                  setPostcode(loc.postcode);
                  setLocOpen(false);
                }}
              />
              <p className="mt-2 text-caption text-muted">
                Operating in {ACTIVE_CITIES}.
              </p>
            </div>
          )}
        </div>

        {/* Search inline from sm up; the mobile instance is the sticky band below */}
        <div className="hidden flex-1 sm:block" style={{ minWidth: 0 }}>
          <ServiceSearch services={services} inputClassName="bg-bg" />
        </div>

        {/* Nav links — desktop only; mobile has the bottom tab bar */}
        <nav className="hidden items-center gap-6 text-body lg:flex" aria-label="Primary">
          {NAV_LINKS.map((link) => {
            const active =
              pathname === link.href ||
              (link.href !== '/' && pathname?.startsWith(link.href + '/'));
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  // min-h-11 + py-2: a 22px text line was the whole target.
                  'inline-flex min-h-11 items-center border-b-2 py-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2',
                  active
                    ? 'border-accent font-bold text-ink'
                    : 'border-transparent font-medium text-muted hover:text-ink',
                )}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>

        {/* Actions (cart, notifications, account) */}
        {right && <div className="ml-auto flex shrink-0 items-center gap-2 sm:ml-0">{right}</div>}
      </div>
    </header>

    {/* Mobile sticky search band — UC pattern: the one element that stays
        pinned while the row above scrolls away. display:none from sm up, so
        the hidden duplicate never reaches the accessibility tree. */}
    {/* role="search" rather than a bare <search>: this band sits OUTSIDE
        <header> (sticky inside it would only stick within the header's own
        height), so on mobile it was the one chunk of content in no landmark at
        all — every page inherited the resulting `region` violation. */}
    {/* Not inside the booking wizard: a pinned catalogue search over a 3-step
        checkout is a distraction, not a landmark the step needs. */}
    {!pathname?.startsWith('/book') && !isChefRoute && (
      <div
        role="search"
        className="sticky top-0 z-header border-b border-hairline bg-white px-4 pb-2.5 pt-[calc(env(safe-area-inset-top)+0.375rem)] sm:hidden"
      >
        <ServiceSearch services={services} inputClassName="bg-bg" />
      </div>
    )}
    </>
  );
}
