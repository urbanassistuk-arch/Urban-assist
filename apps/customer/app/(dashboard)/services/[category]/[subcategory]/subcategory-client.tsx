'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  CircleHelp,
  Clock,
  Flame,
  Headphones,
  ShieldCheck,
  SlidersHorizontal,
  Star,
  WalletCards,
} from 'lucide-react';
import { ArcticonIcon, BeforeAfter, toast } from '@urban-assist/ui';
import type { ServiceItem, Subcategory } from '@/lib/services-data';
import { ARCTICON_BY_SUB, SubcategoryIcon } from '@/components/subcategory-icon';
import { CategoryCartSidebar } from '@/components/services/category-cart-sidebar';
import { MobileBookingSummary } from '@/components/services/mobile-booking-summary';
import { useCart } from '@/components/cart-context';
import { 
CANCELLATION_POLICY, formatDuration, formatRating, penceCompact } from '@urban-assist/utils';

const TRANSFORM_CATEGORIES = new Set(['cleaning', 'gardening', 'painting']);

interface SubcategoryClientProps {
  category: {
    id: string;
    slug: string;
    name: string;
    description: string;
    icon: string;
    color?: string;
  };
  subcategory: Subcategory;
  siblingSubcategories: Subcategory[];
  faqs: { question: string; answer: string }[];
  ratings: { avg: number; count: number; dist: number[] } | null;
}

type QuickFilter = 'all' | 'popular' | 'budget' | 'premium' | 'fastest';
type SortBy = 'popular' | 'price_low' | 'price_high' | 'duration';

const QUICK_FILTERS: { id: QuickFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'popular', label: 'Popular' },
  { id: 'budget', label: 'Budget' },
  // "Premium" is chef positioning elsewhere; here it is a price-≥-median chip,
  // so it says what it filters by.
  { id: 'premium', label: 'Higher price' },
  { id: 'fastest', label: 'Fastest' },
];

/** One editorial badge, data-driven — no hard-coded slug map. */
function serviceBadge(service: ServiceItem) {
  return service.isPopular ? 'Popular' : null;
}

