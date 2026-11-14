'use client';
// Bottom tab bar on mobile, left sidebar on desktop — same components,
// matching §5 "mobile-first single-column".

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from './cn';

// No framer-motion here on purpose. AppShell wraps every authenticated route,
// so importing it put ~38KB gz of motion runtime into the first load of pages
// with no animation at all (bookings, messages, notifications, help...). The
// tab-bar dot's glide is a one-property transform tween — CSS does it.

export interface NavItem {
  href: string;
  label: string;
  icon: React.ReactNode;
  /**
   * Extra route prefixes this tab owns. Without it every route that isn't itself
   * a tab destination highlights nothing, and the user loses their place —
   * `/settings` belongs to Menu. Claim only genuine children: a tab that reads
   * active on unrelated screens is worse than no highlight at all.
   */
  match?: string[];
}

function isActive(item: NavItem, pathname: string | null): boolean {
  if (!pathname) return false;
  const owns = (href: string) =>
    href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(href + '/');
  return owns(item.href) || (item.match?.some(owns) ?? false);
}

  export function shouldHideBottomNav(pathname: string | null): boolean {
    if (!pathname) return false;
    if (pathname === '/book/success' || pathname.endsWith('/success')) return true;
    // Booking wizard has its own sticky Next/Back + CTA bar
    if (pathname.startsWith('/book/') || pathname === '/book') return true;
    // Post-complete rating prompt is immersive
    if (/^\/bookings\/[^/]+\/rate\/?$/.test(pathname)) return true;
    // ponytail: active job is full-bleed operational — drop the tab bar so the drawer and map breathe
    if (pathname.startsWith('/jobs/')) return true;
    return false;
  }

  export function AppShell({
    nav,
    brand,
    headerRight,
    children,
    hideBottomNav: hideBottomNavProp,
    wideRoutes,
    containedRoutes,
    topNav,
  }: {
    nav: NavItem[];
    brand: React.ReactNode;
    headerRight?: React.ReactNode;
    children: React.ReactNode;
    /** Force-hide mobile tab bar (e.g. immersive flows). */
    hideBottomNav?: boolean;
    /** Routes (exact or prefix) whose pages own their full-width layout —
     * content renders without the default width/padding container. */
    wideRoutes?: string[];
    /** Routes (exact or prefix) that want the page-width container the top nav
     * uses (max-w-page + gutters) instead of the narrow reading column. For
     * lists, threads and carts that need width but do not lay themselves out. */
    containedRoutes?: string[];
    /** Marketplace-style top navbar. When set, it replaces the desktop sidebar
     * and the built-in headers; the mobile bottom tab bar is kept. */
    topNav?: React.ReactNode;
  }) {
    const pathname = usePathname();
    // C5: after client-side navigation, move focus to the main landmark so
    // screen-reader and keyboard users land on the new page, not the old
    // scroll position. Skipped on first render (initial load already focuses
    // body/top).
    const firstRender = React.useRef(true);
    React.useEffect(() => {
      if (firstRender.current) {
        firstRender.current = false;
        return;
      }
      document.getElementById('main-content')?.focus({ preventScroll: true });
    }, [pathname]);
    const hideBottomNav = hideBottomNavProp ?? shouldHideBottomNav(pathname);
    // ponytail: prefix lists from the app; promote to a per-page slot if layouts diverge further
    const matches = (routes?: string[]) =>
      routes?.some((r) => pathname === r || pathname?.startsWith(r + '/')) ?? false;
    const bare = matches(wideRoutes);
    const contained = !bare && matches(containedRoutes);

    return (
      <div className={cn('min-h-dvh bg-bg w-full max-w-full overflow-x-clip', !topNav && 'lg:flex')}>
        <a
          href="#main-content"
          className="sr-only text-body-sm focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:not-sr-only focus:rounded-xl focus:bg-white focus:px-4 focus:py-3 focus:font-semibold focus:text-ink focus:shadow-card"
        >
          Skip to main content
        </a>
        {/* Desktop sidebar */}
        {!topNav && (
          <aside className="hidden w-60 shrink-0 border-r border-hairline px-5 py-6 lg:block">
            <div className="mb-8 font-display text-lg">{brand}</div>
            <SidebarNav items={nav} />
          </aside>
        )}
        {topNav}

        {/* Content */}
        <main
          id="main-content"
          tabIndex={-1}
          className={cn(
            'flex-1 w-full max-w-full min-w-0 overflow-x-clip lg:pb-12',
            hideBottomNav
              ? 'pb-0'
              : 'pb-[calc(var(--tabbar-clearance)+env(safe-area-inset-bottom)+1.5rem)]',
          )}
        >
          {!topNav && (
            <>
              <header className="flex items-center justify-between px-5 py-4 lg:hidden">
                <div className="font-display text-base">{brand}</div>
                {headerRight && <div>{headerRight}</div>}
              </header>
              {/* Desktop Header */}
              <header className="sticky top-0 z-20 hidden h-16 items-center justify-end border-b border-hairline bg-bg/95 px-10 py-4 backdrop-blur lg:flex">
                {headerRight && <div>{headerRight}</div>}
              </header>
            </>
          )}
          <div
            className={
              bare
                ? 'w-full'
                : contained
                  ? 'mx-auto w-full max-w-page px-4 py-4 lg:px-6 lg:py-8'
                  : 'mx-auto w-full max-w-2xl px-4 py-4 sm:px-6 lg:max-w-3xl lg:px-10 lg:py-8'
            }
          >
            {children}
          </div>
        </main>

        {/* Mobile bottom tab bar — thumb zone, 48px targets.
          Fixed height = --tabbar-clearance by construction: TabLink cells are
          h-full with no vertical padding stack, so content can never grow the
          bar past the clearance that above-tabbar sticky bars clear. The
          safe-area inset is ADDED to the height, not carved out of it: with
          border-box sizing, a 56px box minus a 34px home-indicator padding
          would leave 22px cells on a real iPhone (emulators report inset 0,
          so the spec cannot catch that). Total box = clearance + inset, which
          is exactly what above-tabbar offsets by. */}
        {!hideBottomNav && (
          <nav
            style={{ height: 'calc(var(--tabbar-clearance) + env(safe-area-inset-bottom))' }}
            className="fixed inset-x-0 bottom-0 z-tabbar border-t border-hairline bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
            aria-label="Primary"
          >
            <TabBar nav={nav} />
          </nav>
        )}
      </div>
    );
  }

  function SidebarNav({ items }: { items: NavItem[] }) {
    const pathname = usePathname();
    return (
      <nav aria-label="Primary">
        <ul className="space-y-1">
          {items.map((it) => {
            const active = isActive(it, pathname);
            return (
              <li key={it.href}>
                <Link
                  href={it.href}
                  className={cn(
                    'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition',
                    active ? 'bg-ink text-bg' : 'text-ink hover:bg-hairline/40',
                  )}
                >
                  <span className="grid h-5 w-5 place-items-center">{it.icon}</span>
                  {it.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    );
  }

  function TabBar({ nav }: { nav: NavItem[] }) {
    const pathname = usePathname();
    const activeIndex = nav.findIndex((it) => isActive(it, pathname));
    return (
      <ul className="relative mx-auto flex h-full max-w-xl items-stretch justify-around">
        {/* Ember dot glides between tabs (DESIGN §7 "active item + Ember dot").
          One dot positioned by the active tab's index: each tab is an equal
          flex-1 cell, so translateX(activeIndex * 100%) of a cell-wide track
          centres it — a pure-transform CSS tween, no motion runtime. The
          global reduced-motion clamp collapses the transition to instant. */}
        {activeIndex >= 0 && (
          /* An <li>, not a <span>: ul accepts only li children. */
          <li
            aria-hidden
            className="pointer-events-none absolute top-[1px] left-0 flex list-none justify-center transition-transform duration-base ease-out-soft"
            style={{
              width: `${100 / nav.length}%`,
              transform: `translateX(${activeIndex * 100}%)`,
            }}
          >
            <span className="h-1 w-1 rounded-full bg-accent" />
          </li>
        )}
        {nav.map((it, i) => (
          <TabLink key={it.href} item={it} active={i === activeIndex} />
        ))}
      </ul>
    );
  }

  function TabLink({ item, active }: { item: NavItem; active: boolean }) {
    return (
      <li className="h-full flex-1">
        <Link
          href={item.href}
          className={cn(
            'tap flex h-full flex-col items-center justify-center gap-0.5 px-1 text-caption font-semibold leading-tight tracking-tight',
            // accent is 4.16:1 — below AA at this size; accent-deep clears it.
            active ? 'text-accent-deep-hover' : 'text-muted',
          )}
          aria-current={active ? 'page' : undefined}
        >
          <span
            className={cn(
              'relative grid h-6 w-6 place-items-center rounded-lg',
              active && 'bg-accent/10',
            )}
          >
            {item.icon}
          </span>
          {/* One line always: at 390px "My Services" wrapped while its siblings
            stayed single, and a two-line cell reads as a different weight. The
            longest label across apps is 11 chars, so nowrap cannot overflow a
            flex-1 cell at supported widths. */}
          <span className="whitespace-nowrap">{item.label}</span>
        </Link>
      </li>
    );
  }
