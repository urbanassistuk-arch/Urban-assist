'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Clock,
  Star,
  CheckCircle2,
  ShieldCheck,
  Tag,
  Calendar,
  ChevronDown,
  ChevronUp,
  ArrowRight,
  SlidersHorizontal,
  Flame,
} from 'lucide-react';
import { pence } from '@urban-assist/lib';
import { Reveal, BeforeAfter, ServiceImage, VideoLoop } from '@urban-assist/ui';
import { hasBanner, hasLoop } from '../../../../../lib/media-manifest';
import type { Subcategory } from '@/lib/services-data';
import { SubcategoryIcon } from '@/components/subcategory-icon';
import { CategoryCartSidebar } from '@/components/services/category-cart-sidebar';
import { SubcategoryJumpMenu } from '@/components/services/subcategory-jump-menu';
import { useCart } from '@/components/cart-context';
import { CANCELLATION_POLICY } from '@urban-assist/utils';

// Transformation categories get a before/after slider — a proven conversion
// pattern for services where the result is visual.
const TRANSFORM_CATEGORIES = new Set(['cleaning', 'gardening', 'painting']);

interface ProviderPreview {
  id: string;
  title: string;
  price_pence: number;
  provider: {
    id: string;
    full_name: string;
    avatar_url: string | null;
    rating_avg: number;
    rating_count: number;
    kyc_status: string;
  };
}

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
  providers: ProviderPreview[];
  faqs: { question: string; answer: string }[];
  /** Real per-category review distribution; null hides the histogram. dist[0] = 5★ … dist[4] = 1★ */
  ratings: { avg: number; count: number; dist: number[] } | null;
}

