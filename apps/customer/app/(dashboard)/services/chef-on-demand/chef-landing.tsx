'use client';

// Chef on Demand — premium black/gold landing.
//
// This page deliberately leaves the customer app's ink/ember world. That was a
// standing rule (chef-showcase.tsx carried "no gold" in a comment) and the
// owner overrode it: the flagship premium surface gets its own skin. Everywhere
// else in the customer app stays ink/ember; gold in the admin app is a separate,
// unrelated token set.
//
// Two rules the art direction does not get to break:
//   1. No number that reads as a price appears anywhere. The whole model is
//      that menu and price are agreed personally on a free call.
//   2. No claim we cannot stand behind. Vetting copy states exactly what is
//      checked — nothing about insurance, guarantees or ratings we do not have.
import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronDown, Clock, PhoneCall } from 'lucide-react';
import {
  BOOK_PATH,
  ENQUIRY_TYPES,
  FAQS,
  FEATURES,
  LOCATIONS,
  MENUS,
  PROMISES,
  STEPS,
} from './data';

const CTA_FILL = 'linear-gradient(135deg, #C9A227, #a87f1c)';
const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A227] focus-visible:ring-offset-2 focus-visible:ring-offset-black';

/**
 * Photograph with a gold-tinted fallback.
 *
 * onError alone is not enough here. The markup is server-rendered, so an image
 * that 404s does so BEFORE hydration attaches the handler and the error is
 * simply missed — a broken icon survives on the flagship page. The mount-time
 * decode check catches that case; onError catches everything after hydration.
 */
