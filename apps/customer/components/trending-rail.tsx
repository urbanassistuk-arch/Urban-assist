'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { Reveal, ServiceImage } from '@urban-assist/ui';
import { pence } from '@urban-assist/lib';
import type { HomepageService } from '../lib/homepage-data';
import { serviceHref } from '../lib/service-href';

interface TrendingRailProps {
  services: HomepageService[];
}

const NAV_BUTTON_CLASS =
  'hidden h-11 w-11 place-items-center rounded-full border border-hairline bg-white text-ink shadow-card transition-all duration-base ease-out-soft hover:border-accent hover:shadow-hero disabled:pointer-events-none disabled:opacity-35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 lg:grid';

/**
 * The rail overflows by roughly a card on a 1440 desktop and had no visible
 * control — you could only reach the tail by trackpad-swiping a scrollbar-less
 * container (Floto usability audit 2026-09-21, finding #3).
 *
 * Client-only because of the scroll position; the section's ItemList JSON-LD
 * stays in the server component that renders this, so it never reaches the
 * browser bundle.
 */
export function TrendingRail({ services }: TrendingRailProps) {
  const railRef = React.useRef<HTMLUListElement>(null);
  const [atStart, setAtStart] = React.useState(true);
  const [atEnd, setAtEnd] = React.useState(true);

  const sync = React.useCallback(() => {
    const el = railRef.current;
    if (!el) return;
    setAtStart(el.scrollLeft <= 1);
    // -1 absorbs sub-pixel width rounding, which otherwise leaves "next"
    // enabled forever at some zoom levels.
    setAtEnd(el.scrollLeft + el.clientWidth >= el.scrollWidth - 1);
  }, []);

  React.useEffect(() => {
    const el = railRef.current;
    if (!el) return;
    sync();
    el.addEventListener('scroll', sync, { passive: true });
    window.addEventListener('resize', sync);
    return () => {
      el.removeEventListener('scroll', sync);
      window.removeEventListener('resize', sync);
    };
  }, [sync, services.length]);

  const step = (dir: 1 | -1) => {
    const el = railRef.current;
    if (!el) return;
    const first = el.firstElementChild as HTMLElement | null;
    // One card plus the gap-4. Falls back to most of the viewport if the rail
    // somehow has no children.
    const pitch = first ? first.clientWidth + 16 : el.clientWidth * 0.8;
    const from = el.scrollLeft;
    const target = Math.max(0, Math.min(from + dir * pitch, el.scrollWidth - el.clientWidth));
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    el.scrollTo({ left: target, behavior: reduced ? 'auto' : 'smooth' });

    // Some engines never run the smooth-scroll animation (headless Chromium
    // is one, which is also why this cannot be asserted in a browser test),
    // and a nav button that silently does nothing is worse than no button.
    // A real animation has moved well over a pixel by 250ms, so this only
    // fires when the request was dropped.
    window.setTimeout(() => {
      if (Math.abs(el.scrollLeft - from) < 1 && target !== from) el.scrollLeft = target;
    }, 250);
  };

  return (
    <>
      <div className="mb-8 flex items-end justify-between gap-6">
        <h3 className="text-title font-extrabold tracking-tight text-ink lg:text-display-sm">
          Trending Services
        </h3>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => step(-1)}
            disabled={atStart}
            aria-label="Scroll trending services left"
            aria-controls="trending-rail"
            className={NAV_BUTTON_CLASS}
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => step(1)}
            disabled={atEnd}
            aria-label="Scroll trending services right"
            aria-controls="trending-rail"
            className={NAV_BUTTON_CLASS}
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
          <a
            href="/services"
            className="group inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border border-hairline bg-white py-1.5 pl-4 pr-1.5 text-body-sm font-bold text-ink shadow-card transition-all duration-base ease-out-soft hover:border-accent hover:shadow-hero active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
          >
            View all
            <span className="grid h-7 w-7 place-items-center rounded-full bg-accent text-on-accent transition-transform duration-base ease-out-soft group-hover:translate-x-0.5">
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
          </a>
        </div>
      </div>

      {/* Horizontal snap rail, the same mechanics as the mobile ServiceRail
          and the chef showcase: bleeds to the container edge so the next card
          peeks and announces the scroll without a visible scrollbar. Reveal IS
          the <li>: a div between the <ul> and its items drops list semantics,
          so the rail stopped being announced as a list of N services. */}
      <ul
        id="trending-rail"
        ref={railRef}
        tabIndex={0}
        aria-label="Trending services"
        className="-mx-6 flex snap-x snap-mandatory gap-4 overflow-x-auto px-6 pb-2 scroll-px-6 scrollbar-none"
      >
        {services.map((s, i) => (
          <Reveal key={s.id} index={i} as="li" className="flex w-[min(72vw,280px)] shrink-0 snap-start">
            {/* Card anatomy per DESIGN §7 Cards — same as the mobile rail and
                the explore grid: 4:3 scene art, title, category line, mono
                price directly under it. */}
            <Link
              href={serviceHref(s)}
              className="group flex h-full w-full flex-col overflow-hidden rounded-2xl border border-hairline bg-white shadow-card transition duration-base hover:-translate-y-0.5 hover:border-accent/40 hover:shadow-hero"
            >
              <span className="relative block aspect-[4/3] overflow-hidden bg-surface-sunk">
                <ServiceImage slug={s.categorySlug} caption="" variant="card" />
              </span>
              <span className="flex flex-1 flex-col px-4 pb-4 pt-3">
                <span className="line-clamp-2 text-body-sm font-bold leading-5 text-ink">
                  {s.title}
                </span>
                <span className="mt-0.5 text-meta text-muted">{s.categoryName}</span>
                {/* Bottom-anchored, exactly like the explore grid's md tiles —
                    Floto #1 named the mismatch ("'Explore' cards place prices
                    at the top, 'Trending' cards at the bottom"); the fix is
                    that both now agree, not that bottom was wrong. `mt-auto`
                    is also what keeps prices on one line across the rail: the
                    li's are equal height but titles are 1–2 lines. */}
                <span className="mt-auto flex items-center justify-between pt-2">
                  <span className="font-mono-utility text-body-sm font-extrabold text-ink">
                    {pence(s.pricePence)}
                  </span>
                  <ArrowRight
                    className="h-4 w-4 -translate-x-1 text-accent-deep opacity-0 transition-all duration-fast group-hover:translate-x-0 group-hover:opacity-100"
                    aria-hidden="true"
                  />
                </span>
              </span>
            </Link>
          </Reveal>
        ))}
      </ul>
    </>
  );
}
