'use client';
// Urban-Company-style top navbar: logo · location · search · nav links · actions.
// The customer app's desktop nav — AppShell's bottom tab bar covers mobile.

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { MapPin, ChevronDown } from 'lucide-react';
import { PostcodeGate } from './postcode-gate';
import { ServiceSearch } from './services/service-search';
import { Logo, cn } from '@urban-assist/ui';

const NAV_LINKS = [
  { href: '/', label: 'Home' },
  { href: '/services', label: 'Services' },
  { href: '/bookings', label: 'Bookings' },
];

export function SiteHeader({ right }: { right?: React.ReactNode }) {
  const pathname = usePathname();

  // Live service area: PostcodeGate stores `ua_location`; the chip shows the
  // saved postcode and opens an inline gate to change it (UC location control).
  const [postcode, setPostcode] = React.useState<string | null>(null);
  const [locOpen, setLocOpen] = React.useState(false);
  const locRef = React.useRef<HTMLDivElement | null>(null);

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
      if (e.key === 'Escape') setLocOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [locOpen]);

  const locationLabel = postcode ?? 'London';

  return (
    // The only header on every customer screen — the mobile home used to stack a
    // second one under it. Pads for the notch so it is not clipped when installed.
    <header className="sticky top-0 z-header border-b border-hairline bg-white pt-[env(safe-area-inset-top)]">
      <div className="mx-auto flex max-w-page items-center gap-4 px-4 py-3 lg:px-6">
        {/* Logo */}
        <Link href="/" aria-label="Urban Assist home" className="flex min-h-[44px] min-w-[44px] shrink-0 items-center gap-2.5">
          <Logo />
          <span className="hidden text-[15px] font-extrabold text-ink sm:inline">
            Urban Assist
          </span>
        </Link>

        {/* Location. The label is display:none below sm, which drops it from the
            accessibility tree too — so the control is unlabelled on exactly the
            screens where it is icon-only. aria-label covers both breakpoints. */}
        <div ref={locRef} className="relative shrink-0">
          <button
            aria-label={`Change location, currently ${locationLabel}`}
            aria-expanded={locOpen}
            aria-haspopup="dialog"
            onClick={() => setLocOpen((v) => !v)}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 text-[13px] font-medium text-ink sm:justify-start"
          >
            <MapPin className="h-4 w-4 text-accent" aria-hidden="true" />
            <span className="hidden uppercase tracking-[0.02em] sm:inline">{locationLabel}</span>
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
              <p className="mb-2 text-[12px] font-semibold text-ink">Where do you need help?</p>
              <PostcodeGate
                variant="compact"
                placeholder="e.g. SW1A 1AA"
                onSuccess={(loc) => {
                  setPostcode(loc.postcode);
                  setLocOpen(false);
                }}
              />
            </div>
          )}
        </div>

        {/* Search */}
        <div className="flex-1" style={{ minWidth: 0 }}>
          <ServiceSearch inputClassName="bg-bg" />
        </div>

        {/* Nav links — desktop only; mobile has the bottom tab bar */}
        <nav className="hidden items-center gap-6 text-[15px] lg:flex" aria-label="Primary">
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
                  'border-b-2 pb-0.5 transition-colors',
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
        {right && <div className="flex shrink-0 items-center gap-2">{right}</div>}
      </div>
    </header>
  );
}