function Shot({
  src,
  alt,
  className = '',
  eager = false,
}: {
  src: string;
  alt: string;
  className?: string;
  eager?: boolean;
}) {
  const [failed, setFailed] = React.useState(false);
  const ref = React.useRef<HTMLImageElement>(null);
  React.useEffect(() => {
    const el = ref.current;
    if (el && el.complete && el.naturalWidth === 0) setFailed(true);
  }, []);

  if (failed) {
    return (
      <div
        aria-hidden="true"
        className={`bg-[radial-gradient(120%_90%_at_30%_20%,rgba(201,162,39,0.22),transparent_62%),linear-gradient(150deg,#14110a_0%,#000_75%)] ${className}`}
      />
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      ref={ref}
      src={src}
      alt={alt}
      loading={eager ? 'eager' : 'lazy'}
      fetchPriority={eager ? 'high' : undefined}
      decoding="async"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

function CtaLink({
  href,
  children,
  icon = true,
}: {
  href: string;
  children: React.ReactNode;
  icon?: boolean;
}) {
  return (
    <Link
      href={href}
      style={{ backgroundImage: CTA_FILL }}
      className={`inline-flex items-center justify-center gap-2 rounded-full px-7 py-3.5 text-sm font-semibold text-black transition hover:brightness-110 active:scale-[0.99] ${focusRing}`}
    >
      {icon && <PhoneCall className="h-4 w-4" aria-hidden="true" />}
      {children}
    </Link>
  );
}

function GhostLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className={`inline-flex items-center justify-center rounded-full border border-white/20 px-7 py-3.5 text-sm font-semibold text-white transition hover:border-[#C9A227]/50 hover:bg-white/[0.04] ${focusRing}`}
    >
      {children}
    </Link>
  );
}

/**
 * Section shell. Bands alternate so sections separate on pure black without
 * drawing a box around everything — borders everywhere is the tell of a
 * template.
 */
function Band({
  children,
  tinted = false,
  id,
  label,
}: {
  children: React.ReactNode;
  tinted?: boolean;
  id?: string;
  label: string;
}) {
  return (
    <section
      id={id}
      aria-label={label}
      className={tinted ? 'border-y border-white/[0.08] bg-white/[0.015]' : undefined}
    >
      <div className="mx-auto max-w-page px-6 py-20 lg:py-28">{children}</div>
    </section>
  );
}

/** Display heading. One type treatment, used everywhere, so the page has a voice. */
function H2({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <h2
      className={`text-[2rem] font-semibold leading-[1.1] tracking-[-0.02em] text-white sm:text-[2.6rem] ${className}`}
    >
      {children}
    </h2>
  );
}

function Lede({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <p className={`text-[17px] leading-[1.65] text-white/55 ${className}`}>{children}</p>
  );
}

function FaqItem({
  faq,
  open,
  onToggle,
  id,
}: {
  faq: { q: string; a: string };
  open: boolean;
  onToggle: () => void;
  id: string;
}) {
  return (
    <li className="border-b border-white/[0.08]">
      <h3>
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          aria-controls={`${id}-panel`}
          id={`${id}-button`}
          className={`group flex w-full items-start justify-between gap-8 py-6 text-left ${focusRing}`}
        >
          <span
            className={`text-[17px] font-medium leading-snug tracking-[-0.01em] transition-colors ${open ? 'text-[#C9A227]' : 'text-white group-hover:text-white/80'}`}
          >
            {faq.q}
          </span>
          <ChevronDown
            aria-hidden="true"
            className={`mt-0.5 h-5 w-5 shrink-0 transition-transform duration-300 motion-reduce:transition-none ${open ? 'rotate-180 text-[#C9A227]' : 'text-white/30'}`}
          />
        </button>
      </h3>
      {/* grid-template-rows 0fr→1fr animates to the answer's real height. A
          max-height guess either clips a long answer or eases through dead space. */}
      <div
        id={`${id}-panel`}
        role="region"
        aria-labelledby={`${id}-button`}
        className={`grid transition-all duration-300 ease-out motion-reduce:transition-none ${open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}
      >
        <div className="overflow-hidden">
          <p className="max-w-[58ch] pb-6 text-[15px] leading-[1.7] text-white/55">{faq.a}</p>
        </div>
      </div>
    </li>
  );
}

export function ChefLanding() {
  const router = useRouter();
  const [openFaq, setOpenFaq] = React.useState(0);
  const [submitting, setSubmitting] = React.useState(false);

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    const fd = new FormData(event.currentTarget);
    const read = (k: string) => String(fd.get(k) ?? '').trim();

    // /book has no name/email/phone field — it knows the signed-in customer.
    // Rather than send params it would drop on the floor, the contact details
    // just typed are folded into the notes prefill so nothing is lost between
    // the two forms.
    const contact = [read('name'), read('phone'), read('email'), read('location')]
      .filter(Boolean)
      .join(' · ');
    const notes = [read('message'), contact && `Contact: ${contact}`].filter(Boolean).join('\n');

    const params = new URLSearchParams();
    if (read('occasion')) params.set('occasion', read('occasion'));
    if (read('date')) params.set('date', read('date'));
    if (read('guests')) params.set('guests', read('guests'));
    if (notes) params.set('notes', notes);
    router.push(`${BOOK_PATH}?${params.toString()}`);
  }

  const field =
    `w-full rounded-xl border border-white/10 bg-black/40 px-4 py-3.5 text-[15px] text-white placeholder:text-white/25 transition hover:border-white/20 focus:border-[#C9A227]/60 focus:bg-black/60 ${focusRing}`;
  const labelCls = 'mb-2.5 block text-[11px] font-semibold uppercase tracking-[0.16em] text-white/40';

  const [featured, ...restMenus] = MENUS;
  const [pillar, ...supporting] = FEATURES;

  return (
    // pb-36 reserves room for the fixed CTA bar AND, on phones, the tab bar it
    // sits above — without it the submit button hides behind them.
    //
    // lg:-mb-12 cancels the shared <main>'s own lg:pb-12. That padding is
    // transparent, so on a black page it rendered as a 48px strip of the light
    // app background between this page and the dark footer. The 48px it eats
    // are inside pb-36 and hold no content.
    <div className="bg-black pb-36 lg:-mb-12">
      {/* ── 1 · Hero ─────────────────────────────────────────────────────── */}
      <section aria-label="Chef on Demand" className="relative isolate overflow-hidden">
        {/* Ambient warmth, not a "gradient blob": one wide, very low-opacity
            wash anchored behind the type, plus a hairline horizon under the
            header so the black does not start abruptly. */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-[20%] -top-[30%] h-[52rem] w-[52rem] rounded-full bg-[radial-gradient(circle,rgba(201,162,39,0.13),transparent_62%)] blur-3xl"
        />
        <div className="relative mx-auto grid max-w-page items-center gap-14 px-6 py-20 lg:grid-cols-[1.05fr_1fr] lg:gap-20 lg:py-28">
          <div>
            <h1 className="text-white">
              <span className="block text-[13px] font-medium uppercase tracking-[0.3em] text-[#C9A227]">
                Chef on Demand
              </span>
              {/* 2.6rem, not 3.4: at the larger size "cooked & served in your
                  home." broke across two lines and left "home." orphaned on a
                  line of its own. The four-line break below is the intended
                  one. */}
              <span className="mt-7 block text-[2.1rem] font-semibold leading-[1.08] tracking-[-0.03em] sm:text-[2.6rem]">
                Top private chefs,
                <span className="block text-white/55">from intimate dinners</span>
                <span className="block text-white/55">to grand celebrations,</span>
                cooked &amp; served in your home.
              </span>
            </h1>
            <Lede className="mt-8 max-w-[44ch]">
              Restaurant-calibre chefs who cook and serve in your own kitchen, for
              dinner parties, birthdays and family occasions. Every evening is priced
              on a free call, because no two menus are alike.
            </Lede>
            <div className="mt-10 flex flex-wrap items-center gap-3">
              <CtaLink href={BOOK_PATH}>Request a free callback</CtaLink>
              <a
                href="#sample-menus"
                className={`inline-flex items-center justify-center rounded-full border border-white/20 px-7 py-3.5 text-sm font-semibold text-white transition hover:border-[#C9A227]/50 hover:bg-white/[0.04] ${focusRing}`}
              >
                View sample menus
              </a>
            </div>
            {/* Trust strip. Four facts, each true today, marked with a gold point
                rather than boxed into chips. Together they answer the four
                questions a first visitor has: who, where, what for, what does it
                cost to ask. */}
            <ul className="mt-11 grid gap-x-8 gap-y-3 text-[14px] text-white/55 sm:grid-cols-2 lg:max-w-[34rem]">
              {[
                'Vetted & DBS-checked chefs',
                'London & the South East',
                'Dinners, birthdays & celebrations',
                '2 to 20+ guests · free to enquire',
              ].map((item) => (
                <li key={item} className="flex items-baseline gap-3">
                  <span aria-hidden="true" className="mt-[0.4em] h-1.5 w-1.5 shrink-0 rounded-full bg-[#C9A227]" />
                  {item}
                </li>
              ))}
            </ul>
          </div>

          {/* Image container treatment: a hairline gold frame offset behind the
              photograph gives depth without a drop shadow doing the work. */}
          <div className="relative">
            {/* Ambient glow pooled under the photograph — a soft, offset,
                gold-tinted shadow rather than a halo, so the frame reads as lit
                from the room behind it. */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -inset-x-6 bottom-0 top-1/3 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(201,162,39,0.22),transparent_65%)] blur-2xl"
            />
            <div
              aria-hidden="true"
              className="absolute -bottom-4 -right-4 hidden h-full w-full rounded-[1.75rem] border border-[#C9A227]/30 lg:block"
            />
            {/* 4:5 on phones, a fixed height on desktop: at a 620px column the
                portrait ratio made the image 775px tall and pushed the whole
                hero past the fold. */}
            {/* 38rem on desktop, up from 34: the hero's text column grew a
                four-item trust strip, and at 34rem the photograph sat visibly
                shorter than the copy beside it. The inner keyline is gold at
                very low alpha so the frame reads as one object with the offset
                frame behind it. */}
            <div className="relative aspect-[4/5] overflow-hidden rounded-[1.75rem] border border-white/10 shadow-[0_48px_140px_-36px_rgba(201,162,39,0.32)] ring-1 ring-inset ring-[#C9A227]/10 lg:aspect-auto lg:h-[38rem]">
              <Shot
                src="/images/chef/hero.webp"
                alt="A private chef plating a course in a London home kitchen during a dinner party"
                eager
                className="h-full w-full object-cover"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent"
              />
            </div>
          </div>
        </div>
      </section>

      {/* ── 2 · Tailored to your needs ───────────────────────────────────── */}
      {/* Not six identical cards. One tall pillar carries the section, five
          supporting points run as a hairline list — the asymmetry is what stops
          it reading as a feature grid. */}
      <Band tinted label="What you get">
        <div className="max-w-2xl">
          <H2>Built around your evening, not a package</H2>
          <Lede className="mt-5">
            The menu, the chef, the hands in the kitchen and the price, all agreed with
            you before anyone is booked.
          </Lede>
        </div>

        <div className="mt-16 grid gap-10 lg:grid-cols-[5fr_7fr] lg:gap-16">
          {/* The one card that gets an icon and a box. Everything else runs as
              type on hairlines, which is what keeps this from reading as six
              equal tiles. */}
          <div className="relative overflow-hidden rounded-[1.5rem] border border-white/10 bg-gradient-to-b from-white/[0.06] to-transparent p-8 lg:sticky lg:top-24 lg:self-start lg:p-10">
            <span aria-hidden="true" className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-[#C9A227]/70 via-[#C9A227]/20 to-transparent" />
            <pillar.icon className="h-7 w-7 text-[#C9A227]" aria-hidden="true" />
            <h3 className="mt-7 text-2xl font-semibold tracking-[-0.02em] text-white">
              {pillar.title}
            </h3>
            <p className="mt-4 text-[15px] leading-[1.7] text-white/55">{pillar.body}</p>
          </div>

          <ul className="grid gap-x-12 gap-y-10 sm:grid-cols-2">
            {supporting.map(({ title, body }) => (
              <li key={title} className="border-t border-white/10 pt-6">
                <h3 className="text-[17px] font-semibold tracking-[-0.01em] text-white">{title}</h3>
                <p className="mt-2.5 text-[14px] leading-[1.7] text-white/50">{body}</p>
              </li>
            ))}
          </ul>
        </div>
      </Band>

      {/* ── 3 · Safety ───────────────────────────────────────────────────── */}
      <Band label="Safety and vetting">
        <div className="grid items-center gap-14 lg:grid-cols-[1fr_1.05fr] lg:gap-20">
          <div className="relative order-last aspect-[5/4] overflow-hidden rounded-[1.75rem] border border-white/10 lg:order-first">
            <Shot
              src="/images/chef/safety.webp"
              alt="A chef working calmly in a tidy London home kitchen before service"
              className="h-full w-full object-cover"
            />
          </div>
          <div>
            <H2>Safety taken seriously.</H2>
            <p className="mt-6 text-[19px] font-medium leading-snug tracking-[-0.01em] text-white/85">
              Nobody cooks in your home until we know exactly who they are.
            </p>
            <p className="mt-5 max-w-[54ch] text-[16px] leading-[1.7] text-white/55">
              You are letting someone into your kitchen to cook for the people you care
              about. So every chef is checked before they are offered a single event, and
              the standard does not relax for a busy Saturday.
            </p>
            {/* The checks, itemised. A paragraph asks the reader to take vetting
                on faith; the list makes the standard specific and checkable. */}
            <ul className="mt-10 grid gap-x-10 gap-y-7 sm:grid-cols-2">
              {[
                ['Identity & right to work', 'Confirmed from original documents before a first booking.'],
                ['References taken up', 'From the kitchens and households they have cooked for.'],
                ['Food Hygiene Certificate', 'Current certification, with allergen training as standard.'],
                ['Enhanced DBS where it matters', 'For any event with children or vulnerable guests present.'],
              ].map(([title, detail]) => (
                <li key={title} className="border-t border-[#C9A227]/30 pt-5">
                  <p className="text-[15px] font-semibold text-white">{title}</p>
                  <p className="mt-1.5 text-[14px] leading-relaxed text-white/50">{detail}</p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Band>

      {/* ── 4 · Menus ────────────────────────────────────────────────────── */}
      {/* Image-led: the first menu runs large, the rest follow smaller. Titles
          sit on the photograph itself so the cards read as invitations rather
          than as a list of links. */}
      <Band tinted id="sample-menus" label="Sample menus">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-2xl">
            <H2>Menus we specialise in</H2>
            <Lede className="mt-5">
              Eight ways to host, from a Modern British supper to a full celebration
              feast. Your exact menu and its price are written with you on the free
              call.
            </Lede>
          </div>
        </div>

        <ul className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {/* Featured menu: two columns wide and two rows tall on desktop. */}
          <li className="sm:col-span-2 lg:row-span-2">
            <Link
              href={`${BOOK_PATH}?cuisine=${encodeURIComponent(featured.cuisine)}`}
              className={`group relative flex h-full min-h-[22rem] flex-col justify-end overflow-hidden rounded-[1.5rem] border border-white/10 ${focusRing}`}
            >
              <Shot
                src={featured.image}
                alt={`${featured.title}: ${featured.dishes.join(', ')}`}
                className="absolute inset-0 h-full w-full object-cover transition duration-700 group-hover:scale-[1.04] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-black via-black/55 to-transparent"
              />
              <div className="relative p-8">
                <h3 className="text-[1.75rem] font-semibold tracking-[-0.02em] text-white">
                  {featured.title}
                </h3>
                <p className="mt-2 max-w-[38ch] text-[16px] leading-snug text-white/75">
                  {featured.line}
                </p>
                {/* Stacked, not dot-separated: three dishes on three lines
                    scan in one glance, and a card is not the place for a
                    separator-heavy menu line. */}
                <ul className="mt-4 space-y-0.5 text-[13px] leading-relaxed text-white/50">
                  {featured.dishes.map((dish) => (
                    <li key={dish}>{dish}</li>
                  ))}
                </ul>
                <span className="mt-6 inline-block text-sm font-semibold text-[#C9A227]">
                  Request this menu style →
                </span>
              </div>
            </Link>
          </li>

          {/* The featured card takes two columns and two rows, so the seven
              that follow leave one cell short of a full final row. The last one
              widens to close it rather than ending the section on a hole. */}
          {restMenus.map((menu, i) => (
            <li key={menu.cuisine} className={i === restMenus.length - 1 ? 'sm:col-span-2' : undefined}>
              <Link
                href={`${BOOK_PATH}?cuisine=${encodeURIComponent(menu.cuisine)}`}
                className={`group relative flex h-full min-h-[16rem] flex-col justify-end overflow-hidden rounded-[1.5rem] border border-white/10 ${focusRing}`}
              >
                <Shot
                  src={menu.image}
                  alt={`${menu.title}: ${menu.dishes.join(', ')}`}
                  className="absolute inset-0 h-full w-full object-cover transition duration-700 group-hover:scale-[1.04] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-black via-black/60 to-transparent"
                />
                <div className="relative p-6">
                  <h3 className="text-[17px] font-semibold tracking-[-0.01em] text-white">
                    {menu.title}
                  </h3>
                  <p className="mt-1.5 text-[13px] leading-snug text-white/60">{menu.line}</p>
                  {/* The dishes are the detail, not the pitch — they surface on
                      hover or focus, so the card scans as a hosting idea first. */}
                  <div className="max-h-0 overflow-hidden transition-[max-height] duration-300 group-hover:max-h-24 group-focus-visible:max-h-24 motion-reduce:transition-none">
                    <ul className="mt-2 space-y-0.5 text-[12px] leading-relaxed text-white/45">
                      {menu.dishes.map((dish) => (
                        <li key={dish}>{dish}</li>
                      ))}
                    </ul>
                  </div>
                  <span className="mt-3 inline-block text-[13px] font-semibold text-[#C9A227]">
                    Request this menu style →
                  </span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </Band>

      {/* ── 5 · Chefs available now ──────────────────────────────────────── */}
      <Band label="Our chefs">
        <div className="grid items-center gap-14 lg:grid-cols-[1.05fr_1fr] lg:gap-20">
          <div>
            <H2>Matched, not listed.</H2>
            <p className="mt-6 text-[19px] font-medium leading-snug tracking-[-0.01em] text-white/85">
              You never browse a directory of chefs. We keep a small pool we have cooked
              with, and we do the choosing.
            </p>
            <p className="mt-5 max-w-[52ch] text-[16px] leading-[1.7] text-white/55">
              Tell us the date, the guests and the kind of evening you want. We match the
              chef whose cooking fits both the menu and the occasion: a Sunday lunch for
              six is a different brief from a fortieth for twenty. Then we introduce you
              before the night, so the person at your hob is never a stranger.
            </p>
            <div className="mt-10 flex flex-wrap items-center gap-3">
              <CtaLink href={`${BOOK_PATH}?chef=requested`} icon={false}>
                Request a chef
              </CtaLink>
              <GhostLink href="/browse">Browse all services</GhostLink>
            </div>
          </div>
          <div className="relative aspect-[4/5] overflow-hidden rounded-[1.75rem] border border-white/10">
            <Shot
              src="/images/chef/showcase.webp"
              alt="A private chef finishing a dish at a London dinner party"
              className="h-full w-full object-cover"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent"
            />
          </div>
        </div>
      </Band>

      {/* ── 6 · How it works ─────────────────────────────────────────────── */}
      <Band tinted label="How it works">
        <div className="max-w-2xl">
          <H2>Three steps, one call</H2>
        </div>
        {/* Three open columns on a single rule — no boxes. The numerals earn
            their place: the order IS the information. */}
        <ol className="mt-14 grid gap-10 border-t border-white/10 pt-10 sm:grid-cols-3 sm:gap-12">
          {STEPS.map((step, i) => (
            <li key={step.title}>
              <span
                className="block text-[2.75rem] font-light leading-none tracking-[-0.02em] text-[#C9A227]"
                aria-hidden="true"
              >
                {String(i + 1).padStart(2, '0')}
              </span>
              <h3 className="mt-6 text-[19px] font-semibold tracking-[-0.01em] text-white">
                {step.title}
              </h3>
              <p className="mt-2.5 max-w-[30ch] text-[15px] leading-[1.7] text-white/55">{step.body}</p>
            </li>
          ))}
        </ol>
      </Band>

      {/* ── 7 · Why clients choose this ──────────────────────────────────── */}
      {/* Proof by commitment, not by testimonial. Real reviews slot in here as
          events complete; the section never says so on the page — a launch
          caveat is not something a visitor should have to read. */}
      <Band label="Why clients choose this service">
        <div className="grid gap-14 lg:grid-cols-[1fr_1.3fr] lg:gap-20">
          <div className="lg:sticky lg:top-24 lg:self-start">
            <H2>Designed for hosting at home</H2>
            <Lede className="mt-5">
              Six things that are true of every booking, and that a caterer with a van
              cannot say.
            </Lede>
          </div>
          <ul className="grid gap-x-12 gap-y-9 sm:grid-cols-2">
            {PROMISES.map(({ title, body }) => (
              <li key={title} className="border-t border-white/10 pt-6">
                <h3 className="text-[17px] font-semibold tracking-[-0.01em] text-white">{title}</h3>
                <p className="mt-2.5 text-[14px] leading-[1.7] text-white/50">{body}</p>
              </li>
            ))}
          </ul>
        </div>
      </Band>

      {/* ── 8 · FAQ ──────────────────────────────────────────────────────── */}
      <Band tinted label="Good to know">
        <div className="grid gap-12 lg:grid-cols-[1fr_1.7fr] lg:gap-20">
          <div className="lg:sticky lg:top-24 lg:self-start">
            <H2>Good to know</H2>
            <Lede className="mt-5">
              The questions people ask before they book. Anything else, ask on the call.
              It costs nothing.
            </Lede>
          </div>
          <ul className="border-t border-white/[0.08]">
            {FAQS.map((faq, i) => (
              <FaqItem
                key={faq.q}
                id={`faq-${i}`}
                faq={faq}
                open={openFaq === i}
                onToggle={() => setOpenFaq((cur) => (cur === i ? -1 : i))}
              />
            ))}
          </ul>
        </div>
      </Band>

      {/* ── 9 · Register your event ──────────────────────────────────────── */}
      <Band label="Register your event">
        <div className="mx-auto max-w-xl text-center">
          <H2>Register your event</H2>
          <Lede className="mt-5">
            Tell us the date and the occasion. We call within a working day, write the
            menu with you, and fix the price before you commit to anything.
          </Lede>
          <p className="mt-4 text-[14px] text-white/40">Seven days a week · London &amp; the South East</p>
        </div>

        {/* The closing handoff, so it gets the most presence on the page: a
            wider card, a gold rule along its top edge, and a pool of warmth
            behind it so it sits forward of the black rather than flat on it. */}
        <div className="relative mx-auto mt-14 max-w-3xl">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -inset-x-16 -bottom-16 top-1/4 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(201,162,39,0.14),transparent_65%)] blur-3xl"
          />
        <form
          onSubmit={handleSubmit}
          className="relative overflow-hidden rounded-[1.75rem] border border-white/10 bg-gradient-to-b from-white/[0.07] to-white/[0.02] p-8 shadow-[0_40px_120px_-40px_rgba(201,162,39,0.25)] sm:p-12"
        >
          <span aria-hidden="true" className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#C9A227]/70 to-transparent" />
          {/* Two groups, not one grid of eight. "About you" and "Your event"
              are the two questions the call opens with, and the split lets each
              group fill its rows exactly: four halves, then one full + two
              halves + one full. No empty cell anywhere. Field names and ids are
              unchanged, so handleSubmit and the /book prefill are untouched. */}
          <fieldset className="grid min-w-0 gap-6 sm:grid-cols-2">
            <legend className="mb-6 text-[15px] font-medium text-white/60">About you</legend>
            <div>
              <label htmlFor="cf-name" className={labelCls}>Full name</label>
              <input id="cf-name" name="name" required autoComplete="name" className={field} placeholder="Your name" />
            </div>
            <div>
              <label htmlFor="cf-email" className={labelCls}>Email</label>
              <input id="cf-email" name="email" type="email" required autoComplete="email" className={field} placeholder="you@example.com" />
            </div>
            <div>
              <label htmlFor="cf-phone" className={labelCls}>Phone</label>
              <input id="cf-phone" name="phone" type="tel" required autoComplete="tel" className={field} placeholder="07…" />
            </div>
            <div>
              <label htmlFor="cf-location" className={labelCls}>Location</label>
              <select id="cf-location" name="location" required className={`${field} [color-scheme:dark]`} defaultValue="">
                <option value="" disabled className="bg-black">Select a location</option>
                {LOCATIONS.map((l) => (
                  <option key={l} value={l} className="bg-black">{l}</option>
                ))}
              </select>
            </div>
          </fieldset>

          <fieldset className="mt-10 grid min-w-0 gap-6 border-t border-white/10 pt-9 sm:grid-cols-2">
            <legend className="float-left mb-6 w-full text-[15px] font-medium text-white/60">Your event</legend>
            <div className="sm:col-span-2">
              <label htmlFor="cf-occasion" className={labelCls}>Nature of enquiry</label>
              <select id="cf-occasion" name="occasion" required className={`${field} [color-scheme:dark]`} defaultValue="">
                <option value="" disabled className="bg-black">Select an occasion</option>
                {ENQUIRY_TYPES.map((t) => (
                  <option key={t.label} value={t.value} className="bg-black">{t.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="cf-date" className={labelCls}>Date of event</label>
              <input id="cf-date" name="date" type="date" className={`${field} [color-scheme:dark]`} />
            </div>
            <div>
              <label htmlFor="cf-guests" className={labelCls}>Guests</label>
              <input id="cf-guests" name="guests" type="number" min={1} max={200} inputMode="numeric" className={field} placeholder="12" />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="cf-message" className={labelCls}>Anything we should know</label>
              <textarea id="cf-message" name="message" rows={4} className={field} placeholder="Dietary needs, the occasion, your kitchen." />
            </div>
          </fieldset>

          {/* Button zone: reassurance on the left, the action on the right, so
              the eye reads the promise before it reaches the commitment. */}
          <div className="mt-10 flex flex-col gap-5 border-t border-white/10 pt-8 sm:flex-row sm:items-center sm:justify-between">
            <p className="flex items-center gap-2 text-[13px] text-white/40">
              <Clock className="h-3.5 w-3.5 shrink-0 text-[#C9A227]" aria-hidden="true" />
              No advance needed · Final price fixed on the call
            </p>
            <button
              type="submit"
              disabled={submitting}
              style={{ backgroundImage: CTA_FILL }}
              className={`inline-flex w-full items-center justify-center gap-2 rounded-full px-7 py-4 text-sm font-semibold text-black transition hover:brightness-110 active:scale-[0.99] disabled:opacity-70 sm:w-auto sm:min-w-[15rem] ${focusRing}`}
            >
              <PhoneCall className="h-4 w-4" aria-hidden="true" />
              {submitting ? 'Taking you to the details…' : 'Request a free callback'}
            </button>
          </div>
        </form>
        </div>
      </Band>
    </div>
  );
}