export function SubcategoryClient({
  category,
  subcategory,
  siblingSubcategories,
  providers,
  faqs,
  ratings,
}: SubcategoryClientProps) {
  // ── States ───────────────────────────────────────────────────
  const { cart, addToCart } = useCart();
  const [isScrolled, setIsScrolled] = React.useState(false);
  const [popularOnly, setPopularOnly] = React.useState(false);
  const [sortBy, setSortBy] = React.useState<'popular' | 'price_low' | 'price_high' | 'duration'>('popular');
  const [priceFilter, setPriceFilter] = React.useState<'all' | 'under25' | '25to50' | 'over50'>('all');
  const [openFaqIndex, setOpenFaqIndex] = React.useState<number | null>(0);
  const heroRef = React.useRef<HTMLElement | null>(null);

  const catColor = category.color ?? '#004E72';

  // Sticky sub-header appears once the hero scrolls out. IO on the hero, not a
  // scroll listener — scroll handlers run every frame and are banned here.
  React.useEffect(() => {
    const el = heroRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => setIsScrolled(!entry.isIntersecting),
      { rootMargin: '-60px 0px 0px 0px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Real social proof only: aggregate what the marketplace actually has.
  // No providers with reviews → no numbers shown.
  const ratingCount = providers.reduce((s, p) => s + (p.provider?.rating_count ?? 0), 0);
  const ratingAvg =
    ratingCount > 0
      ? providers.reduce(
          (s, p) => s + (p.provider?.rating_avg ?? 0) * (p.provider?.rating_count ?? 0),
          0,
        ) / ratingCount
      : null;

  // ── Service Filtering & Sorting ────────────────────────────────
  const filteredServices = React.useMemo(() => {
    let result = [...subcategory.services];

    if (popularOnly) {
      result = result.filter((s) => s.isPopular);
    }

    if (priceFilter === 'under25') {
      result = result.filter((s) => s.minPricePence < 2500);
    } else if (priceFilter === '25to50') {
      result = result.filter((s) => s.minPricePence >= 2500 && s.minPricePence <= 5000);
    } else if (priceFilter === 'over50') {
      result = result.filter((s) => s.minPricePence > 5000);
    }

    if (sortBy === 'popular') {
      result.sort((a, b) => (b.isPopular ? 1 : 0) - (a.isPopular ? 1 : 0));
    } else if (sortBy === 'price_low') {
      result.sort((a, b) => a.minPricePence - b.minPricePence);
    } else if (sortBy === 'price_high') {
      result.sort((a, b) => b.minPricePence - a.minPricePence);
    } else if (sortBy === 'duration') {
      result.sort((a, b) => a.durationMins - b.durationMins);
    }

    return result;
  }, [subcategory.services, popularOnly, priceFilter, sortBy]);

  const scrollToServices = () => {
    const el = document.getElementById('services-grid');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <div className="relative min-h-screen bg-bg">
      {/* ── SECTION 1: STICKY SUB-HEADER (SCROLL DETECTED) ─────── */}
      <div
        className={`fixed inset-x-0 top-0 z-40 border-b border-hairline bg-white/95 backdrop-blur transition duration-base ${
          isScrolled ? 'translate-y-0 opacity-100 shadow-sm' : '-translate-y-full opacity-0 pointer-events-none'
        }`}
      >
        <div className="mx-auto flex max-w-page items-center justify-between px-4 py-2.5 lg:px-6">
          <div className="flex items-center gap-3">
            <span
              className="grid h-9 w-9 place-items-center rounded-xl"
              style={{ background: `${catColor}18` }}
            >
              <SubcategoryIcon
                subSlug={subcategory.slug}
                fallbackIcon={subcategory.icon ?? category.icon}
                imgClassName="h-full w-full rounded-[inherit] object-cover"
                iconClassName="h-4 w-4"
                iconStyle={{ color: catColor }}
              />
            </span>
            <div>
              <p className="text-[14px] font-extrabold text-ink leading-tight">
                {subcategory.name}
              </p>
              <div className="flex items-center gap-2 text-[11px] text-muted">
                {ratingAvg !== null && (
                  <span className="flex items-center gap-0.5 font-bold text-amber-deep">
                    <Star className="h-3 w-3 fill-current" /> {ratingAvg.toFixed(1)}
                  </span>
                )}
                {providers.length > 0 && (
                  <span className="text-success-deep font-semibold">
                    {providers.length} pro{providers.length !== 1 ? 's' : ''} nearby
                  </span>
                )}
              </div>
            </div>
          </div>

          <button
            onClick={scrollToServices}
            className="rounded-xl bg-accent px-4 py-2 text-[13px] font-bold text-on-accent shadow-sm transition hover:bg-accent-hover active:scale-95"
          >
            Book a Service →
          </button>
        </div>
      </div>

      <main className="mx-auto max-w-page px-4 pb-28 pt-6 lg:px-6">
        {/* ── BREADCRUMB & BACK LINK ────────────────────────────── */}
        <div className="flex items-center gap-2 text-xs text-muted mb-3 font-medium flex-wrap">
          <Link href="/" className="inline-block py-1 hover:text-ink transition">Home</Link>
          <span>›</span>
          <Link href="/services" className="inline-block py-1 hover:text-ink transition">Services</Link>
          <span>›</span>
          <Link href={`/services/${category.slug}`} className="inline-block py-1 hover:text-ink transition">
            {category.name}
          </Link>
          <span>›</span>
          <span className="text-ink font-bold">{subcategory.name}</span>
        </div>

        <Link
          href={`/services/${category.slug}`}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-ink mb-4 transition"
        >
          <ArrowLeft className="h-4 w-4" /> Back to {category.name}
        </Link>

        {/* ── SECTION 2: SUBCATEGORY HERO ───────────────────────── */}
        <section ref={heroRef} className="mb-8 rounded-3xl border border-input-border bg-white p-6 shadow-sm lg:p-8">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            {/* Banner art: top band on mobile, side column on lg+. Video-ready:
                ServiceImage renders the designed fallback beneath a transparent
                <video>; drop `<slug>-banner.webp` poster + `<slug>-loop.mp4`
                and this slot becomes a real loop with zero code change. */}
            <div className="order-first w-full shrink-0 overflow-hidden rounded-2xl bg-bg lg:order-last lg:w-[42%] lg:self-center lg:rounded-3xl">
              <div className="relative aspect-[21/9] lg:aspect-[16/10]">
                {/* media-manifest gates both requests: no shipped banner art
                    means the banner variant only 404'd twice per view before
                    falling back to card anyway, and categories without a loop
                    404'd on the poster. Add the files, add the slug to the
                    manifest, and the slot upgrades with no other change. */}
                <ServiceImage
                  slug={category.slug}
                  caption={`${category.name} services`}
                  variant={hasBanner(category.slug) ? 'banner' : 'card'}
                  priority
                  stripeType="B"
                />
                {hasLoop(category.slug) && (
                  <VideoLoop
                    src={`/media/loops/${category.slug}-loop`}
                    className="absolute inset-0 h-full w-full object-cover"
                  />
                )}
              </div>
            </div>

            <div className="flex min-w-0 flex-1 flex-col items-start gap-4">
              <div className="flex items-start gap-4">
                <span
                  className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl shadow-inner"
                  style={{ background: `${catColor}18` }}
                >
                  <SubcategoryIcon
                    subSlug={subcategory.slug}
                    fallbackIcon={subcategory.icon ?? category.icon}
                    imgClassName="h-full w-full rounded-[inherit] object-cover"
                    iconClassName="h-8 w-8"
                    iconStyle={{ color: catColor }}
                  />
                </span>
                <div>
                  <h1 className="text-[28px] font-extrabold text-ink lg:text-[34px] tracking-tight leading-none">
                    {subcategory.name}
                  </h1>
                  <p className="mt-2 text-[14px] text-muted leading-relaxed max-w-2xl">
                    {subcategory.description}
                  </p>
                </div>
              </div>

              {/* Social proof: real marketplace aggregates only, never invented. */}
              <div className="flex flex-wrap items-center gap-3 text-[13px] text-muted">
                {ratingAvg !== null && (
                  <div className="flex items-center gap-1 font-extrabold text-ink bg-amber/10 px-2.5 py-1 rounded-lg">
                    <Star className="h-4 w-4 fill-amber text-amber" />
                    <span>{ratingAvg.toFixed(1)}</span>
                    <span className="text-muted font-normal text-xs">
                      ({ratingCount} review{ratingCount !== 1 ? 's' : ''})
                    </span>
                  </div>
                )}
                <span className="flex items-center gap-1 text-success-deep font-semibold">
                  <ShieldCheck className="h-4 w-4" /> Verified local professionals
                </span>
              </div>

              {/* Key Chips */}
              <div className="flex flex-wrap lg:flex-col gap-2.5 pt-1 border-t lg:border-t-0 border-hairline">
                <div className="flex items-center gap-2 rounded-xl bg-bg px-3.5 py-2 text-[12px] font-semibold text-ink border border-hairline">
                  <CheckCircle2 className="h-4 w-4 text-success-deep" />
                  <span>ID & Background Verified</span>
                </div>
                <div className="flex items-center gap-2 rounded-xl bg-bg px-3.5 py-2 text-[12px] font-semibold text-ink border border-hairline">
                  <Tag className="h-4 w-4 text-accent" />
                  <span>Upfront transparent pricing</span>
                </div>
                <div className="flex items-center gap-2 rounded-xl bg-bg px-3.5 py-2 text-[12px] font-semibold text-ink border border-hairline">
                  <Calendar className="h-4 w-4 text-amber-deep" />
                  <span>Flexible booking &amp; scheduling</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ── UC-style desktop 3-column split: sticky sub-service rail left,
            services center, sticky Cart & Promise sidebar right. */}
        <div className="lg:grid lg:grid-cols-[220px_1fr] xl:grid-cols-[220px_1fr_320px] lg:gap-8 lg:items-start">
          <aside className="hidden lg:block lg:sticky lg:top-24">
            <h2 className="text-xs font-bold text-muted font-mono-utility tracking-wider uppercase">
              In {category.name}
            </h2>
            <ul className="mt-3 space-y-1">
              {[subcategory, ...siblingSubcategories].map((sub) => {
                const isActive = sub.id === subcategory.id;
                return (
                  <li key={sub.id}>
                    <Link
                      href={`/services/${category.slug}/${sub.slug}`}
                      aria-current={isActive ? 'page' : undefined}
                      className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm transition ${
                        isActive
                          ? 'bg-accent/10 font-bold text-accent-deep-hover shadow-sm'
                          : 'font-medium text-muted hover:bg-bg/40 hover:text-ink'
                      }`}
                    >
                      <span
                        className="grid h-7 w-7 shrink-0 place-items-center overflow-hidden rounded-lg"
                        style={{ background: `${catColor}14` }}
                      >
                        <SubcategoryIcon
                          subSlug={sub.slug}
                          fallbackIcon={sub.icon ?? category.icon}
                          imgClassName="h-full w-full rounded-[inherit] object-cover"
                          iconClassName="h-3.5 w-3.5"
                          iconStyle={{ color: catColor }}
                        />
                      </span>
                      <span className="min-w-0 flex-1 truncate">{sub.name}</span>
                      <span className="shrink-0 text-[11px] font-semibold text-muted">
                        {sub.services.length}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </aside>

          <div className="min-w-0">
        {/* ── SECTION 3: QUICK FILTER BAR ───────────────────────── */}
        <section id="services-grid" className="sticky top-0 z-30 mb-6 -mx-4 px-4 py-3 bg-white/95 backdrop-blur border-y border-hairline shadow-sm lg:mx-0 lg:rounded-2xl lg:border lg:px-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="flex items-center gap-1.5 text-[12px] font-bold text-ink mr-1">
                <SlidersHorizontal className="h-3.5 w-3.5 text-accent" /> Filters:
              </span>

              {/* Popular Toggle Pill */}
              <button
                onClick={() => setPopularOnly(!popularOnly)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[12px] font-bold transition ${
                  popularOnly
                    ? 'bg-accent text-on-accent shadow-sm'
                    : 'bg-bg text-ink hover:bg-hairline border border-hairline'
                }`}
              >
                <Flame className={`h-3.5 w-3.5 ${popularOnly ? 'text-on-accent' : 'text-accent'}`} />
                <span>Popular only</span>
              </button>

              {/* Price Filter */}
              <select
                aria-label="Filter by price"
                value={priceFilter}
                onChange={(e) => setPriceFilter(e.target.value as any)}
                className="rounded-xl border border-hairline bg-bg px-3 py-1.5 text-[12px] font-semibold text-ink focus:outline-none focus:ring-2 focus:ring-accent/20 cursor-pointer"
              >
                <option value="all">Price: All</option>
                <option value="under25">Under £25</option>
                <option value="25to50">£25 - £50</option>
                <option value="over50">Over £50</option>
              </select>
            </div>

            {/* Sort Dropdown & Count */}
            <div className="flex items-center gap-3">
              <span className="text-[12px] text-muted font-medium">
                {filteredServices.length} service{filteredServices.length !== 1 ? 's' : ''}
              </span>
              <div className="flex items-center gap-1 text-[12px]">
                <span className="text-muted hidden sm:inline">Sort by:</span>
                <select
                  aria-label="Sort services"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as any)}
                  className="rounded-xl border border-hairline bg-bg px-3 py-1.5 text-[12px] font-bold text-ink focus:outline-none focus:ring-2 focus:ring-accent/20 cursor-pointer"
                >
                  <option value="popular">Most Popular</option>
                  <option value="price_low">Price: Low to High</option>
                  <option value="price_high">Price: High to Low</option>
                  <option value="duration">Fastest Duration</option>
                </select>
              </div>
            </div>
          </div>
        </section>

        {/* ── SECTION 4: SERVICE CARDS GRID ─────────────────────── */}
        <section className="mb-14">
          {filteredServices.length === 0 ? (
            <div className="rounded-2xl border border-hairline bg-white p-8 text-center">
              <p className="text-[15px] font-bold text-ink">No services match your active filters.</p>
              <p className="mt-1 text-[13px] text-muted">Try resetting your filter parameters to view all services.</p>
              <button
                onClick={() => {
                  setPopularOnly(false);
                  setPriceFilter('all');
                  setSortBy('popular');
                }}
                className="mt-4 rounded-xl bg-accent/10 px-4 py-2 text-[13px] font-bold text-accent hover:bg-accent/20 transition"
              >
                Reset filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-2 gap-5">
              {filteredServices.map((service) => {
                const detailUrl = `/services/${category.slug}/${subcategory.slug}/${service.slug}`;
                // Match-only: no providers[0] fallback — quick-adding an
                // arbitrary provider can cart a different service/price than
                // the card shows. No match → the detail page picks the pro.
                const matchingProvider = providers.find((p) =>
                  p.title.toLowerCase().includes(service.name.toLowerCase()),
                );
                const isItemInCart =
                  cart?.title === service.name || (matchingProvider && cart?.id === matchingProvider.id);

                const handleQuickAdd = (e: React.MouseEvent) => {
                  e.preventDefault();
                  if (matchingProvider) {
                    addToCart({
                      id: matchingProvider.id,
                      title: service.name,
                      pricePence: matchingProvider.price_pence || service.minPricePence,
                      durationMins: service.durationMins,
                      providerName: matchingProvider.provider.full_name,
                      providerAvatar: matchingProvider.provider.avatar_url,
                    });
                  } else {
                    window.location.href = detailUrl;
                  }
                };

                return (
                  <div
                    key={service.id}
                    className="group flex flex-col justify-between rounded-2xl border border-input-border bg-white p-4 shadow-sm transition hover:border-accent hover:shadow-md sm:p-5 sm:hover:-translate-y-0.5"
                  >
                    {/* UC-style on mobile: text left, media right. From sm up the
                        card goes vertical with the media on top. */}
                    <div className="flex flex-row-reverse gap-4 sm:flex-col sm:gap-0">
                      <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-bg sm:mb-3 sm:h-auto sm:w-full sm:aspect-[4/3]">
                        <ServiceImage slug={category.slug} caption="" variant="card" />
                        {service.isPopular && (
                          <span className="absolute left-2 top-2 hidden items-center gap-1 rounded-full bg-accent px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wide text-on-accent shadow-sm sm:inline-flex">
                            <Flame className="h-3 w-3 fill-current" /> Popular
                          </span>
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        {service.isPopular && (
                          <span className="mb-1 inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wide text-accent-deep sm:hidden">
                            <Flame className="h-3 w-3 fill-current" /> Popular
                          </span>
                        )}
                        <Link href={detailUrl} className="block transition-colors group-hover:text-accent">
                          <h3 className="text-[15px] font-extrabold leading-tight text-ink sm:text-[16px]">
                            {service.name}
                          </h3>
                        </Link>
                        {/* UC line-item anatomy: two real inclusion bullets beat
                            a prose description; fall back to description when
                            the SKU has no inclusions data. */}
                        {service.inclusions && service.inclusions.length > 0 ? (
                          <ul className="mt-1.5 space-y-1">
                            {service.inclusions.slice(0, 2).map((item) => (
                              <li key={item} className="flex items-start gap-1.5 text-[12px] leading-snug text-muted">
                                <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-success" aria-hidden="true" />
                                <span className="line-clamp-1">{item}</span>
                              </li>
                            ))}
                            <li>
                              <Link
                                href={detailUrl}
                                className="text-[12px] font-bold text-accent-deep transition hover:text-accent"
                              >
                                View details
                              </Link>
                            </li>
                          </ul>
                        ) : (
                          <p className="mt-1.5 line-clamp-2 text-[12px] leading-relaxed text-muted">
                            {service.description}
                          </p>
                        )}
                        <div className="mt-2 flex items-center gap-3 text-[12px] text-muted sm:hidden">
                          <span className="flex items-center gap-1 font-medium">
                            <Clock className="h-3.5 w-3.5" />
                            ~{Math.round((service.durationMins / 60) * 10) / 10} hrs
                          </span>
                          <span className="font-mono-utility text-[13px] font-extrabold text-ink">
                            {pence(service.minPricePence)}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Footer Info & Action */}
                    <div className="mt-4 border-t border-hairline pt-3 sm:mt-5">
                      <div className="mb-3 hidden items-center justify-between sm:flex">
                        <div className="flex items-center gap-1 text-[12px] font-medium text-muted">
                          <Clock className="h-3.5 w-3.5 text-muted" />
                          <span>~{Math.round((service.durationMins / 60) * 10) / 10} hours</span>
                        </div>
                        <div className="text-right">
                          <span className="text-[11px] text-muted">From </span>
                          <span className="font-mono-utility text-[16px] font-extrabold text-ink">
                            {pence(service.minPricePence)}
                          </span>
                        </div>
                      </div>

                      {/* Dual Action Buttons — View details & Quick Add */}
                      <div className="grid grid-cols-2 gap-2">
                        <Link
                          href={detailUrl}
                          className="flex min-h-11 items-center justify-center rounded-xl border border-hairline bg-bg px-3 py-2 text-center text-[12px] font-bold text-ink transition hover:border-muted/30 hover:bg-hairline"
                        >
                          View details
                        </Link>
                        {isItemInCart ? (
                          <Link
                            href="/cart"
                            className="flex min-h-11 items-center justify-center gap-1 rounded-xl bg-success-deep px-3 py-2 text-center text-[12px] font-bold text-white shadow-sm transition hover:brightness-110"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" /> In Cart
                          </Link>
                        ) : (
                          <button
                            type="button"
                            onClick={handleQuickAdd}
                            className="flex min-h-11 items-center justify-center rounded-xl bg-accent px-3 py-2 text-center text-[12px] font-bold text-on-accent shadow-sm transition hover:bg-accent-hover active:scale-[0.98]"
                          >
                            + Add
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
          </div>

          {/* Right Rail: Sticky Cart Summary & Urban Assist Promise */}
          <CategoryCartSidebar categoryName={category.name} />
        </div>

        {/* ── SECTION 4b: BEFORE/AFTER (transformation categories) ── */}
        {TRANSFORM_CATEGORIES.has(category.slug) && (
          <section className="mb-14">
            <div className="mx-auto max-w-2xl text-center mb-6">
              <h2 className="text-[22px] font-extrabold text-ink lg:text-[26px]">
                The {category.name.toLowerCase()} difference
              </h2>
              <p className="mt-1 text-[13px] text-muted">
                Drag the slider to see the kind of result our professionals deliver.
              </p>
            </div>
            <BeforeAfter slug={category.slug} className="mx-auto max-w-xl" />
          </section>
        )}

        {/* ── SECTION 5: PROVIDER PREVIEW STRIP ─────────────────── */}
        {providers.length > 0 && (
          <section className="mb-14">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-[20px] font-extrabold text-ink">
                  Available professionals near you
                </h2>
                <p className="text-[13px] text-muted mt-0.5">
                  {providers.length} verified professional{providers.length !== 1 ? 's' : ''} ready to assist in {category.name}
                </p>
              </div>
              <Link
                href={`/browse?category=${category.slug}`}
                className="hidden sm:inline-flex items-center gap-1 text-[13px] font-bold text-accent hover:text-accent-hover transition"
              >
                See all providers →
              </Link>
            </div>

            {/* Horizontal Scroll Strip */}
            <div className="flex gap-4 overflow-x-auto pb-4 pt-1 scrollbar-none -mx-4 px-4 lg:-mx-6 lg:px-6">
              {providers.map((p) => {
                const count = p.provider?.rating_count ?? 0;
                const rating = count > 0 ? p.provider?.rating_avg ?? 0 : null;
                return (
                  <div
                    key={p.id}
                    className="flex w-64 shrink-0 flex-col justify-between rounded-2xl border border-hairline bg-white p-4 shadow-sm transition hover:border-accent"
                  >
                    <div>
                      <div className="flex items-center gap-3">
                        <div className="h-12 w-12 rounded-full overflow-hidden bg-bg shrink-0 flex items-center justify-center border border-hairline shadow-sm">
                          {p.provider?.avatar_url ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={p.provider.avatar_url} alt="" className="h-full w-full object-cover" />
                          ) : (
                            <span className="text-[16px] font-bold text-ink">
                              {(p.provider?.full_name ?? 'P')[0]}
                            </span>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="font-extrabold text-ink text-[14px] truncate">
                            {p.provider?.full_name ?? 'Verified Professional'}
                          </p>
                          {rating !== null ? (
                            <div className="mt-0.5 flex items-center gap-1 text-[11px] font-bold text-amber-deep">
                              <Star className="h-3.5 w-3.5 fill-current" />
                              <span>{rating.toFixed(1)}</span>
                              <span className="font-normal text-muted">({count} jobs)</span>
                            </div>
                          ) : (
                            <p className="mt-0.5 text-[11px] font-medium text-muted">New to Urban Assist</p>
                          )}
                        </div>
                      </div>

                      <div className="mt-3 border-t border-hairline pt-2.5">
                        <p className="text-[12px] font-bold text-ink truncate">{p.title}</p>
                        <p className="text-[11px] font-semibold text-accent-deep mt-0.5">
                          From {pence(p.price_pence)}
                        </p>
                      </div>
                    </div>

                    <Link
                      href={`/book/${p.id}`}
                      className="mt-4 block rounded-xl bg-bg border border-hairline py-2 text-center text-[12px] font-bold text-ink transition hover:bg-accent hover:text-on-accent hover:border-accent"
                    >
                      Book professional
                    </Link>
                  </div>
                );
              })}

              {/* "See All" Card at end of strip */}
              <Link
                href={`/browse?category=${category.slug}`}
                className="flex w-48 shrink-0 flex-col items-center justify-center rounded-2xl border border-dashed border-hairline bg-white/60 p-6 text-center shadow-sm transition hover:border-accent hover:bg-accent/5 group"
              >
                <div className="grid h-10 w-10 place-items-center rounded-full bg-accent/10 text-accent group-hover:scale-110 transition-transform">
                  <ArrowRight className="h-5 w-5" />
                </div>
                <p className="mt-3 text-[13px] font-bold text-ink group-hover:text-accent">
                  See all {providers.length}+ professionals
                </p>
                <p className="text-[11px] text-muted mt-0.5">Browse profiles & reviews</p>
              </Link>
            </div>
          </section>
        )}

        {/* ── SECTION 5b: RATINGS HISTOGRAM (real data only) ────── */}
        {ratings && (
          <section className="mb-14" aria-labelledby="ratings-title">
            <h2 id="ratings-title" className="text-[20px] font-extrabold text-ink">
              Customer ratings in {category.name.toLowerCase()}
            </h2>
            <div className="mt-4 flex flex-col gap-6 rounded-2xl border border-hairline bg-white p-6 sm:flex-row sm:items-center sm:gap-10">
              <div className="shrink-0">
                <p className="flex items-center gap-2 text-[44px] font-extrabold leading-none tracking-tight text-ink">
                  <Star className="h-8 w-8 fill-amber text-amber" aria-hidden="true" />
                  {ratings.avg.toFixed(2)}
                </p>
                <p className="mt-2 text-[13px] font-medium text-muted">
                  {ratings.count} review{ratings.count !== 1 ? 's' : ''} across completed bookings
                </p>
              </div>
              <dl className="min-w-0 flex-1 space-y-2">
                {ratings.dist.map((n, i) => {
                  const stars = 5 - i;
                  const pct = ratings.count > 0 ? (n / ratings.count) * 100 : 0;
                  return (
                    <div key={stars} className="flex items-center gap-3">
                      <dt className="flex w-8 shrink-0 items-center gap-1 font-mono-utility text-[12px] font-semibold text-charcoal">
                        <Star className="h-3 w-3 fill-amber text-amber" aria-hidden="true" />
                        {stars}
                      </dt>
                      <dd className="flex min-w-0 flex-1 items-center gap-3">
                        <div
                          className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-sunk"
                          role="img"
                          aria-label={`${n} ${stars}-star review${n !== 1 ? 's' : ''}`}
                        >
                          <div className="h-full rounded-full bg-amber" style={{ width: `${pct}%` }} />
                        </div>
                        <span className="w-8 shrink-0 text-right font-mono-utility text-[12px] font-semibold text-muted">
                          {n}
                        </span>
                      </dd>
                    </div>
                  );
                })}
              </dl>
            </div>
          </section>
        )}

        {/* ── SECTION 6: TRUST PILLARS ──────────────────────────── */}
        <section className="mb-14 rounded-3xl border border-input-border bg-white p-6 shadow-sm lg:p-8">
          <div className="text-center max-w-xl mx-auto mb-8">
            <span className="inline-block rounded-full bg-accent/10 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-accent-deep-hover">
              Urban Assist Guarantee
            </span>
            <h2 className="mt-2 text-[22px] font-extrabold text-ink lg:text-[26px]">
              Why book your {subcategory.name.toLowerCase()} with us?
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            {[
              {
                icon: ShieldCheck,
                tint: 'bg-success/10 text-success-deep',
                title: 'Verified & DBS Checked',
                body: 'Every professional undergoes strict identity verification, reference checks, and DBS background screening.',
              },
              {
                icon: Tag,
                tint: 'bg-accent/10 text-accent',
                title: 'Fixed Upfront Pricing',
                body: 'No hidden call-out fees or unexpected charges. Prices are confirmed transparently before you confirm.',
              },
              {
                icon: Calendar,
                tint: 'bg-amber/10 text-amber-deep',
                title: 'Free Cancellation',
                body: CANCELLATION_POLICY,
              },
            ].map((pillar, i) => {
              const PillarIcon = pillar.icon;
              return (
                <Reveal key={pillar.title} index={i}>
                  <div className="flex h-full flex-col items-center text-center p-4 rounded-2xl bg-bg/50 border border-hairline">
                    <span className={`grid h-12 w-12 place-items-center rounded-2xl ${pillar.tint} mb-3`}>
                      <PillarIcon className="h-6 w-6" />
                    </span>
                    <h3 className="text-[15px] font-bold text-ink">{pillar.title}</h3>
                    <p className="mt-1.5 text-[12px] text-muted leading-relaxed">{pillar.body}</p>
                  </div>
                </Reveal>
              );
            })}
          </div>
        </section>

        {/* ── SECTION 7: FAQ ACCORDION ──────────────────────────── */}
        {faqs.length > 0 && (
          <section className="mb-14 max-w-3xl mx-auto">
            <div className="text-center mb-6">
              <h2 className="text-[20px] font-extrabold text-ink lg:text-[24px]">
                Frequently asked questions
              </h2>
              <p className="text-[13px] text-muted mt-1">
                Everything you need to know about {subcategory.name.toLowerCase()}
              </p>
            </div>

            {/* UC-lean rows: one hairline between questions, no icon boxes. */}
            <div className="divide-y divide-hairline border-t border-hairline">
              {faqs.map((faq, index) => {
                const isOpen = openFaqIndex === index;
                return (
                  <div key={index}>
                    <button
                      onClick={() => setOpenFaqIndex(isOpen ? null : index)}
                      aria-expanded={isOpen}
                      className="tap flex w-full items-center justify-between gap-4 py-4 text-left text-[14px] font-bold text-ink transition hover:text-accent-deep"
                    >
                      {faq.question}
                      {isOpen ? (
                        <ChevronUp className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
                      )}
                    </button>
                    {/* Animated open/close: grid-rows 0fr→1fr keeps height
                        transitionable; blanket covers reduced motion. */}
                    <div
                      className={`grid transition-[grid-template-rows] duration-base ease-out-soft ${
                        isOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
                      }`}
                    >
                      <div className="min-h-0 overflow-hidden">
                        <p className="pb-4 text-[13px] leading-relaxed text-muted">{faq.answer}</p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* ── SECTION 8: RELATED SUBCATEGORIES (mobile only — the desktop
            left rail already provides sibling navigation) ─────────── */}
        {siblingSubcategories.length > 0 && (
          <section className="mb-8 lg:hidden">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-[18px] font-extrabold text-ink">
                Also in {category.name}
              </h2>
              <Link
                href={`/services/${category.slug}`}
                className="text-[12px] font-bold text-accent-deep hover:text-accent-deep-hover transition"
              >
                View all {category.name.toLowerCase()} →
              </Link>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
              {siblingSubcategories.map((sibling) => {
                return (
                  <Link
                    key={sibling.id}
                    href={`/services/${category.slug}/${sibling.slug}`}
                    className="group flex flex-col gap-3 rounded-2xl border border-input-border bg-white p-4 shadow-sm transition hover:border-accent hover:shadow-md hover:-translate-y-0.5"
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className="grid h-10 w-10 place-items-center rounded-xl transition-colors group-hover:bg-accent/10"
                        style={{ background: `${catColor}14` }}
                      >
                        <SubcategoryIcon
                          subSlug={sibling.slug}
                          fallbackIcon={sibling.icon ?? category.icon}
                          imgClassName="h-full w-full rounded-[inherit] object-cover"
                          iconClassName="h-5 w-5"
                          iconStyle={{ color: catColor }}
                        />
                      </span>
                      <ArrowRight className="h-4 w-4 text-muted opacity-0 group-hover:opacity-100 group-hover:text-accent transition" />
                    </div>
                    <div>
                      <p className="text-[13px] font-extrabold text-ink group-hover:text-accent transition-colors leading-tight">
                        {sibling.name}
                      </p>
                      <p className="mt-0.5 text-[11px] text-muted font-medium">
                        {sibling.services.length} service{sibling.services.length !== 1 ? 's' : ''}
                      </p>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        )}

        {/* ── MOBILE QUICK JUMP FLOATING MENU (UC parity) ──────── */}
        <SubcategoryJumpMenu
          categorySlug={category.slug}
          categoryName={category.name}
          categoryColor={catColor}
          currentSubSlug={subcategory.slug}
          subcategories={[subcategory, ...siblingSubcategories]}
        />
      </main>
    </div>
  );
}
