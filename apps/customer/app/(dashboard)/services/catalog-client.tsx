'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  BadgeCheck,
  CalendarClock,
  Search,
  ShieldCheck,
  Star,
  WalletCards,
} from 'lucide-react';
import { ServiceImage, hasServiceCard } from '@urban-assist/ui';
import { pence } from '@urban-assist/lib';
import type { Category, HomepageService } from '@/lib/services-data';

interface CatalogClientProps {
  categories: Category[];
  mostBooked: HomepageService[];
  trending: HomepageService[];
}

type DiscoveryFilter = 'all' | 'popular' | 'price' | 'choice';

const FILTERS: { id: DiscoveryFilter; label: string }[] = [
  { id: 'all', label: 'All categories' },
  { id: 'popular', label: 'Popular' },
  { id: 'price', label: 'Lowest price' },
  { id: 'choice', label: 'Most choice' },
];

const TRUST_ITEMS = [
  { icon: BadgeCheck, label: 'Identity-verified professionals' },
  { icon: WalletCards, label: 'Upfront pricing' },
  { icon: CalendarClock, label: 'Flexible booking' },
  { icon: ShieldCheck, label: 'Free cancellation before travel' },
];

function totalServices(category: Category) {
  return category.subcategories.reduce(
    (total, subcategory) => total + subcategory.services.length,
    0,
  );
}

function FeaturedRail({ title, items }: { title: string; items: HomepageService[] }) {
  if (items.length === 0) return null;

  return (
    <section aria-labelledby="featured-services-title">
      <div className="mb-4 flex items-end justify-between gap-4">
        <h2
          id="featured-services-title"
          className="text-title-sm font-extrabold text-ink sm:text-title"
        >
          {title}
        </h2>
        <Link
          href="/browse"
          className="tap hidden items-center gap-1 text-sm font-bold text-accent-deep sm:inline-flex"
        >
          Browse all services <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>

      <div tabIndex={0} aria-label={title} className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 scrollbar-none sm:mx-0 sm:grid sm:grid-cols-2 sm:px-0 lg:grid-cols-4">
        {items.slice(0, 4).map((item) => (
          <Link
            key={item.id}
            href={`/services/${item.categorySlug}`}
            className="tap group flex w-[86vw] max-w-[390px] shrink-0 snap-start overflow-hidden rounded-2xl border border-hairline bg-white shadow-card transition duration-base hover:-translate-y-0.5 hover:border-accent/40 hover:shadow-hero sm:w-auto sm:max-w-none"
          >
            {/* No image slot when the category has no registered card art —
                a blank tinted box beside three photos read as a broken card. */}
            {hasServiceCard(item.categorySlug) && (
              <span className="relative ml-3 aspect-[4/3] w-[38%] shrink-0 self-center overflow-hidden rounded-xl bg-surface-sunk">
                <ServiceImage
                  slug={item.categorySlug}
                  caption=""
                  variant="card"
                />
              </span>
            )}
            <span className="flex min-w-0 flex-1 flex-col justify-center px-4 py-3.5">
              <span className="text-caption font-semibold text-accent-deep">
                {item.categoryName}
              </span>
              <span className="mt-1 line-clamp-2 text-body font-extrabold leading-5 text-ink group-hover:text-accent-deep">
                {item.title}
              </span>
              <span className="mt-3 flex items-end justify-between gap-2">
                <span className="font-mono-utility text-sm font-extrabold text-ink">
                  From {pence(item.pricePence)}
                </span>
                {item.rating ? (
                  <span className="inline-flex items-center gap-1 text-meta font-bold text-ink">
                    <Star className="h-3.5 w-3.5 fill-amber text-amber" aria-hidden="true" />
                    {item.rating.toFixed(1)}
                  </span>
                ) : null}
              </span>
            </span>
          </Link>
        ))}
      </div>
      <Link
        href="/browse"
        className="tap mt-2 inline-flex items-center gap-1 text-sm font-bold text-accent-deep sm:hidden"
      >
        Browse all services <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </Link>
    </section>
  );
}