export function SubcategoryClient({
  category,
  subcategory,
  siblingSubcategories,
  faqs,
  ratings,
}: SubcategoryClientProps) {
  const { cart, addons, addToCart, addAddon, removeAddon } = useCart();
  const [quickFilter, setQuickFilter] = React.useState<QuickFilter>('all');
  const [sortBy, setSortBy] = React.useState<SortBy>('popular');
  const [openFaqIndex, setOpenFaqIndex] = React.useState<number | null>(null);

  const allSubcategories = [subcategory, ...siblingSubcategories].sort(
    (a, b) => a.sortOrder - b.sortOrder,
  );
  const minPrice = Math.min(...subcategory.services.map((service) => service.minPricePence));
  const minDuration = Math.min(...subcategory.services.map((service) => service.durationMins));
  const maxDuration = Math.max(...subcategory.services.map((service) => service.durationMins));
  const popularService =
    subcategory.services.find((service) => service.isPopular) ?? subcategory.services[0];
  const popularServiceHref = popularService
    ? `/services/${category.slug}/${subcategory.slug}/${popularService.slug}`
    : undefined;

  const displayRating = ratings?.avg ?? null;
  const displayRatingCount = ratings?.count ?? 0;

  const filteredServices = React.useMemo(() => {
    let result = [...subcategory.services];
    const prices = result.map((service) => service.minPricePence).sort((a, b) => a - b);
    const medianPrice = prices[Math.floor(prices.length / 2)] ?? 0;

    if (quickFilter === 'popular') {
      result = result.filter((service) => service.isPopular);
    } else if (quickFilter === 'budget') {
      result = result.filter((service) => service.minPricePence <= medianPrice);
    } else if (quickFilter === 'premium') {
      result = result.filter((service) => service.minPricePence >= medianPrice);
    } else if (quickFilter === 'fastest') {
      const fastest = Math.min(...result.map((service) => service.durationMins));
      result = result.filter((service) => service.durationMins === fastest);
    }

    if (sortBy === 'popular') {
      result.sort((a, b) => Number(Boolean(b.isPopular)) - Number(Boolean(a.isPopular)));
    } else if (sortBy === 'price_low') {
      result.sort((a, b) => a.minPricePence - b.minPricePence);
    } else if (sortBy === 'price_high') {
      result.sort((a, b) => b.minPricePence - a.minPricePence);
    } else {
      result.sort((a, b) => a.durationMins - b.durationMins);
    }

    return result;
  }, [quickFilter, sortBy, subcategory.services]);

  const resetFilters = () => {
    setQuickFilter('all');
    setSortBy('popular');
  };

  return (
    // A div, not <main>: AppShell already renders the page's one
    // <main id="main-content"> and this sits inside it.
    <div className="min-h-dvh bg-bg pb-32 xl:pb-20">
      <div className="mx-auto max-w-page px-4 pt-4 lg:px-6 lg:pt-6">
        <nav aria-label="Breadcrumb" className="hidden sm:block">
          <ol className="flex items-center gap-2 text-xs font-medium text-muted">
            <li>
              <Link
                href="/services"
                className="tap inline-flex items-center hover:text-ink"
              >
                Services
              </Link>
            </li>
            <li aria-hidden="true">/</li>
            <li>
              <Link
                href={`/services/${category.slug}`}
                className="tap inline-flex items-center hover:text-ink"
              >
                {category.name}
              </Link>
            </li>
            <li aria-hidden="true">/</li>
            <li>
              <span aria-current="page" className="font-bold text-ink">
                {subcategory.name}
              </span>
            </li>
          </ol>
        </nav>

        <Link
          href={`/services/${category.slug}`}
          className="tap -ml-2 inline-flex min-h-12 items-center gap-1.5 px-2 text-body-sm font-semibold text-muted transition hover:text-ink"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to {category.name}
        </Link>

        <section className="mt-2 rounded-3xl border border-hairline bg-white px-5 py-6 shadow-card sm:px-7 sm:py-7 lg:px-9">
          <div className="flex items-start gap-4">
            <span className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-2xl bg-surface-sunk">
              <SubcategoryIcon
                subSlug={subcategory.slug}
                fallbackIcon={subcategory.icon ?? category.icon}
                imgClassName="h-full w-full object-cover"
                iconClassName="h-7 w-7 text-accent-deep"
              />
            </span>
            <div className="min-w-0 flex-1">
              <h1 className="text-balance text-title-md font-extrabold leading-[1.08] text-ink sm:text-display-xs">
                {subcategory.name}
              </h1>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-muted sm:text-body">
                {subcategory.description}
              </p>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-hairline pt-4 text-meta text-muted sm:text-body-sm">
            {displayRating !== null ? (
              <span className="inline-flex items-center gap-1 font-bold text-ink">
                <Star className="h-4 w-4 fill-amber text-amber" aria-hidden="true" />
                {formatRating(displayRating)}
                <span className="font-normal text-muted">({displayRatingCount} reviews)</span>
              </span>
            ) : null}
            <span>
              From <strong className="font-mono-utility text-ink">{penceCompact(minPrice)}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              {formatDuration(minDuration)}–{formatDuration(maxDuration)}
            </span>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-2 lg:grid-cols-4">
            {[
              { icon: BadgeCheck, label: 'Verified professionals' },
              { icon: ShieldCheck, label: 'ID checked' },
              { icon: WalletCards, label: 'Upfront pricing' },
              { icon: CalendarClock, label: 'Flexible scheduling' },
            ].map(({ icon: Icon, label }) => (
              <div
                key={label}
                className="flex min-h-12 items-center gap-2 rounded-xl bg-surface-sunk px-3 text-caption font-semibold text-ink sm:text-meta"
              >
                <Icon className="h-4 w-4 shrink-0 text-success-deep" aria-hidden="true" />
                <span>{label}</span>
              </div>
            ))}
          </div>
        </section>

        <nav
          aria-label={`Services in ${category.name}`}
          tabIndex={0}
          className="-mx-4 mt-5 overflow-x-auto px-4 pb-2 scrollbar-none lg:mx-0 lg:px-0"
        >
          <div className="flex min-w-max gap-2">
            {allSubcategories.map((item) => {
              const active = item.id === subcategory.id;
              return (
                <Link
                  key={item.id}
                  href={`/services/${category.slug}/${item.slug}`}
                  aria-current={active ? 'page' : undefined}
                  className={`tap flex min-h-12 snap-start items-center gap-2 rounded-xl border px-3.5 transition ${
                    active
                      ? 'border-accent bg-accent text-on-accent shadow-card'
                      : 'border-hairline bg-white text-ink hover:border-accent/40'
                  }`}
                >
                  <ArcticonIcon
                    name={ARCTICON_BY_SUB[item.slug] ?? 'home'}
                    className="h-4 w-4 shrink-0"
                  />
                  <span className="text-meta font-bold">{item.name}</span>
                  <span className={`text-caption ${active ? 'text-on-accent/80' : 'text-muted'}`}>
                    {item.services.length}
                  </span>
                </Link>
              );
            })}
          </div>
        </nav>

        <div className="mt-6 xl:grid xl:grid-cols-[minmax(0,1fr)_340px] xl:items-start xl:gap-8">
          <div className="min-w-0">
            <section className="sticky top-0 z-30 -mx-4 border-y border-hairline bg-white/95 px-4 py-3 backdrop-blur sm:rounded-2xl sm:border xl:top-20 xl:mx-0">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div tabIndex={0} aria-label="Quick filters" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 scrollbar-none">
                  {QUICK_FILTERS.map((filter) => (
                    <button
                      key={filter.id}
                      type="button"
                      onClick={() => setQuickFilter(filter.id)}
                      aria-pressed={quickFilter === filter.id}
                      className={`tap shrink-0 rounded-full border px-3.5 text-meta font-bold transition ${
                        quickFilter === filter.id
                          ? 'border-accent bg-accent text-on-accent'
                          : 'border-hairline bg-bg text-charcoal hover:border-accent/40'
                      }`}
                    >
                      {filter.label}
                    </button>
                  ))}
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span aria-live="polite" className="text-meta font-medium text-muted">
                    {filteredServices.length} service{filteredServices.length === 1 ? '' : 's'}
                  </span>
                  <label className="flex items-center gap-2 text-meta font-semibold text-muted">
                    <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
                    <span className="sr-only sm:not-sr-only">Sort</span>
                    <select
                      value={sortBy}
                      onChange={(event) => setSortBy(event.target.value as SortBy)}
                      className="h-11 rounded-xl border border-hairline bg-bg px-3 font-bold text-ink outline-none focus:border-accent"
                    >
                      <option value="popular">Most popular</option>
                      <option value="price_low">Lowest price</option>
                      <option value="price_high">Highest price</option>
                      <option value="duration">Fastest</option>
                    </select>
                  </label>
                </div>
              </div>
            </section>

            <section
              id="services-list"
              aria-labelledby="services-list-title"
              className="mt-5 space-y-3"
            >
              <h2 id="services-list-title" className="sr-only">
                Choose a {subcategory.name.toLowerCase()} service
              </h2>
              {filteredServices.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-hairline bg-white px-6 py-12 text-center">
                  <p className="text-body font-extrabold text-ink">
                    No services match this filter
                  </p>
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="tap mt-3 text-body-sm font-bold text-accent-deep"
                  >
                    Reset filters
                  </button>
                </div>
              ) : (
                filteredServices.map((service) => {
                  const detailUrl = `/services/${category.slug}/${subcategory.slug}/${service.slug}`;
                  const selected = cart?.id === service.id;
                  const added = addons.some((a) => a.id === service.id);
                  const badge = serviceBadge(service);
                  const item = {
                    id: service.id,
                    selectionType: 'service_sku' as const,
                    title: service.name,
                    pricePence: service.minPricePence,
                    durationMins: service.durationMins,
                    categoryId: category.id,
                    subcategoryId: subcategory.id,
                  };

                  const addService = async () => {
                    // Same category as the primary: it joins the booking as an add-on.
                    // Different category (or no primary): it becomes the primary, and
                    // replacing an existing pick is said out loud with a way back.
                    if (cart && cart.categoryId === category.id && cart.id !== service.id) {
                      if (addAddon(item)) toast.success(`Added “${service.name}” to your booking.`);
                      return;
                    }
                    const replaced = cart && cart.id !== service.id ? cart : null;
                    await addToCart(item);
                    if (replaced) {
                      toast.action(`Replaced “${replaced.title}” with “${service.name}”.`, {
                        label: 'Undo',
                        onClick: () => void addToCart(replaced),
                      });
                    }
                  };

                  return (
                    <article
                      key={service.id}
                      // Row variant: border hover only — no lift/shadow-hero
                      // because these cards contain primary action buttons.
                      className={`rounded-2xl border bg-white p-4 shadow-card transition duration-base sm:p-5 ${
                        selected
                          ? 'border-accent ring-2 ring-accent/10'
                          : 'border-hairline hover:border-accent/40'
                      }`}
                    >
                      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_180px] sm:items-center">
                        <div className="min-w-0">
                          <div className="flex items-start gap-3">
                            <span className="grid h-24 w-24 shrink-0 place-items-center overflow-hidden rounded-xl bg-surface-sunk text-accent-deep sm:h-32 sm:w-32">
                              <SubcategoryIcon
                                serviceSlug={service.slug}
                                subSlug={subcategory.slug}
                                fallbackIcon={subcategory.icon ?? category.icon}
                                imgClassName="h-full w-full object-cover"
                                iconClassName="h-7 w-7"
                              />
                            </span>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <h3 className="text-base font-extrabold text-ink sm:text-lead">
                                  {service.name}
                                </h3>
                                {badge ? (
                                  <span className="inline-flex items-center gap-1 rounded-md bg-accent/15 px-2 py-1 text-caption font-extrabold uppercase text-accent-deep-hover">
                                    {service.isPopular ? (
                                      <Flame className="h-3 w-3" aria-hidden="true" />
                                    ) : null}
                                    {badge}
                                  </span>
                                ) : null}
                              </div>
                              <p className="mt-1 line-clamp-2 text-body-sm leading-5 text-muted">
                                {service.description}
                              </p>
                            </div>
                          </div>

                          {service.inclusions?.length ? (
                            <ul className="mt-4 hidden gap-x-5 gap-y-2 text-meta text-muted sm:grid sm:grid-cols-2">
                              {service.inclusions.slice(0, 4).map((item) => (
                                <li key={item} className="flex items-start gap-1.5">
                                  <Check
                                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success-deep"
                                    aria-hidden="true"
                                  />
                                  <span className="line-clamp-1">{item}</span>
                                </li>
                              ))}
                            </ul>
                          ) : null}

                          <details className="mt-3 sm:hidden">
                            <summary className="tap inline-flex cursor-pointer list-none items-center text-meta font-bold text-accent-deep">
                              What&apos;s included{' '}
                              <ChevronDown className="ml-1 h-3.5 w-3.5" aria-hidden="true" />
                            </summary>
                            <p className="pb-2 text-meta leading-5 text-muted">
                              {service.inclusions?.slice(0, 3).join(' · ') || service.description}
                            </p>
                            <Link
                              href={detailUrl}
                              className="tap inline-flex items-center text-meta font-bold text-accent-deep"
                            >
                              View details
                            </Link>
                          </details>
                        </div>

                        <div className="border-t border-hairline pt-4 sm:border-l sm:border-t-0 sm:pl-5 sm:pt-0">
                          <div className="flex items-end justify-between gap-4 sm:block sm:text-right">
                            <div>
                              <p className="inline-flex items-center gap-1.5 text-meta text-muted">
                                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                                {formatDuration(service.durationMins)}
                              </p>
                              {/* The SKU price, not a floor: checkout charges
                                  min_price_pence, so "From" was a contradiction
                                  of the "Fixed upfront price" claim below. */}
                              <p className="mt-1 font-mono-utility text-title-xs font-extrabold tabular-nums text-ink">
                                {penceCompact(service.minPricePence)}
                              </p>
                            </div>
                            {selected ? (
                              <Link
                                href="/cart"
                                className="tap inline-flex min-h-12 items-center justify-center gap-1.5 rounded-xl bg-success-deep px-4 text-body-sm font-bold text-white sm:mt-4 sm:w-full"
                              >
                                <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> Selected
                              </Link>
                            ) : added ? (
                              <button
                                type="button"
                                onClick={() => removeAddon(service.id)}
                                aria-label={`Remove ${service.name} from booking`}
                                className="tap inline-flex min-h-12 items-center justify-center gap-1.5 rounded-xl border border-success-deep px-4 text-body-sm font-bold text-success-deep sm:mt-4 sm:w-full"
                              >
                                <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> Added
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={addService}
                                className="tap inline-flex min-h-12 items-center justify-center rounded-xl bg-accent px-5 text-body-sm font-bold text-on-accent shadow-card transition hover:bg-accent-hover active:scale-[0.98] sm:mt-4 sm:w-full"
                              >
                                {cart && cart.categoryId === category.id ? 'Add to booking' : 'Add service'}
                              </button>
                            )}
                          </div>
                          <Link
                            href={detailUrl}
                            className="tap mt-2 hidden items-center justify-center text-meta font-bold text-accent-deep sm:flex"
                          >
                            View details
                          </Link>
                        </div>
                      </div>
                    </article>
                  );
                })
              )}
            </section>
          </div>

          <CategoryCartSidebar
            categoryName={category.name}
            popularServiceHref={popularServiceHref}
          />
        </div>

        <div className="mt-16 grid gap-6 lg:grid-cols-2 lg:items-start">
          {TRANSFORM_CATEGORIES.has(category.slug) ? (
            <section aria-labelledby="results-title">
              <p className="font-mono-utility text-caption font-semibold uppercase tracking-[0.14em] text-accent-deep">
                Real results
              </p>
              <h2 id="results-title" className="mt-1 text-title-sm font-extrabold text-ink">
                See the difference
              </h2>
              <p className="mt-1 text-body-sm leading-5 text-muted">
                Drag the slider to compare before and after.
              </p>
              <BeforeAfter slug={category.slug} className="mt-5" />
            </section>
          ) : null}

          {ratings ? (
            <section
              aria-labelledby="ratings-title"
              className="rounded-3xl border border-hairline bg-white p-6 shadow-card"
            >
              <p className="font-mono-utility text-caption font-semibold uppercase tracking-[0.14em] text-accent-deep">
                Completed bookings
              </p>
              <h2 id="ratings-title" className="mt-1 text-title-sm font-extrabold text-ink">
                Customer ratings
              </h2>
              <div className="mt-5 flex items-end gap-3">
                <Star className="h-8 w-8 fill-amber text-amber" aria-hidden="true" />
                <span className="font-mono-utility text-[42px] font-extrabold leading-none text-ink">
                  {formatRating(ratings.avg)}
                </span>
                <span className="pb-1 text-meta text-muted">{ratings.count} reviews</span>
              </div>
              <dl className="mt-6 space-y-2">
                {ratings.dist.map((count, index) => {
                  const stars = 5 - index;
                  const percentage = ratings.count ? (count / ratings.count) * 100 : 0;
                  return (
                    <div key={stars} className="flex items-center gap-3">
                      <dt className="w-7 text-meta font-semibold text-muted">{stars}★</dt>
                      <dd className="flex min-w-0 flex-1 items-center gap-3">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-sunk">
                          <div
                            className="h-full rounded-full bg-amber"
                            style={{ width: `${percentage}%` }}
                          />
                        </div>
                        <span className="w-7 text-right font-mono-utility text-caption text-muted">
                          {count}
                        </span>
                      </dd>
                    </div>
                  );
                })}
              </dl>
            </section>
          ) : null}
        </div>

        <section className="mt-16" aria-labelledby="standards-title">
          <div className="max-w-2xl">
            <p className="font-mono-utility text-caption font-semibold uppercase tracking-[0.14em] text-accent-deep">
              Booking standards
            </p>
            <h2 id="standards-title" className="mt-1 text-2xl font-extrabold text-ink">
              What every booking includes
            </h2>
          </div>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                icon: BadgeCheck,
                title: 'Identity verified',
                body: 'Professionals complete identity checks before taking bookings.',
              },
              {
                icon: WalletCards,
                title: 'Fixed upfront price',
                body: 'The price on the card is the price at checkout.',
              },
              { icon: CalendarClock, title: 'Flexible cancellation', body: CANCELLATION_POLICY },
              {
                icon: Headphones,
                title: 'Support follow-up',
                body: 'Tell us from the booking screen if the result needs review.',
              },
            ].map(({ icon: Icon, title, body }) => (
              <div
                key={title}
                className="rounded-2xl border border-hairline bg-white p-5 shadow-card"
              >
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-surface-sunk text-accent-deep">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <h3 className="mt-4 text-body font-extrabold text-ink">{title}</h3>
                <p className="mt-1 text-meta leading-5 text-muted">{body}</p>
              </div>
            ))}
          </div>
        </section>

        {faqs.length ? (
          <section className="mx-auto mt-16 max-w-3xl" aria-labelledby="faq-title">
            <div className="flex items-start gap-3">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-surface-sunk text-accent-deep">
                <CircleHelp className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <h2 id="faq-title" className="text-title-sm font-extrabold text-ink">
                  Frequently asked questions
                </h2>
                <p className="mt-1 text-body-sm text-muted">Booking, pricing and what to expect.</p>
              </div>
            </div>
            <div className="mt-5 divide-y divide-hairline border-y border-hairline">
              {faqs.map((faq, index) => {
                const open = openFaqIndex === index;
                return (
                  <div key={faq.question}>
                    <button
                      type="button"
                      onClick={() => setOpenFaqIndex(open ? null : index)}
                      aria-expanded={open}
                      className="tap flex min-h-14 w-full items-center justify-between gap-4 py-3 text-left text-sm font-bold text-ink"
                    >
                      {faq.question}
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 text-muted transition-transform ${open ? 'rotate-180' : ''}`}
                        aria-hidden="true"
                      />
                    </button>
                    <div
                      className={`grid transition-[grid-template-rows] duration-base ${open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}
                    >
                      <div className="min-h-0 overflow-hidden">
                        <p className="pb-4 text-body-sm leading-6 text-muted">{faq.answer}</p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            <Link
              href="/help"
              className="tap mt-4 inline-flex min-h-12 items-center gap-1.5 text-body-sm font-bold text-accent-deep"
            >
              Get booking support <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </section>
        ) : null}
      </div>

      <MobileBookingSummary />
    </div>
  );
}
