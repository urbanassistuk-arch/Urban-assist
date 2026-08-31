'use client';

// Mobile home, structured after Urban Company's app home: utility-first — the
// sticky header (location + search) leads straight into the category grid, the
// old full-height intro is demoted to an editorial hero card in the feed, and
// photo-led service rails alternate with promo cards. Skinned entirely in
// Urban Assist tokens. Rendered only for mobile user agents (see lib/device.ts).

import {
  ArrowRight,
  BadgePoundSterling,
  CalendarCheck2,
  ChevronDown,
  Grid3X3,
  Hammer,
  LifeBuoy,
  Lock,
  MapPin,
  Quote,
  ShieldCheck,
  Sparkles,
  Star,
  Wrench,
} from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { ArcticonIcon, Logo, PromoBanner, Reveal, ServiceImage } from '@urban-assist/ui';
import { pence } from '@urban-assist/lib';
import type {
  HomepageCategory,
  HomepageData,
  HomepagePro,
  HomepageReview,
  HomepageService,
} from '../lib/homepage-data';
import { PostcodeGate } from './postcode-gate';
import { ChefBanner } from './chef-banner';
import { ARCTICON_BY_CATEGORY } from './subcategory-icon';
import { ReviewAvatar } from './review-avatar';
import { BecomeProviderSection } from './become-provider-section';
import { GradientCard } from './ui/gradient-card';
import { WHY_US_REASONS } from './why-us-reasons';

interface MobileHomeProps {
  data: HomepageData;
  nearYou?: boolean;
}

function SectionHeading({
  title,
  href,
  hrefLabel = 'See all',
}: {
  title: string;
  href?: string;
  hrefLabel?: string;
}) {
  return (
    <div className="mb-3 flex items-center justify-between gap-4">
      <h2 className="text-[22px] font-extrabold leading-tight tracking-[-0.02em] text-ink">
        {title}
      </h2>
      {href && (
        <Link
          href={href}
          className="tap shrink-0 rounded-lg border border-hairline bg-white px-3 py-1.5 text-[12px] font-bold text-ink transition active:scale-[0.98]"
        >
          {hrefLabel}
        </Link>
      )}
    </div>
  );
}

/** UC-style editorial hero card: the brand moment demoted from a 62dvh cover
    to a rounded card in the feed, so categories lead the page. PostcodeGate
    stays — it is the guest-first funnel; the header chip alone is too quiet
    for a first visit. No video asset exists and autoplay loops are banned. */