export function CatalogClient({ categories, mostBooked, trending }: CatalogClientProps) {
  const router = useRouter();
  const [query, setQuery] = React.useState('');
  const [filter, setFilter] = React.useState<DiscoveryFilter>('all');

  const ratingByCategory = React.useMemo(() => {
    const buckets = new Map<string, number[]>();
    for (const item of [...mostBooked, ...trending]) {
      if (!item.rating) continue;
      const ratings = buckets.get(item.categorySlug) ?? [];
      ratings.push(item.rating);
      buckets.set(item.categorySlug, ratings);
    }
    return new Map(
      [...buckets.entries()].map(([slug, ratings]) => [
        slug,
        ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length,
      ]),
    );
  }, [mostBooked, trending]);

  const visibleCategories = React.useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    let result = categories.filter((category) => {
      if (!normalizedQuery) return true;
      return (
        category.name.toLowerCase().includes(normalizedQuery) ||
        category.description.toLowerCase().includes(normalizedQuery) ||
        category.subcategories.some(
          (subcategory) =>
            subcategory.name.toLowerCase().includes(normalizedQuery) ||
            subcategory.services.some(
              (service) =>
                service.name.toLowerCase().includes(normalizedQuery) ||
                service.description.toLowerCase().includes(normalizedQuery),
            ),
        )
      );
    });

    if (filter === 'popular') {
      result = result.filter((category) =>
        category.subcategories.some((subcategory) =>
          subcategory.services.some((service) => service.isPopular),
        ),
      );
    } else if (filter === 'price') {
      result = [...result].sort((a, b) => a.minPricePence - b.minPricePence);
    } else if (filter === 'choice') {
      result = [...result].sort((a, b) => totalServices(b) - totalServices(a));
    }

    return result;
  }, [categories, filter, query]);

  return (
    <div className="space-y-12">
      <section className="relative isolate overflow-hidden rounded-3xl border border-hairline bg-white px-5 py-8 shadow-card sm:px-8 sm:py-10 lg:px-12 lg:py-12">
        {/* Customer and pro over a tablet, with the price-tag → equals →
            receipt motif. lg only, and deliberately so: this is a 21:9 banner,
            and behind a stacked hero on a phone it would be a texture nobody
            can read. Phones keep the plain white card they have today — the
            same breakpoint logic the category hero uses for banner vs card. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/infographics/fixed-price.webp"
          alt=""
          loading="lazy"
          className="pointer-events-none absolute inset-0 hidden h-full w-full object-cover lg:block"
        />
        {/* White wash. Unlike the referrals hero this copy is INK on light, so
            the danger is the opposite one — a dark patch of photograph showing
            through and dropping the text below AA. Measured against the real
            pixels of this file: at alpha 0.80 --muted bottoms out at 3.88:1
            (fails), at 0.88 it holds 4.72:1.
            The stops are a hard job, not a taste call. Fully opaque through
            60% so every line of copy sits on flat white, then gone entirely by
            72% — because the v2 art puts its diagram at 74–95% and a wash that
            reached it would erase the very thing the art was redrawn to show.
            The 60→72% ramp lands on the photo's own subject, so it reads as a
            soft vignette rather than an edge. */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 hidden bg-gradient-to-r from-white from-60% to-white/0 to-72% lg:block"
        />
        {/* Capped as a PERCENTAGE, not just max-w-3xl: 768px is 56% of the
            section at 1440 but 87% of it at the lg breakpoint, which would push
            the copy out past the wash and onto bare photograph. */}
        <div className="relative max-w-3xl lg:max-w-[58%]">
          <p className="font-mono-utility text-caption font-semibold uppercase tracking-[0.14em] text-accent-deep">
            London &amp; the South East
          </p>
          <h1 className="mt-3 max-w-2xl text-balance text-display-xs font-extrabold leading-[1.04] text-ink sm:text-[44px] lg:text-[52px]">
            Book trusted home services in minutes
          </h1>
          <p className="mt-4 max-w-xl text-body leading-7 text-muted sm:text-base">
            Search by room, issue or service. Compare clear prices, choose one service and book a
            time that works.
          </p>

          <div className="mt-7 flex max-w-2xl flex-col gap-3 sm:flex-row">
            {/* Hidden below sm: the sticky header search band sits 60px above
                this on phones, so a second box here was the third search
                affordance in one viewport. From sm the header search is
                inline and this one filters the grid live; Enter hands the
                query to the full list. */}
            <label className="relative hidden min-w-0 flex-1 sm:block">
              <span className="sr-only">Search by service, issue or room</span>
              <Search
                className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  const term = query.trim();
                  if (event.key === 'Enter' && term) {
                    event.preventDefault();
                    router.push(`/browse?q=${encodeURIComponent(term)}`);
                  }
                }}
                placeholder="Search by service, issue or room"
                className="h-12 w-full rounded-2xl border border-input-border bg-bg pl-12 pr-4 text-base text-ink outline-none transition focus:border-accent focus:ring-4 focus:ring-accent/10"
              />
            </label>
            {/* This said "Browse all" but only scrolled to the category grid
                already visible below it, so the full filterable catalogue at
                /browse had no entry point above the fold on any viewport. */}
            <Link
              href="/browse"
              className="tap inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-accent px-6 text-sm font-bold text-on-accent shadow-card transition hover:bg-accent-hover active:scale-[0.98]"
            >
              Browse all services <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      <section id="category-grid" aria-labelledby="categories-title" className="scroll-mt-28">
        <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="font-mono-utility text-caption font-semibold uppercase tracking-[0.14em] text-accent-deep">
              Find the right starting point
            </p>
            <h2
              id="categories-title"
              className="mt-1 text-2xl font-extrabold text-ink sm:text-title-md"
            >
              Services for every part of your home
            </h2>
          </div>
          <p aria-live="polite" className="text-body-sm font-medium text-muted">
            {visibleCategories.length} categor{visibleCategories.length === 1 ? 'y' : 'ies'}
          </p>
        </div>

        <div tabIndex={0} aria-label="Category filters" className="-mx-4 mb-5 flex snap-x gap-2 overflow-x-auto px-4 pb-1 scrollbar-none sm:mx-0 sm:px-0">
          {FILTERS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              aria-pressed={filter === item.id}
              className={`tap shrink-0 snap-start rounded-full border px-4 text-body-sm font-bold transition ${
                filter === item.id
                  ? 'border-accent bg-accent text-on-accent shadow-card'
                  : 'border-hairline bg-white text-charcoal hover:border-accent/40'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {visibleCategories.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-hairline bg-white px-6 py-14 text-center">
            <Search className="mx-auto h-7 w-7 text-muted" aria-hidden="true" />
            <p className="mt-3 text-base font-extrabold text-ink">No services match “{query}”</p>
            <p className="mt-1 text-sm text-muted">
              Try a room name such as bathroom, or an issue such as leak.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 items-start gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {visibleCategories.map((category) => {
              const serviceCount = totalServices(category);
              const rating = ratingByCategory.get(category.slug);
              return (
                <Link
                  key={category.id}
                  href={`/services/${category.slug}`}
                  className="tap group self-start overflow-hidden rounded-2xl border border-hairline bg-white shadow-card transition duration-base hover:-translate-y-0.5 hover:border-accent/40 hover:shadow-hero"
                >
                  {/* Compact text-only tile when no card art is registered
                      (same border/radius/padding, no image slot) so the row
                      reads as a set instead of photos beside white boxes. */}
                  {(category.imageUrl || hasServiceCard(category.slug)) && (
                    <div className="relative aspect-[4/3] overflow-hidden bg-surface-sunk">
                      <ServiceImage
                        slug={category.slug}
                        imageUrl={category.imageUrl}
                        caption=""
                        variant="card"
                      />
                    </div>
                  )}
                  <div className="p-3.5 sm:p-4">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-body font-extrabold leading-5 text-ink group-hover:text-accent-deep sm:text-lead">
                        {category.name}
                      </h3>
                      <ArrowRight
                        className="mt-0.5 h-4 w-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-accent-deep"
                        aria-hidden="true"
                      />
                    </div>
                    <p className="mt-1.5 line-clamp-2 text-caption leading-4 text-muted sm:text-body-sm sm:leading-5">
                      {category.description}
                    </p>
                    <div className="mt-3 flex flex-col gap-1 border-t border-hairline pt-3 sm:flex-row sm:items-end sm:justify-between sm:gap-3">
                      <div>
                        <p className="text-caption font-medium text-muted">
                          {serviceCount} services
                        </p>
                        <p className="mt-0.5 font-mono-utility text-meta font-extrabold text-ink sm:text-sm">
                          From {pence(category.minPricePence)}
                        </p>
                      </div>
                      {rating ? (
                        <span className="inline-flex items-center gap-1 text-meta font-bold text-ink">
                          <Star className="h-3.5 w-3.5 fill-amber text-amber" aria-hidden="true" />
                          {rating.toFixed(1)}
                        </span>
                      ) : null}
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {/* "Most booked", not "near you": nothing here reads a location. */}
      <FeaturedRail title="Most booked" items={mostBooked} />

      <section
        aria-label="Why book with Urban Assist"
        className="rounded-3xl bg-ink px-5 py-6 text-bg sm:px-7"
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {TRUST_ITEMS.map(({ icon: Icon, label }) => (
            <div key={label} className="flex items-center gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/10 text-amber">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="text-body-sm font-semibold leading-5 text-bg">{label}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
