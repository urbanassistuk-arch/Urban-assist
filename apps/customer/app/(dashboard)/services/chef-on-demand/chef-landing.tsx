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
          <p className="max-w-[60ch] pb-7 text-[15px] leading-[1.7] text-white/55">{faq.a}</p>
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
  const labelCls = 'mb-2 block text-[13px] font-medium text-white/45';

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
                <span className="block text-white/45">from intimate dinners</span>
                <span className="block text-white/45">to grand celebrations,</span>
                cooked &amp; served in your home.
              </span>
            </h1>
            <Lede className="mt-8 max-w-[46ch]">
              Pro chefs cook and serve at your home — parties, birthdays, family dinners.
              Every event is priced personally on a free call, because no two menus are
              the same.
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
            {/* Micro trust strip — hairline-separated, not chips. Three facts,
                each one true today. */}
            <ul className="mt-10 flex flex-wrap items-center gap-x-5 gap-y-3 text-[13px] text-white/40">
              {['Vetted & DBS-checked chefs', 'London & the South East', 'No advance to enquire'].map(
                (item, i) => (
                  <li key={item} className="flex items-center gap-5">
                    {i > 0 && <span aria-hidden="true" className="h-3 w-px bg-white/15" />}
                    {item}
                  </li>
                ),
              )}
            </ul>
            <p className="mt-6 text-[13px] text-white/30">
              Ideal for 2–20+ guests · Restaurant-style dining at home
            </p>
          </div>

          {/* Image container treatment: a hairline gold frame offset behind the
              photograph gives depth without a drop shadow doing the work. */}
          <div className="relative">
            <div
              aria-hidden="true"
              className="absolute -bottom-4 -right-4 hidden h-full w-full rounded-[1.75rem] border border-[#C9A227]/25 lg:block"
            />
            {/* 4:5 on phones, a fixed height on desktop: at a 620px column the
                portrait ratio made the image 775px tall and pushed the whole
                hero past the fold. */}
            <div className="relative aspect-[4/5] overflow-hidden rounded-[1.75rem] border border-white/10 lg:aspect-auto lg:h-[34rem]">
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
            Everything is agreed with you before anyone is booked — the menu, the chef,
            the number of hands in the kitchen, and the price.
          </Lede>
        </div>

        <div className="mt-14 grid gap-10 lg:grid-cols-[5fr_7fr] lg:gap-16">
          <div className="rounded-[1.5rem] border border-white/10 bg-gradient-to-b from-white/[0.06] to-transparent p-8 lg:sticky lg:top-24 lg:self-start lg:p-10">
            <pillar.icon className="h-7 w-7 text-[#C9A227]" aria-hidden="true" />
            <h3 className="mt-7 text-2xl font-semibold tracking-[-0.02em] text-white">
              {pillar.title}
            </h3>
            <p className="mt-4 text-[15px] leading-[1.7] text-white/55">{pillar.body}</p>
          </div>

          <ul className="grid gap-px overflow-hidden rounded-[1.5rem] border border-white/10 bg-white/[0.06] sm:grid-cols-2">
            {supporting.map(({ icon: Icon, title, body }, i) => (
              <li
                key={title}
                className={`bg-black/85 p-7 transition-colors hover:bg-black/60 ${i === supporting.length - 1 ? 'sm:col-span-2' : ''}`}
              >
                <Icon className="h-5 w-5 text-[#C9A227]" aria-hidden="true" />
                <h3 className="mt-5 text-[17px] font-semibold tracking-[-0.01em] text-white">
                  {title}
                </h3>
                <p className="mt-2 text-[14px] leading-[1.65] text-white/50">{body}</p>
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
            <p className="mt-7 max-w-[54ch] text-[17px] leading-[1.7] text-white/60">
              You are letting someone into your home to cook for the people you care
              about. Every chef is checked before they are ever offered an event, and no
              exception is made for a busy Saturday.
            </p>
            {/* The checks, itemised. A paragraph alone asks the reader to take
                it on faith; the list makes the standard specific. */}
            <ul className="mt-9 space-y-px overflow-hidden rounded-2xl border border-white/10 bg-white/[0.06]">
              {[
                ['Identity & right to work', 'Confirmed from original documents before a first booking.'],
                ['References taken up', 'From the kitchens and households they have cooked for.'],
                ['Food Hygiene Certificate', 'Current certification, plus allergen training as standard.'],
                ['Enhanced DBS where it matters', 'For events with children or vulnerable guests present.'],
              ].map(([title, detail]) => (
                <li key={title} className="bg-black/85 px-6 py-5">
                  <p className="text-[15px] font-semibold text-white">{title}</p>
                  <p className="mt-1 text-[14px] leading-relaxed text-white/50">{detail}</p>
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
              Eight places to start the conversation. Your exact menu — and its price —
              are fixed personally on the free call.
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
                alt={`${featured.title} — ${featured.dishes}`}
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
                <p className="mt-3 max-w-[42ch] text-[15px] leading-relaxed text-white/65">
                  {featured.dishes}
                </p>
                <span className="mt-6 inline-block text-sm font-semibold text-[#C9A227]">
                  Request this menu →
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
                className={`group relative flex h-full min-h-[15rem] flex-col justify-end overflow-hidden rounded-[1.5rem] border border-white/10 ${focusRing}`}
              >
                <Shot
                  src={menu.image}
                  alt={`${menu.title} — ${menu.dishes}`}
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
                  {/* The dish list is the detail, not the headline — it stays
                      quiet until the card is hovered or focused. */}
                  <p className="mt-2 text-[13px] leading-relaxed text-white/45 transition-colors group-hover:text-white/70 group-focus-visible:text-white/70">
                    {menu.dishes}
                  </p>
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
            <p className="mt-7 max-w-[52ch] text-[17px] leading-[1.7] text-white/60">
              We keep a small, curated pool rather than an open marketplace. Every chef
              has cooked for us before we ever send them to you.
            </p>
            <p className="mt-5 max-w-[52ch] text-[17px] leading-[1.7] text-white/60">
              Tell us the date and the kind of evening you have in mind, and we match the
              chef whose cooking suits it — then introduce you before the night itself.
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
        {/* The numerals earn their place here: the order IS the information. */}
        <ol className="mt-14 grid gap-px overflow-hidden rounded-[1.5rem] border border-white/10 bg-white/[0.06] sm:grid-cols-3">
          {STEPS.map((step, i) => (
            <li key={step.title} className="bg-black/85 p-8 lg:p-10">
              <span
                className="font-mono-utility text-[13px] tabular-nums tracking-[0.2em] text-[#C9A227]"
                aria-hidden="true"
              >
                {String(i + 1).padStart(2, '0')}
              </span>
              <h3 className="mt-6 text-xl font-semibold tracking-[-0.01em] text-white">
                {step.title}
              </h3>
              <p className="mt-3 text-[15px] leading-[1.7] text-white/55">{step.body}</p>
            </li>
          ))}
        </ol>
      </Band>

      {/* ── 7 · Why clients choose this ──────────────────────────────────── */}
      {/* Replaces the dead "reviews will appear here" line. Real reviews go in
          once events complete; until then this states what we actually promise
          rather than apologising for an empty list. */}
      <Band label="Why clients choose this service">
        <div className="grid gap-14 lg:grid-cols-[1fr_1.3fr] lg:gap-20">
          <div>
            <H2>Why clients choose this</H2>
            <Lede className="mt-5">
              Reviews from chef events will appear here as the first events complete.
              Until then, these are the commitments the service is built on.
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
              The questions people ask before they book. Anything else, ask on the call —
              it costs nothing.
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
            We&apos;re here seven days a week. Tell us the date and we&apos;ll take it
            from there.
          </Lede>
        </div>

        <form
          onSubmit={handleSubmit}
          className="mx-auto mt-14 max-w-3xl rounded-[1.75rem] border border-white/10 bg-gradient-to-b from-white/[0.06] to-white/[0.02] p-8 sm:p-12"
        >
          <div className="grid gap-6 sm:grid-cols-2">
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
              <label htmlFor="cf-occasion" className={labelCls}>Nature of enquiry</label>
              <select id="cf-occasion" name="occasion" required className={`${field} [color-scheme:dark]`} defaultValue="">
                <option value="" disabled className="bg-black">Select an occasion</option>
                {ENQUIRY_TYPES.map((t) => (
                  <option key={t.label} value={t.value} className="bg-black">{t.label}</option>
                ))}
              </select>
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
            <div>
              <label htmlFor="cf-date" className={labelCls}>Date of event</label>
              <input id="cf-date" name="date" type="date" className={`${field} [color-scheme:dark]`} />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="cf-guests" className={labelCls}>Guests</label>
              <input id="cf-guests" name="guests" type="number" min={1} max={200} inputMode="numeric" className={field} placeholder="12" />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="cf-message" className={labelCls}>Anything we should know</label>
              <textarea id="cf-message" name="message" rows={4} className={field} placeholder="Dietary needs, the occasion, your kitchen." />
            </div>
          </div>

          <div className="mt-9 border-t border-white/10 pt-8">
            <button
              type="submit"
              disabled={submitting}
              style={{ backgroundImage: CTA_FILL }}
              className={`inline-flex w-full items-center justify-center gap-2 rounded-full px-7 py-4 text-sm font-semibold text-black transition hover:brightness-110 active:scale-[0.99] disabled:opacity-70 sm:w-auto sm:min-w-[16rem] ${focusRing}`}
            >
              <PhoneCall className="h-4 w-4" aria-hidden="true" />
              {submitting ? 'Taking you to the details…' : 'Request a free callback'}
            </button>
            <p className="mt-5 flex items-center gap-2 text-[13px] text-white/35">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              No advance needed · Final price fixed on call
            </p>
          </div>
        </form>
      </Band>
    </div>
  );
}