function HeroCard() {
  const promos = [
    {
      label: 'Fix a leaking tap',
      meta: 'Plumbing repairs',
      href: '/services/plumbing/plumbing-repairs/tap-repair',
      icon: Wrench,
    },
    {
      label: 'End-of-tenancy clean',
      meta: 'Deposit-ready',
      href: '/services/cleaning/home-cleaning/end-of-tenancy-cleaning',
      icon: Sparkles,
    },
    {
      label: 'Flat-pack assembly',
      meta: 'Handyman visit',
      href: '/services/handyman/furniture-assembly',
      icon: Hammer,
    },
  ];

  return (
    <section className="bg-bg px-4 pb-2 pt-1" aria-label="Book a home service">
      <Reveal>
        <div className="relative overflow-hidden rounded-2xl bg-ink text-white">
          <Image
            src="/images/services/cleaning-card.webp"
            alt=""
            fill
            priority
            sizes="100vw"
            className="object-cover object-top"
          />
          {/* Legibility gradient: art shows through up top, content sits on near-solid ink */}
          <div
            aria-hidden
            className="absolute inset-0 bg-gradient-to-b from-ink/30 via-ink/70 to-ink"
          />
          <div className="relative px-4 pb-5 pt-14">
            <p className="flex items-center gap-1.5 font-mono-utility text-[11px] font-semibold uppercase tracking-[0.14em] text-amber">
              <MapPin className="h-4 w-4" aria-hidden="true" />
              London &amp; the South East
            </p>
            <p className="mt-2 max-w-[18rem] text-[24px] font-extrabold leading-[1.1] tracking-[-0.03em] text-white text-balance">
              What needs sorting at home?
            </p>
            <PostcodeGate variant="compact" className="mt-3.5" placeholder="e.g. SW1A 1AA" />
            <p className="mt-2 text-[12px] leading-5 text-footer-muted">
              Enter your postcode to see services and availability nearby.
            </p>
            <Link
              href="/services"
              className="tap mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-accent px-5 py-3 text-[14px] font-bold text-on-accent transition-colors hover:bg-accent-hover active:scale-[0.99]"
            >
              Browse services near you <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </Reveal>

      {/* Promo strip: the quick-action deep links, compact, swipeable. Manual
          scroll, not auto — the design system bans auto-playing carousels. */}
      <div className="-mx-4 mt-3 flex snap-x snap-mandatory gap-2.5 overflow-x-auto px-4 scrollbar-none">
        {promos.map(({ label, meta, href, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            className="tap flex w-[200px] shrink-0 snap-start items-center gap-3 rounded-xl border border-hairline bg-white px-3.5 py-3 transition active:scale-[0.98]"
          >
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-bg text-ink">
              <Icon className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-[13px] font-bold leading-4 text-charcoal">
                {label}
              </span>
              <span className="block text-[11px] leading-4 text-muted">{meta}</span>
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}

/** Editorial layer, UC promo-card pattern: solid brand fill, badge chip, art,
    pill CTA. Fills come from the three legal promo fills only (DESIGN §2.4).
    Curated in code, not invented — every card is a bookable destination. */
function Spotlight() {
  const items = [
    {
      title: 'End-of-tenancy essentials',
      copy: 'Deposit-ready cleaning, guaranteed thorough.',
      badge: 'Deposit-ready',
      href: '/services/cleaning/home-cleaning/end-of-tenancy-cleaning',
      artSlug: 'cleaning',
      // Marine-600 fill, white text (9.0:1)
      card: 'bg-brand text-white',
      badgeCls: 'bg-ink/70 text-white',
      copyCls: 'text-white/80',
      cta: 'bg-white text-ink',
    },
    {
      title: 'Emergency plumbing',
      copy: 'Burst pipe or blocked drain? Book an urgent visit.',
      badge: 'Urgent visits',
      href: '/services/plumbing/emergency-plumbing',
      artSlug: 'plumbing',
      // Ink-900 fill, white text (15.3:1)
      card: 'bg-ink text-white',
      badgeCls: 'bg-ink/70 text-white',
      copyCls: 'text-footer-muted',
      cta: 'bg-white text-ink',
    },
    {
      title: 'Summer garden tidy',
      copy: 'Lawn, hedges and clearance while the sun lasts.',
      badge: 'Seasonal',
      href: '/services/gardening/garden-maintenance',
      artSlug: 'gardening',
      // Ember-100 fill, Ink text
      card: 'bg-accent/15 text-ink',
      badgeCls: 'bg-ink text-white',
      copyCls: 'text-muted',
      cta: 'bg-ink text-white',
    },
  ];

  return (
    <section className="bg-surface-sunk px-4 py-6" aria-labelledby="spotlight-title">
      <div id="spotlight-title" className="contents">
        <SectionHeading title="In the spotlight" />
      </div>
      <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 scrollbar-none">
        {items.map((item, i) => (
          <Link
            key={item.href}
            href={item.href}
            className="tap group w-[280px] shrink-0 snap-start transition active:scale-[0.98]"
          >
            <Reveal index={i} className="h-full">
              <div className={`flex h-full flex-col overflow-hidden rounded-2xl ${item.card}`}>
                <div className="relative aspect-[16/9] overflow-hidden [&_img]:transition-transform [&_img]:duration-base [&_img]:ease-out-soft group-active:[&_img]:scale-105">
                  <ServiceImage slug={item.artSlug} caption="" variant="card" />
                  <span
                    className={`absolute left-3 top-3 rounded-md px-2 py-1 text-[11px] font-bold uppercase tracking-[0.08em] backdrop-blur-sm ${item.badgeCls}`}
                  >
                    {item.badge}
                  </span>
                </div>
                <div className="flex flex-1 flex-col px-4 pb-4 pt-3.5">
                  <p className="text-[15px] font-extrabold leading-5">{item.title}</p>
                  <p className={`mt-1 flex-1 text-[12px] leading-4 ${item.copyCls}`}>{item.copy}</p>
                  <span
                    className={`mt-3 inline-flex w-fit items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12px] font-bold ${item.cta}`}
                  >
                    Book now <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                </div>
              </div>
            </Reveal>
          </Link>
        ))}
      </div>
    </section>
  );
}

/** Rated, approved pros from the live DB. Renders nothing until real pros with
    reviews exist — a fabricated pro on a trust surface is worse than no section. */
function TopPros({ pros, nearYou }: { pros: HomepagePro[]; nearYou: boolean }) {
  if (pros.length === 0) return null;

  const displayName = (name: string) => {
    const [first, ...rest] = name.trim().split(/\s+/);
    const last = rest.at(-1);
    return last ? `${first} ${last[0]}.` : first;
  };

  return (
    <section className="bg-bg px-4 py-6" aria-labelledby="top-pros-title">
      <div id="top-pros-title" className="contents">
        <SectionHeading title={nearYou ? 'Top-rated pros near you' : 'Top-rated pros'} />
      </div>
      <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 scrollbar-none">
        {pros.map((pro, i) => (
          <Link
            key={pro.id}
            href={`/providers/${pro.id}`}
            className="tap w-[160px] shrink-0 snap-start transition active:scale-[0.98]"
          >
            <Reveal index={i}>
              <div className="flex flex-col items-center rounded-2xl border border-hairline bg-white px-4 py-5 text-center">
                <ReviewAvatar name={pro.name} src={pro.avatarUrl} className="h-14 w-14 text-[16px]" />
                <p className="mt-3 line-clamp-1 text-[14px] font-bold text-charcoal">
                  {displayName(pro.name)}
                </p>
                <p className="mt-1 flex items-center gap-1 text-[12px] font-semibold text-muted">
                  <Star className="h-3.5 w-3.5 fill-amber text-amber" aria-hidden="true" />
                  {pro.ratingAvg.toFixed(1)}
                  <span>({pro.ratingCount})</span>
                </p>
                <p className="mt-1.5 flex items-center gap-1 text-[11px] font-bold text-success-deep">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  Vetted
                </p>
              </div>
            </Reveal>
          </Link>
        ))}
      </div>
    </section>
  );
}

function TrustStrip() {
  const promises = [
    { label: 'Vetted pros', icon: ShieldCheck },
    { label: 'Fixed prices', icon: BadgePoundSterling },
    { label: 'Easy booking', icon: CalendarCheck2 },
  ];

  return (
    <section className="border-b border-hairline bg-white px-4 py-3" aria-label="Urban Assist promise">
      <ul className="grid grid-cols-3 gap-2">
        {promises.map(({ label, icon: Icon }) => (
          <li key={label} className="flex min-w-0 items-center justify-center gap-1.5 text-center">
            <Icon className="h-4 w-4 shrink-0 text-success-deep" aria-hidden="true" />
            <span className="text-[11px] font-bold leading-4 text-ink">{label}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** UC-style category card: icon tiles in one white card, price chip per tile. */
function ServiceCategories({ categories }: { categories: HomepageCategory[] }) {
  const visibleCategories = categories.slice(0, 8);

  if (visibleCategories.length === 0) return null;

  return (
    // UC mobile: tiles sit directly on the white band that continues from the
    // header — no card box around the grid.
    <section className="bg-white px-4 pb-5 pt-3" aria-labelledby="mobile-categories-title">
      <h2 id="mobile-categories-title" className="sr-only">
        Services for your home
      </h2>
      <Reveal>
        <div className="grid grid-cols-3 gap-x-2 gap-y-4">
            {visibleCategories.map((category) => (
              <Link
                key={category.id}
                href={`/services/${category.slug}`}
                className="tap group flex min-w-0 flex-col items-center gap-1.5 text-center transition active:scale-[0.98]"
              >
                {/* Flat Arcticon on a token tile — one icon language with the
                    rest of the system; the 3D render pack was off-brand at the
                    first screen. Optional per-category tint from DB color
                    (palette-v2-constrained 6-digit hex) at 8% alpha. */}
                <span
                  className="grid h-16 w-16 place-items-center rounded-2xl bg-bg text-ink transition-colors duration-fast group-active:bg-accent/10"
                  style={category.color ? { backgroundColor: `${category.color}14` } : undefined}
                >
                  <ArcticonIcon
                    name={ARCTICON_BY_CATEGORY[category.slug] ?? 'home'}
                    className="h-8 w-8"
                    aria-hidden
                  />
                </span>
                <span className="line-clamp-2 text-[11px] font-bold leading-[1.25] text-charcoal">
                  {category.name}
                </span>
                <span className="font-mono-utility text-[11px] font-semibold text-success-deep">
                  £{Math.round(category.minPricePence / 100)}+
                </span>
              </Link>
            ))}
            {/* Goes to /browse, not /services: the tile sits at the end of the
                category grid, so sending "All services" to another grid of the
                same categories was a dead end. This is the mobile tree's only
                route to the full 146-service list — it is not in the tab bar. */}
            <Link
              href="/browse"
              className="tap group flex min-w-0 flex-col items-center gap-1.5 text-center transition active:scale-[0.98]"
            >
              <span className="grid h-16 w-16 place-items-center rounded-2xl bg-ink text-white">
                <Grid3X3 className="h-6 w-6" aria-hidden="true" />
              </span>
              <span className="text-[11px] font-bold leading-[1.25] text-charcoal">
                All services
              </span>
            </Link>
        </div>
      </Reveal>
    </section>
  );
}

/** UC-style horizontal card row: image top, title, rating, price. One generic
    rail — the home stacks several themed instances like UC does. */
function ServiceRail({
  title,
  href = '/services',
  items,
  tone = 'white',
}: {
  title: string;
  href?: string;
  items: HomepageService[];
  tone?: 'white' | 'bg';
}) {
  // One card per category: with a small marketplace the raw list repeats the
  // same service art back to back, which reads as a rendering bug.
  const unique = items.filter(
    (item, i) => items.findIndex((other) => other.categorySlug === item.categorySlug) === i,
  );
  if (unique.length === 0) return null;

  const headingId = `rail-${title.toLowerCase().replace(/[^a-z]+/g, '-')}`;

  return (
    <section
      className={`${tone === 'white' ? 'bg-white' : 'bg-bg'} px-4 py-6`}
      aria-labelledby={headingId}
    >
      <div id={headingId} className="contents">
        <SectionHeading title={title} href={href} />
      </div>

      <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 scrollbar-none">
        {unique.slice(0, 6).map((item, i) => (
          <Link
            key={item.id}
            href={`/services/${item.categorySlug}`}
            className="tap group w-[220px] shrink-0 snap-start transition"
          >
            <Reveal index={i}>
              {/* Card art (scene photography), not the small badge icon stretched to
                  4:3 — ServiceImage falls back to icon-on-tile when a category has
                  no -card art yet. */}
              <div className="relative aspect-[4/3] overflow-hidden rounded-2xl border border-hairline bg-surface-sunk">
                <ServiceImage slug={item.categorySlug} caption="" variant="card" />
              </div>
              <p className="mt-2 line-clamp-2 text-[14px] font-bold leading-5 text-charcoal">
                {item.title}
              </p>
              {item.rating ? (
                <p className="mt-1 flex items-center gap-1 text-[12px] font-semibold text-muted">
                  <Star className="h-3.5 w-3.5 fill-amber text-amber" aria-hidden="true" />
                  {item.rating.toFixed(2)}
                  {item.reviewCount ? <span>({item.reviewCount})</span> : null}
                </p>
              ) : (
                <p className="mt-1 text-[12px] text-muted">{item.categoryName}</p>
              )}
              <p className="mt-1 font-mono-utility text-[14px] font-extrabold text-ink">
                {pence(item.pricePence)}
              </p>
            </Reveal>
          </Link>
        ))}
      </div>
    </section>
  );
}

function HowItWorks() {
  const steps = [
    { title: 'Choose a service', detail: 'See the price before booking.' },
    { title: 'Pick a time', detail: 'Choose a visit window that suits you.' },
    { title: 'We match your pro', detail: 'A vetted professional is assigned.' },
  ];

  return (
    <section className="bg-bg px-4 pb-7 pt-3" aria-labelledby="how-it-works-title">
      <h2 id="how-it-works-title" className="text-[22px] font-extrabold tracking-[-0.02em] text-ink">
        Book without the phone-tag
      </h2>
      <ol className="mt-4 space-y-3.5">
        {steps.map((step, index) => (
          <li key={step.title} className="flex gap-3">
            {/* ink/15 measured 1.41:1. These numerals carry the step order, so
                they are not "pure decoration" and do need contrast; at 28px they
                are WCAG large text, so the floor is 3:1. ink/60 measures 3.46:1
                and still sits below the step title in the hierarchy. */}
            <span className="w-8 shrink-0 text-[28px] font-extrabold leading-none text-ink/60">
              0{index + 1}
            </span>
            <div className="pt-0.5">
              <h3 className="text-[14px] font-bold text-charcoal">{step.title}</h3>
              <p className="mt-0.5 text-[13px] leading-5 text-muted">{step.detail}</p>
            </div>
          </li>
        ))}
      </ol>
      <Link
        href="/services"
        className="tap mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-accent px-5 py-3 text-[14px] font-bold text-on-accent transition-colors hover:bg-accent-hover active:scale-[0.99]"
      >
        Browse services <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </Link>
    </section>
  );
}

function ReviewCardItem({ review }: { review: HomepageReview }) {
  return (
    <figure className="flex h-full w-[260px] shrink-0 flex-col rounded-2xl bg-ink px-4 py-4 text-white">
      <div className="flex items-center gap-1" role="img" aria-label={`${review.rating} out of 5 stars`}>
        {Array.from({ length: 5 }, (_, index) => {
          const filled = index < review.rating;
          return (
            <Star
              key={index}
              className={`h-3.5 w-3.5 ${filled ? 'fill-amber text-amber' : 'fill-none text-white/30'}`}
              aria-hidden="true"
              strokeWidth={filled ? 0 : 1.5}
            />
          );
        })}
      </div>
      <blockquote className="mt-2.5 line-clamp-4 flex-1 text-[13px] leading-5 text-white text-pretty">
        “{review.comment}”
      </blockquote>
      <figcaption className="mt-3 flex items-center gap-2.5 text-[12px] font-semibold text-footer-muted">
        <ReviewAvatar name={review.authorName} src={review.avatarUrl} className="h-7 w-7 text-[10px]" />
        <span className="truncate">
          {review.authorName} · {review.location}
        </span>
      </figcaption>
    </figure>
  );
}

/** Compact review cards. With 2+ real reviews the row is a slow CSS marquee
    (hover/focus pauses on desktop, press-and-hold pauses on touch, manual
    swipe row under reduced motion). A single review stays a static row — a
    one-card loop would read as fake. */
function CustomerProof({ reviews }: { reviews: HomepageReview[] }) {
  if (reviews.length === 0) return null;
  const marquee = reviews.length >= 2;
  const shown = reviews.slice(0, 6);

  return (
    <section className="bg-white px-4 py-6" aria-labelledby="customer-proof-title">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 id="customer-proof-title" className="text-[22px] font-extrabold leading-tight tracking-[-0.02em] text-ink">
          Trusted in real homes
        </h2>
        <Quote className="h-6 w-6 shrink-0 text-amber" aria-hidden="true" />
      </div>

      <ul className="mb-4 flex flex-wrap gap-x-4 gap-y-1.5">
        {[
          { label: 'Vetted professionals', icon: ShieldCheck },
          { label: 'Secure payments', icon: Lock },
          { label: '7-day support', icon: LifeBuoy },
        ].map(({ label, icon: Icon }) => (
          <li key={label} className="flex items-center gap-1.5 text-[12px] font-bold text-ink">
            <Icon className="h-4 w-4 shrink-0 text-success-deep" aria-hidden="true" />
            {label}
          </li>
        ))}
      </ul>

      {marquee ? (
        <div className="-mx-4 overflow-hidden">
          {/* Two identical halves: -50% in the keyframe lands exactly on the seam */}
          <div className="marquee-track" style={{ '--marquee-duration': `${shown.length * 9}s` } as CSSProperties}>
            {[0, 1].map((copy) => (
              <div key={copy} aria-hidden={copy === 1} className="flex shrink-0 gap-3 pr-3">
                {shown.map((r) => (
                  <ReviewCardItem key={`${copy}-${r.id}`} review={r} />
                ))}
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 scrollbar-none">
          {shown.map((r, i) => (
            <Reveal key={r.id} index={i} className="shrink-0 snap-start">
              <ReviewCardItem review={r} />
            </Reveal>
          ))}
        </div>
      )}
    </section>
  );
}

function HelpPreview() {
  const links = [
    { label: 'Help centre & FAQs', meta: 'Answers to common questions', href: '/help', icon: LifeBuoy },
    { label: 'My bookings', meta: 'Track or manage a visit', href: '/bookings', icon: CalendarCheck2 },
  ];

  return (
    <section className="bg-bg px-4 py-6" aria-labelledby="help-preview-title">
      <h2
        id="help-preview-title"
        className="mb-3 text-[22px] font-extrabold leading-tight tracking-[-0.02em] text-ink"
      >
        Need a hand?
      </h2>
      <div className="grid grid-cols-2 gap-2.5">
        {links.map(({ label, meta, href, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            className="tap rounded-2xl border border-hairline bg-white px-4 py-4 transition active:scale-[0.98]"
          >
            <Icon className="h-5 w-5 text-success-deep" aria-hidden="true" />
            <p className="mt-2.5 text-[13px] font-bold leading-4 text-charcoal">{label}</p>
            <p className="mt-1 text-[11px] leading-4 text-muted">{meta}</p>
          </Link>
        ))}
      </div>
    </section>
  );
}

function MobileFooter() {
  const [open, setOpen] = useState<string | null>(null);
  const sections = [
    {
      heading: 'Urban Assist',
      links: [
        { label: 'About us', href: '/about' },
        { label: 'Help centre', href: '/help' },
      ],
    },
    {
      heading: 'For customers',
      links: [
        { label: 'All services', href: '/services' },
        { label: 'My bookings', href: '/bookings' },
      ],
    },
    {
      heading: 'Legal',
      links: [
        { label: 'Privacy policy', href: '/privacy' },
        { label: 'Terms of service', href: '/terms' },
      ],
    },
  ];

  return (
    // bottom padding = tab-bar clearance + 1.75rem breathing room, derived not hardcoded
    <footer className="bg-ink pb-[calc(var(--tabbar-clearance)+1.75rem+env(safe-area-inset-bottom))] text-white">
      <div className="px-4 py-6">
        <div className="mb-5 flex items-center gap-2.5">
          <Logo inverted />
          <div>
            <p className="text-[15px] font-extrabold">Urban Assist</p>
            <p className="text-[11px] text-footer-muted">Trusted help for your home.</p>
          </div>
        </div>

        {sections.map(({ heading, links }) => {
          const isOpen = open === heading;
          return (
            <div key={heading} className="border-t border-white/15">
              <button
                type="button"
                className="tap flex w-full items-center justify-between py-3 text-left text-[13px] font-bold"
                onClick={() => setOpen(isOpen ? null : heading)}
                aria-expanded={isOpen}
              >
                {heading}
                <ChevronDown
                  className={`h-4 w-4 text-footer-muted transition-transform ${isOpen ? 'rotate-180' : ''}`}
                  aria-hidden="true"
                />
              </button>
              {isOpen && (
                <ul className="space-y-1 pb-3">
                  {links.map((link) => (
                    <li key={link.href}>
                      <Link href={link.href} className="tap inline-flex items-center text-[12px] text-footer-muted hover:text-white">
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}

        <p className="mt-5 border-t border-white/15 pt-5 text-[11px] leading-5 text-footer-muted">
          © 2026 Urban Assist Services Ltd. Registered in England &amp; Wales.
        </p>
      </div>
    </footer>
  );
}

/** The desktop "Why Urban Assist" grid had no mobile counterpart, so the four
    promises never reached a phone at all. Same four cards, one rail.

    This is the only auto-advancing carousel in the app; everything else here
    is hand-scrolled on purpose. It earns the exception by yielding: the timer
    never starts under reduced-motion, stops for good on the first touch or
    focus, only runs while the section is on screen, and the dots are the real
    control whether or not it is running. */
function WhyUsCarousel() {
  const trackRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [visible, setVisible] = useState(false);
  const [stopped, setStopped] = useState(false);
  // The interval must not close over `active` — it would advance from a stale
  // index forever and stick on card 2.
  const activeRef = useRef(0);
  activeRef.current = active;

  const goTo = useCallback((i: number) => {
    const el = trackRef.current;
    if (!el) return;
    const first = el.children[0] as HTMLElement | undefined;
    const card = el.children[i] as HTMLElement | undefined;
    if (!first || !card) return;
    const reduce =
      typeof matchMedia !== 'undefined' &&
      matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollTo({
      left: card.offsetLeft - first.offsetLeft,
      behavior: reduce ? 'auto' : 'smooth',
    });
    setActive(i);
  }, []);

  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    const io = new IntersectionObserver((entries) => setVisible(entries[0]?.isIntersecting ?? false), {
      threshold: 0.25,
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    const onScroll = () => {
      const first = el.children[0] as HTMLElement | undefined;
      const second = el.children[1] as HTMLElement | undefined;
      if (!first) return;
      const step = second ? second.offsetLeft - first.offsetLeft : first.offsetWidth;
      const i = step > 0 ? Math.round(el.scrollLeft / step) : 0;
      setActive((prev) => (prev === i ? prev : Math.min(i, WHY_US_REASONS.length - 1)));
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!visible || stopped) return;
    // A JS timer is invisible to the global reduced-motion CSS blanket, so it
    // has to check for itself (same reason service-search.tsx does).
    if (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const id = setInterval(
      () => goTo((activeRef.current + 1) % WHY_US_REASONS.length),
      4500,
    );
    return () => clearInterval(id);
  }, [visible, stopped, goTo]);

  const stop = () => setStopped(true);

  return (
    <section className="bg-white px-4 py-6" aria-labelledby="why-us-title">
      <div id="why-us-title" className="contents">
        <SectionHeading title="Why Urban Assist" />
      </div>

      <div
        ref={trackRef}
        onPointerDown={stop}
        onTouchStart={stop}
        onMouseDown={stop}
        onFocusCapture={stop}
        role="region"
        aria-roledescription="carousel"
        aria-label="Why Urban Assist"
        className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 scrollbar-none"
      >
        {WHY_US_REASONS.map((r, i) => (
          <article
            key={r.title}
            aria-roledescription="slide"
            aria-label={`${i + 1} of ${WHY_US_REASONS.length}`}
            className="w-[280px] shrink-0 snap-start"
          >
            <GradientCard
              size="compact"
              badgeText={r.badgeText}
              badgeColor={r.badgeColor}
              title={r.title}
              description={r.description}
              ctaText={r.ctaText}
              ctaHref={r.ctaHref}
              imageUrl={r.imageUrl}
              gradient={r.gradient}
            />
          </article>
        ))}
      </div>

      {/* Always rendered: under reduced-motion, and after the timer has been
          stopped, these are the only control there is. */}
      <div className="mt-3 flex justify-center gap-2">
        {WHY_US_REASONS.map((r, i) => (
          <button
            key={r.title}
            type="button"
            onClick={() => {
              stop();
              goTo(i);
            }}
            aria-label={`Show ${r.title}`}
            aria-current={i === active}
            className="tap flex items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
          >
            {/* 48px tap hit area, 8px dot: the bar alone would be a 2mm target. */}
            <span
              className={`h-2 rounded-full transition-all duration-fast ease-out-soft ${
                i === active ? 'w-5 bg-accent' : 'w-2 bg-ink/20'
              }`}
            />
          </button>
        ))}
      </div>
    </section>
  );
}

export function MobileHome({ data, nearYou = false }: MobileHomeProps) {
  const { categories, reviews, mostBooked, trending, topPros, promoCode } = data;
  // Two themed rails, UC-style; the second drops anything the first already shows.
  const booked = mostBooked.length > 0 ? mostBooked : trending;
  const bookedIds = new Set(booked.map((s) => s.id));
  const popular = mostBooked.length > 0 ? trending.filter((s) => !bookedIds.has(s.id)) : [];

  return (
    <div className="min-h-dvh bg-bg">
      {/* AppShell already renders the page's <main id="main-content">; a
          second main here left every route with two main landmarks. */}
      <div>
        {/* The page h1 renders in page.tsx, ahead of BookAgain, so heading
            order survives the returners-first section. */}
        <ServiceCategories categories={categories} />
        <HeroCard />
        {/* Flagship quote-based service: most prominent slot after the hero. */}
        <ChefBanner />
        <ServiceRail title="Most booked services" items={booked} />
        <ServiceRail title="Popular right now" items={popular} tone="bg" />
        <Spotlight />
        {/* Promo slot (DESIGN §7): real code only; section owns its top gap
            because it follows the white MostBooked band. */}
        {promoCode && (
          <section className="bg-bg px-4 py-6" aria-label="First booking offer">
            <Reveal>
              <PromoBanner
                title={`${
                  promoCode.discountType === 'percent'
                    ? `Save ${promoCode.discountValue}%`
                    : `Save ${pence(promoCode.discountValue)}`
                } on your first booking`}
                code={promoCode.code}
                badge="Special offer"
                variant="brand"
                href="/services"
                ctaLabel="Book now"
              />
            </Reveal>
          </section>
        )}
        <TrustStrip />
        <TopPros pros={topPros} nearYou={nearYou} />
        <HowItWorks />
        <WhyUsCarousel />
        <CustomerProof reviews={reviews} />
        <BecomeProviderSection />
        <HelpPreview />
      </div>
      <MobileFooter />
    </div>
  );
}
