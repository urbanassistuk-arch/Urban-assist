'use client';

// Chef on Demand — flagship black & gold private dining service.
//
// Refined editorial hospitality surface for the UK market (London & South East).
// Visual direction: full black canvas, warm gold (#C9A227) accents, restrained depth,
// generous whitespace, and authentic British residential dining photography.
//
// Core constraints strictly honoured:
// 1. Zero numeric prices on page — menu & price agreed personally on a free call.
// 2. Truthful vetting claims only — exact checks itemised, no fabricated ratings.
import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Check, ChevronDown, Clock, MapPin, PhoneCall, ShieldCheck, Users } from 'lucide-react';
import { BOOKING_MANAGER_PHONE, HAS_BOOKING_MANAGER_PHONE } from '@/lib/chef';
import { DateField } from './date-field';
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
 * Editorial photograph with gold-tinted fallback.
 * Validates at mount time to catch pre-hydration image decode errors.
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
      className={`inline-flex min-h-[52px] items-center justify-center gap-2.5 rounded-full px-8 py-[1.05rem] text-sm font-semibold tracking-[-0.01em] text-black shadow-[0_14px_30px_-10px_rgba(201,162,39,0.45)] transition duration-200 hover:brightness-[1.07] hover:shadow-[0_18px_38px_-10px_rgba(201,162,39,0.55)] active:scale-[0.99] ${focusRing}`}
    >
      {icon && <PhoneCall className="h-4 w-4" aria-hidden="true" />}
      {children}
    </Link>
  );
}

function GhostLink({
  href,
  children,
  className = 'inline-flex',
}: {
  href: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={`group/ghost ${className} min-h-[52px] items-center justify-center gap-2 rounded-full border border-white/[0.16] bg-white/[0.02] px-8 py-[1.05rem] text-sm font-semibold tracking-[-0.01em] text-white/90 transition duration-200 hover:border-[#C9A227]/50 hover:bg-white/[0.05] hover:text-white active:scale-[0.99] ${focusRing}`}
    >
      {children}
      <span
        aria-hidden="true"
        className="transition-transform duration-200 group-hover/ghost:translate-x-0.5 motion-reduce:transform-none"
      >
        →
      </span>
    </Link>
  );
}

/**
 * Editorial section wrapper.
 * Alternates subtle background tinting and generous vertical pacing.
 */
function Band({
  children,
  tinted = false,
  id,
  label,
  className = '',
}: {
  children: React.ReactNode;
  tinted?: boolean;
  id?: string;
  label: string;
  /** Mobile-order slot: lets the page re-sequence sections per viewport. */
  className?: string;
}) {
  return (
    <section
      id={id}
      aria-label={label}
      className={`scroll-mt-24 ${tinted ? 'border-y border-white/[0.07] bg-white/[0.012]' : ''} ${className}`}
    >
      {/* Mobile spacing 56px, desktop generous. Premium on phones is clarity, not size. */}
      <div className="mx-auto max-w-page px-5 py-14 sm:px-8 sm:py-20 lg:py-28">{children}</div>
    </section>
  );
}

function H2({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <h2
      className={`text-balance text-[1.65rem] font-semibold leading-[1.1] tracking-[-0.028em] text-white sm:text-[2.1rem] sm:leading-[1.06] lg:text-[2.8rem] ${className}`}
    >
      {children}
    </h2>
  );
}

function Lede({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <p className={`max-w-[60ch] text-pretty text-lead leading-[1.65] text-white/60 ${className}`}>
      {children}
    </p>
  );
}

/** Quiet gold orienting line. Sentence-case, restrained tracking; the heading carries the weight. */
function Marker({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex items-center gap-3 text-[11px] font-medium uppercase tracking-[0.18em] text-[#C9A227]/90">
      <span aria-hidden="true" className="h-px w-7 bg-[#C9A227]/50" />
      {children}
    </p>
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
    <li className="border-b border-white/[0.07]">
      <h3>
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          aria-controls={`${id}-panel`}
          id={`${id}-button`}
          className={`group flex w-full items-center justify-between gap-5 py-5 text-left transition-colors sm:py-[1.35rem] ${focusRing} rounded-lg`}
        >
          <span
            className={`text-[1rem] font-medium leading-snug tracking-[-0.01em] transition-colors duration-200 ${
              open ? 'text-[#C9A227]' : 'text-white/90 group-hover:text-white'
            }`}
          >
            {faq.q}
          </span>
          <span
            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition-all duration-300 ${
              open
                ? 'border-[#C9A227]/50 bg-[#C9A227]/10 text-[#C9A227]'
                : 'border-white/10 text-white/35 group-hover:border-white/25 group-hover:text-white/65'
            }`}
          >
            <ChevronDown
              aria-hidden="true"
              className={`h-3.5 w-3.5 transition-transform duration-300 motion-reduce:transition-none ${
                open ? 'rotate-180' : ''
              }`}
            />
          </span>
        </button>
      </h3>
      <div
        id={`${id}-panel`}
        role="region"
        aria-labelledby={`${id}-button`}
        className={`grid transition-all duration-300 ease-out motion-reduce:transition-none ${
          open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
        }`}
      >
        <div className="overflow-hidden">
          <p className="max-w-[62ch] pb-6 text-[0.95rem] leading-[1.75] text-white/60">
            {faq.a}
          </p>
        </div>
      </div>
    </li>
  );
}

/** Mobile FAQ order: the five reassurance answers first, the rest behind expansion. */
const FAQ_FEATURED = [0, 6, 7, 9, 11];
const FAQ_ORDER = [...FAQ_FEATURED, ...FAQS.map((_, i) => i).filter((i) => !FAQ_FEATURED.includes(i))];

export function ChefLanding() {
  const router = useRouter();
  const [openFaq, setOpenFaq] = React.useState<number>(0);
  const [submitting, setSubmitting] = React.useState(false);
  // Mobile progressive disclosure: 4 menu cards + full FAQ behind expansion.
  const [showAllMenus, setShowAllMenus] = React.useState(false);
  const [showAllFaqs, setShowAllFaqs] = React.useState(false);
  const visibleFaqs = showAllFaqs ? FAQ_ORDER : FAQ_ORDER.slice(0, 5);

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    const fd = new FormData(event.currentTarget);
    const read = (k: string) => String(fd.get(k) ?? '').trim();

    // Contact has no DB column (customer_id carries identity) — keep it in
    // notes so the manager sees it. Location *does* map to the API's `address`
    // column, so pass it as `address` as well as in the contact line.
    const contact = [read('name'), read('phone'), read('email'), read('location')]
      .filter(Boolean)
      .join(' · ');
    const notes = [read('message'), contact && `Contact: ${contact}`].filter(Boolean).join('\n');

    const params = new URLSearchParams();
    if (read('occasion')) params.set('occasion', read('occasion'));
    if (read('location')) params.set('address', read('location'));
    if (read('date')) params.set('date', read('date'));
    if (read('guests')) params.set('guests', read('guests'));
    if (notes) params.set('notes', notes);

    router.push(`${BOOK_PATH}?${params.toString()}`);
  }

  const todayIso = React.useMemo(() => new Date().toLocaleDateString('en-CA'), []);
  // Premium form system: calm labels, validation only after interaction
  // (user-invalid — never before touch), dark-scheme natives, 52px+ targets,
  // 16px text so iOS never zoom-jolts on focus. Single column on mobile.
  const field =
    `w-full min-h-[52px] appearance-none rounded-xl border border-white/[0.14] bg-white/[0.03] px-4 py-3.5 text-[16px] leading-relaxed text-white shadow-[inset_0_1px_2px_rgba(0,0,0,0.4)] caret-[#C9A227] placeholder:text-white/35 transition duration-200 hover:border-white/25 hover:bg-white/[0.05] focus:border-[#C9A227] focus:bg-black/80 focus:outline-none focus:ring-1 focus:ring-[#C9A227]/70 user-invalid:border-red-400/70 user-invalid:bg-red-500/[0.05] user-invalid:focus:border-red-400/80 user-invalid:focus:ring-red-400/40 ${focusRing} selection:bg-[#C9A227] selection:text-black`;
  const labelCls = 'mb-2 block text-[13px] font-medium tracking-[-0.005em] text-white/70 sm:text-sm';

  const [leadFeature, ...otherFeatures] = FEATURES;

  return (
    <div className="flex flex-col bg-black pb-24 selection:bg-[#C9A227] selection:text-black lg:-mb-12 lg:pb-0">
      {/* ── 1 · HERO (mobile: ~1.2–1.6 screens, one job per screen) ────────── */}
      <section aria-label="Chef on Demand" className="relative isolate order-1 overflow-hidden">
        {/* Single warm wash behind the copy; image carries its own backlight below */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-[10%] -top-[24%] h-[46rem] w-[46rem] rounded-full bg-[radial-gradient(circle,rgba(201,162,39,0.11),transparent_65%)] blur-3xl"
        />

        <div className="relative mx-auto grid max-w-page items-center gap-8 px-5 pt-8 pb-14 sm:gap-12 sm:px-8 sm:pt-14 sm:pb-20 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16 lg:pt-20 lg:pb-28">
          <div>
            <p className="inline-flex max-w-full items-center gap-2.5 rounded-full border border-[#C9A227]/25 bg-[#C9A227]/[0.06] py-1.5 pl-3.5 pr-4 text-left text-[11px] font-medium uppercase leading-relaxed tracking-[0.14em] text-[#C9A227]">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#C9A227]" aria-hidden="true" />
              Private chef at home<span className="hidden sm:inline"> · London &amp; South East</span>
            </p>

            <h1 className="mt-5 max-w-[14ch] text-balance text-[2.125rem] font-semibold leading-[1.05] tracking-[-0.032em] text-white sm:mt-6 sm:max-w-[16ch] sm:text-6xl sm:leading-[1.02] lg:text-[4rem]">
              A private chef for your table,{' '}
              <span className="font-normal text-white/55">not a caterer for your hall.</span>
            </h1>

            <p className="mt-4 max-w-[44ch] text-pretty text-[1rem] leading-[1.6] text-white/65 sm:mt-6 sm:text-lead">
              Checked, referenced chefs who cook and serve in your kitchen, for two or for twenty.
              Menu and fixed price agreed with you on one free call.
            </p>

            <div className="mt-7 flex flex-col gap-3 sm:mt-9 sm:flex-row sm:flex-wrap sm:items-center sm:gap-4 [&>a]:w-full [&>a]:justify-center sm:[&>a]:w-auto">
              <CtaLink href={BOOK_PATH}>Request a free callback</CtaLink>
              <GhostLink href="#how-it-works">How the call works</GhostLink>
            </div>
            <p className="mt-3 max-w-[46ch] text-meta leading-relaxed text-white/50 sm:mt-4">
              Free to enquire. An event manager calls within one working day.
            </p>

            {/* Trust strip: compact 2-col proof cards on mobile, hairline dividers on desktop */}
            <dl className="mt-7 grid grid-cols-2 gap-3 border-t border-white/10 pt-6 sm:mt-9 sm:gap-x-6 sm:gap-y-6 lg:grid-cols-4">
              {[
                { icon: ShieldCheck, term: 'ID, references, DBS & hygiene', detail: 'Checked for your home' },
                { icon: MapPin, term: 'London & Home Counties', detail: 'Seven days a week' },
                { icon: Users, term: '2 to 20+ guests', detail: 'Suppers to feasts' },
                { icon: Check, term: 'No payment until you confirm', detail: 'Fixed price on the call' },
              ].map(({ icon: Icon, term, detail }, i) => (
                <div
                  key={term}
                  className={`flex items-start gap-2.5 rounded-2xl border border-white/10 bg-white/[0.02] p-3 lg:rounded-none lg:border-0 lg:bg-transparent lg:p-0 lg:pl-6 lg:first:pl-0 ${
                    i > 0 ? 'lg:border-l lg:border-white/10' : ''
                  }`}
                >
                  <Icon className="mt-0.5 h-[15px] w-[15px] shrink-0 text-[#C9A227]" aria-hidden="true" />
                  <div>
                    <dt className="text-[13px] font-semibold leading-snug text-white/90">{term}</dt>
                    <dd className="mt-0.5 hidden text-meta leading-snug text-white/45 sm:block lg:block">{detail}</dd>
                  </div>
                </div>
              ))}
            </dl>
          </div>

          {/* Hero image: single frame, backlight, editorial caption */}
          <div className="relative">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -inset-x-6 -bottom-10 top-1/4 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(201,162,39,0.16),transparent_65%)] blur-3xl"
            />

            <figure className="relative rounded-[1.75rem] border border-white/[0.14] bg-white/[0.02] p-2 shadow-[0_40px_80px_-30px_rgba(0,0,0,0.9),0_24px_60px_-30px_rgba(201,162,39,0.22)]">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-10 top-2 z-10 h-px bg-gradient-to-r from-transparent via-[#C9A227]/50 to-transparent"
              />
              <div className="relative overflow-hidden rounded-[1.35rem]">
                <div className="aspect-[4/5] w-full sm:aspect-[5/5] lg:aspect-auto lg:h-[38rem]">
                  <Shot
                    src="/images/chef/hero.webp"
                    alt="A private chef plating the first course on a kitchen island in a Victorian London terraced home"
                    eager
                    className="h-full w-full object-cover"
                  />
                </div>
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-transparent"
                />
                <figcaption className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-5 sm:p-6">
                  <p className="text-body-sm font-medium tracking-[-0.005em] text-white/90">
                    Clapham, London
                    <span className="mt-0.5 block text-meta font-normal text-white/60">
                      Plating the first course, before guests sit
                    </span>
                  </p>
                </figcaption>
              </div>
            </figure>
          </div>
        </div>
      </section>

      {/* ── 2 · BUILT AROUND YOUR EVENING (confidence, not features) ───────── */}
      <Band tinted label="Why the experience works" className="order-2">
        <div className="max-w-2xl">
          <Marker>Why it works</Marker>
          <H2 className="mt-4">Built around your evening, not a package</H2>
          <Lede className="mt-4">
            No trays at the door, no directory gamble. A chef chosen for your table,
            cooking in your kitchen.
          </Lede>
        </div>

        <div className="mt-8 grid gap-8 sm:mt-14 sm:gap-10 lg:grid-cols-[5fr_7fr] lg:gap-14">
          {/* Lead statement: the one idea to remember */}
          <div className="relative flex flex-col justify-between overflow-hidden rounded-[1.75rem] border border-white/[0.12] bg-gradient-to-b from-white/[0.06] via-white/[0.02] to-transparent p-8 sm:p-9 lg:sticky lg:top-24 lg:self-start">
            <span
              aria-hidden="true"
              className="absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-[#C9A227]/80 to-transparent"
            />
            <div>
              <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-[#C9A227]/90">
                The difference
              </p>
              <h3 className="mt-3.5 text-balance text-2xl font-semibold tracking-[-0.02em] text-white sm:text-[1.7rem]">
                {leadFeature.title}
              </h3>
              <p className="mt-3.5 text-body leading-[1.7] text-white/60">
                {leadFeature.body}
              </p>
              <p className="mt-6 border-t border-white/10 pt-5 text-[1.05rem] font-medium leading-[1.5] tracking-[-0.01em] text-white/80">
                Dinner-party ease, without leaving your own dining room.
              </p>
            </div>

            <div className="mt-8 border-t border-white/10 pt-5">
              <p className="text-body-sm text-white/55">
                Menu and fixed price agreed on your free call ·{' '}
                <Link href="#register" className={`font-semibold text-[#C9A227] underline decoration-[#C9A227]/40 underline-offset-4 hover:decoration-[#C9A227] ${focusRing} rounded`}>
                  Start with the call
                </Link>
              </p>
            </div>
          </div>

          {/* Supporting facets: hairline editorial list, no index numerals */}
          <ul className="grid content-start gap-x-10 gap-y-9 sm:grid-cols-2">
            {otherFeatures.map(({ title, body }, idx) => (
              <li
                key={title}
                className={`border-t border-white/10 pt-5 ${idx === otherFeatures.length - 1 ? 'sm:col-span-2 sm:max-w-[32rem]' : ''}`}
              >
                <span aria-hidden="true" className="block h-px w-7 bg-[#C9A227]/70" />
                <h3 className="mt-3.5 text-title-xs font-semibold tracking-[-0.01em] text-white">
                  {title}
                </h3>
                <p className="mt-2 text-sm leading-[1.65] text-white/55">{body}</p>
              </li>
            ))}
          </ul>
        </div>
      </Band>

      {/* ── 3 · SAFETY TAKEN SERIOUSLY (mobile: heading → image → proof) ─── */}
      <Band label="Safety and vetting" className="order-3">
        <div className="flex flex-col gap-10 lg:grid lg:items-center lg:gap-x-16 lg:gap-y-8 lg:grid-cols-[1fr_1.08fr]">
          <div className="contents lg:col-start-2 lg:row-start-1 lg:block">
              <Marker>Vetting and safety</Marker>
              <H2 className="mt-4">Trusted in your home, by standard.</H2>
              <p className="mt-4 max-w-[42ch] text-balance text-[1.1rem] font-medium leading-[1.35] tracking-[-0.01em] text-white/90 sm:mt-5 sm:text-[1.35rem]">
                Nobody cooks in your kitchen until we know exactly who they are.
              </p>
              <p className="mt-3 max-w-[54ch] text-[0.95rem] leading-[1.65] text-white/60 sm:mt-4 sm:text-body sm:leading-[1.7]">
                A closed network. Every chef is checked, referenced and certified before
                a first booking, and every booking carries the same discipline.
              </p>
          </div>
          <figure className="relative order-2 rounded-[1.75rem] border border-white/[0.14] bg-white/[0.02] p-2 shadow-[0_30px_70px_-28px_rgba(0,0,0,0.9)] lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:order-none">
            <div className="relative aspect-[5/4] overflow-hidden rounded-[1.3rem]">
              <Shot
                src="/images/chef/safety.webp"
                alt="A chef wiping down a wooden worktop in a tidy sage-green British townhouse kitchen before guests arrive"
                className="h-full w-full object-cover"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent"
              />
              <p className="absolute left-4 top-4 inline-flex items-center gap-1.5 rounded-full border border-[#C9A227]/40 bg-black/65 px-3 py-1.5 text-caption font-semibold uppercase tracking-[0.14em] text-[#C9A227] backdrop-blur-md">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Verified network
              </p>
              <figcaption className="absolute bottom-4 left-4 right-4 flex items-center justify-between gap-3">
                <p className="rounded-full border border-white/20 bg-black/70 px-3.5 py-1.5 text-caption font-medium tracking-[0.04em] text-white/90 backdrop-blur-md">
                  Westminster · Pre-service setup
                </p>
              </figcaption>
            </div>
          </figure>

          <div className="order-3 lg:col-start-2 lg:row-start-2 lg:order-none">
            <ul className="grid gap-x-8 gap-y-5 sm:gap-y-6 sm:grid-cols-2">
              {[
                ['Identity and right to work', 'Seen in person from original documents. No admission without both.'],
                ['References that mention discretion', 'Conduct confirmed with head chefs and private households we trust.'],
                ['Food hygiene, current', 'Valid certification on file, checked before each season. Certificates seen, not claimed.'],
                ['Allergens handled with care', 'Requirements designed into the menu, confirmed on the call, briefed on the night.'],
                ['DBS-checked for family homes', 'Background checks completed for chefs working around children and vulnerable guests.'],
                ['Discreet by default', 'Quiet arrival, tidy working, private-household manners. Happy to sign an NDA.'],
              ].map(([title, detail]) => (
                <li key={title} className="border-t border-white/10 pt-4">
                  <p className="flex items-start gap-2.5 text-body font-semibold text-white">
                    <span aria-hidden="true" className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-[#C9A227]" />
                    {title}
                  </p>
                  <p className="mt-1.5 pl-4 text-sm leading-relaxed text-white/55">{detail}</p>
                </li>
              ))}
            </ul>

            <p className="mt-8 rounded-2xl border border-[#C9A227]/25 bg-[#C9A227]/[0.06] px-5 py-4 text-body-sm leading-relaxed text-white/70">
              Closed network, carefully kept. If a chef leaves the standard, they leave the network.
            </p>
          </div>
        </div>
      </Band>

      {/* ── 4 · MENUS (support layer; mobile: after matching via order) ─────── */}
      <Band tinted id="sample-menus" label="Sample menus" className="order-5 lg:order-4">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <Marker>Sample menus</Marker>
            <H2 className="mt-4">A sense of what we cook</H2>
            <Lede className="mt-4">
              Eight starting points. Your menu is written around your guests and
              kitchen on the call. These simply show range.
            </Lede>
          </div>
          <p className="hidden shrink-0 text-body-sm text-white/45 lg:block lg:pb-1 lg:text-right">
            Final menu agreed on your free call
          </p>
        </div>

        <ul className="mt-8 grid gap-3 sm:mt-10 sm:gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {MENUS.map((menu, mi) => (
            <li
              key={menu.cuisine}
              className={mi >= 4 && !showAllMenus ? 'hidden lg:list-item' : undefined}
            >
              <Link
                href={`${BOOK_PATH}?cuisine=${encodeURIComponent(menu.cuisine)}`}
                className={`group relative flex h-full min-h-[16rem] flex-col justify-end overflow-hidden rounded-[1.25rem] border border-white/[0.1] shadow-[0_18px_44px_-20px_rgba(0,0,0,0.85)] transition duration-300 hover:-translate-y-1 hover:border-[#C9A227]/50 hover:shadow-[0_26px_54px_-20px_rgba(201,162,39,0.25)] active:scale-[0.99] motion-reduce:hover:transform-none sm:min-h-[18rem] ${focusRing}`}
              >
                <Shot
                  src={menu.image}
                  alt={menu.title}
                  className="absolute inset-0 h-full w-full object-cover transition duration-700 ease-out group-hover:scale-[1.04] group-focus-visible:scale-[1.04] motion-reduce:transition-none"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-black via-black/78 to-black/10"
                />
                <div className="relative p-5">
                  <p className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.16em] text-[#C9A227]/90">
                    <span aria-hidden="true" className="h-px w-4 bg-[#C9A227]/60" />
                    {menu.cuisine}
                  </p>
                  <h3 className="mt-2 text-balance text-[1.05rem] font-semibold leading-snug tracking-[-0.01em] text-white">
                    {menu.title}
                  </h3>
                  <p className="mt-1 text-[0.9rem] leading-snug text-white/60">{menu.line}</p>

                  <ul className="mt-3 space-y-1 border-t border-white/10 pt-3 text-[13px] leading-relaxed text-white/55">
                    {menu.dishes.map((dish, di) => (
                      <li key={dish} className={`flex items-baseline gap-2 ${di >= 2 ? 'hidden sm:flex' : ''}`}>
                        <span className="h-1 w-1 shrink-0 translate-y-[-2px] rounded-full bg-[#C9A227]/70" aria-hidden="true" />
                        <span>{dish}</span>
                      </li>
                    ))}
                  </ul>

                  <p className="mt-3 inline-flex min-h-[44px] items-center gap-1.5 text-[13px] font-semibold text-[#C9A227]">
                    <span className="underline decoration-[#C9A227]/35 underline-offset-4 transition group-hover:decoration-[#C9A227]">
                      Request this style
                    </span>
                    <span aria-hidden="true" className="transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transform-none">→</span>
                  </p>
                </div>
              </Link>
            </li>
          ))}
        </ul>

        {/* Mobile: range teaser first, full set on demand. Desktop shows all eight. */}
        {!showAllMenus && (
          <div className="mt-6 flex justify-center lg:hidden">
            <button
              type="button"
              onClick={() => setShowAllMenus(true)}
              aria-expanded={showAllMenus}
              className={`inline-flex min-h-[52px] items-center justify-center gap-2 rounded-full border border-white/[0.16] bg-white/[0.02] px-8 text-sm font-semibold text-white/90 transition hover:border-[#C9A227]/50 hover:bg-white/[0.05] hover:text-white active:scale-[0.99] ${focusRing}`}
            >
              Show all 8 styles
              <ChevronDown aria-hidden="true" className="h-4 w-4 text-[#C9A227]" />
            </button>
          </div>
        )}

        <div className="mt-8 flex flex-col items-center gap-4 border-t border-white/[0.07] pt-8 sm:flex-row sm:justify-between">
          <p className="max-w-[52ch] text-body-sm leading-relaxed text-white/50">
            Every dish is a starting point. Courses are written for your table, not picked from a list.
          </p>
          <Link
            href={BOOK_PATH}
            className={`shrink-0 text-body-sm font-semibold text-[#C9A227] underline decoration-[#C9A227]/40 underline-offset-4 hover:decoration-[#C9A227] ${focusRing} rounded`}
          >
            Not sure which fits? Talk it through on the call →
          </Link>
        </div>
      </Band>

      {/* ── 5 · MATCHED, NOT LISTED (mobile: before menus via order) ───────── */}
      <Band label="Our chef matching service" className="order-4 lg:order-5">
        {/* Mobile: intro, photograph, then the promise. Desktop: copy left, photograph right. */}
        <div className="flex flex-col gap-10 lg:grid lg:grid-cols-[1.08fr_0.92fr] lg:grid-rows-[auto_1fr] lg:items-start lg:gap-x-16 lg:gap-y-8">
          <div className="lg:col-start-1 lg:row-start-1">
            <Marker>Chef matching</Marker>
            <H2 className="mt-4">Matched to your home, not picked from a list.</H2>
            <p className="mt-5 max-w-[44ch] text-balance text-[1.2rem] font-medium leading-[1.35] tracking-[-0.015em] text-white/90 sm:text-[1.35rem] sm:leading-[1.3]">
              You never gamble on a stranger. We choose the right chef for your date, kitchen and style.
            </p>
            <p className="mt-4 max-w-[54ch] text-[0.95rem] leading-[1.65] text-white/60 sm:text-body sm:leading-[1.7]">
              An anniversary for two needs fine-dining precision. A garden feast for twenty
              needs command of live fire. Tell us about the evening and we match
              repertoire, pace and temperament, then introduce you by name.
            </p>
          </div>

          <figure className="relative rounded-[1.75rem] border border-white/[0.14] bg-white/[0.02] p-2 shadow-[0_36px_80px_-30px_rgba(0,0,0,0.9)] lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-center">
            <div className="relative aspect-[4/5] overflow-hidden rounded-[1.3rem]">
              <Shot
                src="/images/chef/showcase.webp"
                alt="A private chef in a charcoal apron finishing a plate mid-service at a Richmond dinner party"
                className="h-full w-full object-cover"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/10 to-transparent"
              />
              <figcaption className="absolute inset-x-4 bottom-4">
                <div className="flex items-center justify-between gap-3">
                  <p className="whitespace-nowrap rounded-full border border-white/20 bg-black/70 px-3.5 py-1.5 text-caption font-medium tracking-[0.04em] text-white/90 backdrop-blur-md">
                    Richmond · Mid-service
                  </p>
                  <p className="shrink-0 rounded-full border border-[#C9A227]/40 bg-black/60 px-3 py-1.5 text-caption font-semibold uppercase tracking-[0.14em] text-[#C9A227] backdrop-blur-md">
                    Hand-matched
                  </p>
                </div>
                <p className="mt-3 rounded-2xl border border-white/15 bg-black/70 px-4 py-3 text-body-sm leading-relaxed text-white/80 backdrop-blur-md">
                  Chosen for the brief, introduced by name. You speak before the night, not after.
                </p>
              </figcaption>
            </div>
          </figure>

          <div className="lg:col-start-1 lg:row-start-2">
            <ol className="grid gap-0 rounded-2xl border border-white/10 bg-white/[0.015] sm:grid-cols-3">
              {[
                ['You tell us', 'Date, guests, tastes, kitchen.'],
                ['We hand-pick', 'One chef, chosen for the brief.'],
                ['You meet first', 'Intro call before the night.'],
              ].map(([title, desc], i) => (
                <li key={title} className={`px-5 py-4 ${i > 0 ? 'border-t border-white/10 sm:border-l sm:border-t-0' : ''}`}>
                  <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-[#C9A227]/85">
                    {i + 1} · {title}
                  </p>
                  <p className="mt-1.5 text-body-sm leading-relaxed text-white/60">{desc}</p>
                </li>
              ))}
            </ol>

            <ul className="mt-6 border-t border-white/10">
              {[
                ['Paired to your kitchen and diets', 'Cuisine, allergies and domestic equipment checked before anyone is offered.'],
                ['Chefs we know personally', 'Restaurant and private-household cooks, tried with us and invited in. Never an open list.'],
                ['No surprises on the night', 'Timings, table and arrival agreed with your chef directly, ahead of the evening.'],
              ].map(([title, desc]) => (
                <li key={title} className="flex items-start gap-3.5 border-b border-white/[0.07] py-4">
                  <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-[#C9A227]" aria-hidden="true" />
                  <div>
                    <h3 className="text-body font-semibold tracking-[-0.005em] text-white">{title}</h3>
                    <p className="mt-1 text-body-sm leading-relaxed text-white/55">{desc}</p>
                  </div>
                </li>
              ))}
            </ul>

            <div className="mt-9 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-4 [&>a]:w-full [&>a]:justify-center sm:[&>a]:w-auto">
              <CtaLink href={`${BOOK_PATH}?chef=requested`} icon={false}>
                Request your chef
              </CtaLink>
              <GhostLink href="#register" className="hidden sm:inline-flex">Register your event</GhostLink>
            </div>
            <p className="mt-4 text-meta leading-relaxed text-white/45">
              Introduced before you commit · Fixed price on the call
            </p>
          </div>
        </div>
      </Band>

      {/* ── 6 · THREE STEPS, ONE CALL (quiet, low-friction) ────────────────── */}
      <Band tinted id="how-it-works" label="How booking works" className="order-6">
        <div className="mx-auto max-w-2xl text-center">
          <p className="flex items-center justify-center gap-3 text-[11px] font-medium uppercase tracking-[0.18em] text-[#C9A227]/90">
            <span aria-hidden="true" className="h-px w-7 bg-[#C9A227]/50" />
            How it works
            <span aria-hidden="true" className="h-px w-7 bg-[#C9A227]/50" />
          </p>
          <H2 className="mt-4">Three steps, one call</H2>
          <p className="mx-auto mt-4 max-w-[46ch] text-body leading-relaxed text-white/60">
            Easy and personal. Most enquiries take two minutes; the call does the rest.
          </p>
        </div>

        <ol className="mx-auto mt-8 grid max-w-5xl gap-0 sm:mt-12 sm:grid-cols-3">
          {STEPS.map((step, i) => (
            <li
              key={step.title}
              className={`relative px-2 pb-8 pt-2 text-center sm:px-8 sm:pb-2 sm:text-left ${
                i > 0 ? 'border-t border-white/10 sm:border-l sm:border-t-0' : 'border-t border-white/10 sm:border-t-0'
              } ${i === 0 ? 'sm:border-l-0' : ''}`}
            >
              <span
                aria-hidden="true"
                className="block text-[11px] font-medium uppercase tracking-[0.18em] text-[#C9A227]/80"
              >
                Step {i + 1}
              </span>
              <h3 className="mt-3 text-balance text-title-xs font-semibold leading-snug tracking-[-0.01em] text-white">
                {step.title}
              </h3>
              <p className="mx-auto mt-2 max-w-[30ch] text-body-sm leading-[1.7] text-white/55 sm:mx-0">
                {step.body}
              </p>
            </li>
          ))}
        </ol>
        <div aria-hidden="true" className="mx-auto mt-2 h-px max-w-5xl bg-white/10" />

        <p className="mx-auto mt-7 flex max-w-[62ch] items-start justify-center gap-2.5 text-center text-body-sm leading-relaxed text-white/60">
          <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#C9A227]" aria-hidden="true" />
          <span>
            Free to enquire. Your fixed price is agreed on the call, and you can
            cancel free any time before you confirm.
          </span>
        </p>
        <div className="mt-7 flex flex-col items-center gap-3">
          <CtaLink href={BOOK_PATH}>Request a free callback</CtaLink>
          <p className="text-meta text-white/45">Typically a reply within one working day</p>
        </div>
      </Band>

      {/* ── 7 · HOSTING AT HOME (mobile: single checklist card) ─────────────── */}
      <Band label="Hosting at home, handled" className="order-7">
        <div className="grid gap-12 lg:grid-cols-[0.9fr_1.4fr] lg:gap-16">
          <div className="lg:self-start">
            <Marker>Hosting at home</Marker>
            <H2 className="mt-4">Hosting, without the hovering.</H2>
            <p className="mt-5 max-w-[38ch] text-balance text-[1.2rem] font-medium leading-[1.4] tracking-[-0.01em] text-white/85">
              The questions every host asks, answered in how we work.
            </p>
            <Lede className="mt-4">
              Real kitchens, real dining rooms, guests you care about. Built for that, not for banquet halls.
            </Lede>

            {/* The proof the checklist describes: host seated, chef through the doorway */}
            <figure className="relative mt-8 rounded-[1.75rem] border border-white/[0.14] bg-white/[0.02] p-2 shadow-[0_30px_70px_-28px_rgba(0,0,0,0.9)] lg:mt-10">
              <div className="relative aspect-[4/5] overflow-hidden rounded-[1.3rem]">
                <Shot
                  src="/images/chef/hosting.webp"
                  alt="A host laughing with guests at a candlelit table in a London dining room while the chef plates the next course through the kitchen doorway"
                  className="h-full w-full object-cover"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-transparent"
                />
                <figcaption className="absolute inset-x-0 bottom-0 p-5">
                  <p className="text-body-sm font-medium tracking-[-0.005em] text-white/90">
                    Islington, London
                    <span className="mt-0.5 block text-meta font-normal text-white/60">
                      Main course down, host still in their chair
                    </span>
                  </p>
                </figcaption>
              </div>
            </figure>

            {/* Desktop only: mobile takes its CTA under the checklist instead */}
            <div className="mt-8 hidden flex-col gap-3 lg:flex [&>a]:w-auto">
              <CtaLink href={BOOK_PATH}>Register your event</CtaLink>
              <p className="text-meta leading-relaxed text-white/45">A reply within one working day</p>
            </div>
          </div>

          {/* Host-concern proof: one checklist card on mobile, ledger on desktop.
              Sticky on lg so it stays beside the taller photo column. */}
          <div className="lg:sticky lg:top-24 lg:self-start">
            <ul className="content-start divide-y divide-white/[0.07] overflow-hidden rounded-2xl border border-white/10 bg-white/[0.015] sm:grid sm:gap-x-10 sm:divide-y-0 sm:rounded-none sm:border-0 sm:bg-transparent">
              {PROMISES.map(({ title, body }, i) => (
                <li
                  key={title}
                  className={`px-5 py-4 sm:border-t sm:border-white/10 sm:px-0 sm:py-6 ${i < 2 ? 'sm:border-t-0 sm:pt-0' : ''} ${i === 0 ? 'sm:pt-0' : ''}`}
                >
                  <h3 className="flex items-start gap-2.5 text-[0.95rem] font-semibold tracking-[-0.005em] text-white sm:text-body">
                    <Check aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-[#C9A227]" />
                    {title}
                  </h3>
                  <p className="mt-1.5 pl-6 text-sm leading-[1.65] text-white/55">{body}</p>
                </li>
              ))}
            </ul>
            <p className="mt-6 rounded-2xl border border-white/10 bg-white/[0.02] px-5 py-4 text-body-sm leading-relaxed text-white/60">
              If it matters to your evening, bring it to the call. Timings, table, kitchen,
              children, neighbours, parking. Planned before, not improvised on the night.
            </p>
            <div className="mt-6 flex flex-col gap-3 lg:hidden [&>a]:w-full [&>a]:justify-center">
              <CtaLink href={BOOK_PATH}>Register your event</CtaLink>
            </div>
          </div>
        </div>
      </Band>

      {/* ── 8 · GOOD TO KNOW (mobile: top 5 + expansion) ────────────────────── */}
      <Band tinted label="Frequently asked questions" className="order-8">
        <div className="grid gap-10 lg:grid-cols-[0.85fr_1.65fr] lg:gap-16">
          <div className="lg:sticky lg:top-24 lg:self-start">
            <Marker>Questions</Marker>
            <H2 className="mt-4">Good to know</H2>
            <Lede className="mt-4">
              What hosts usually ask before the call. Anything particular to your
              evening, bring it. That is what the call is for.
            </Lede>
            <p className="mt-6 text-body-sm leading-relaxed text-white/55">
              Still unsure?{' '}
              <Link href={BOOK_PATH} className={`font-semibold text-[#C9A227] underline decoration-[#C9A227]/40 underline-offset-4 hover:decoration-[#C9A227] ${focusRing} rounded`}>
                Ask on your free call
              </Link>
            </p>
          </div>

          <div className="max-w-[68ch]">
            <ul className="border-t border-white/[0.07]">
              {visibleFaqs.map((i) => (
                <FaqItem
                  key={FAQS[i].q}
                  id={`faq-${i}`}
                  faq={FAQS[i]}
                  open={openFaq === i}
                  onToggle={() => setOpenFaq((cur) => (cur === i ? -1 : i))}
                />
              ))}
            </ul>
            {!showAllFaqs && (
              <button
                type="button"
                onClick={() => setShowAllFaqs(true)}
                aria-expanded={showAllFaqs}
                className={`mt-5 inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full border border-white/[0.14] bg-white/[0.02] px-6 text-sm font-semibold text-white/85 transition hover:border-[#C9A227]/50 hover:text-white active:scale-[0.99] sm:w-auto ${focusRing}`}
              >
                More questions
                <span aria-hidden="true" className="text-[13px] font-normal text-white/45">
                  ({FAQ_ORDER.length - visibleFaqs.length} more)
                </span>
                <ChevronDown aria-hidden="true" className="h-4 w-4 text-[#C9A227]" />
              </button>
            )}
          </div>
        </div>
      </Band>

      {/* ── 9 · REGISTER YOUR EVENT (mobile: 1-col, 52px controls) ──────────── */}
      <Band id="register" label="Register your event" className="order-9">
        <div className="mx-auto max-w-xl text-center">
          <p className="inline-flex items-center gap-3 text-[11px] font-medium uppercase tracking-[0.18em] text-[#C9A227]/90">
            <span aria-hidden="true" className="h-px w-7 bg-[#C9A227]/50" />
            Start with a call
            <span aria-hidden="true" className="h-px w-7 bg-[#C9A227]/50" />
          </p>
          <H2 className="mt-4">Register your event</H2>
          <p className="mx-auto mt-4 max-w-[52ch] text-pretty text-body leading-[1.7] text-white/65">
            Share a few details. An event manager calls within one working day to
            compose your menu and confirm one fixed price.
          </p>
          {/* What happens next, in one glance */}
          <ol className="mx-auto mt-6 flex max-w-md items-start justify-center gap-2 text-left sm:gap-3">
            {['Register today', 'We call within a day', 'Confirm a fixed price'].map((s, i) => (
              <li key={s} className="flex flex-1 items-start gap-2">
                {i > 0 && <span aria-hidden="true" className="mt-[9px] h-px flex-1 bg-white/10" />}
                <div className="shrink-0">
                  <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#C9A227]/85">{i + 1}</p>
                  <p className="mt-0.5 text-[13px] font-medium text-white/70">{s}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>

        <div className="relative mx-auto mt-10 max-w-3xl">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -inset-x-12 -bottom-12 top-1/4 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(201,162,39,0.14),transparent_65%)] blur-3xl"
          />

          <form
            onSubmit={handleSubmit}
            aria-label="Register your event for a free callback"
            className="relative overflow-hidden rounded-[1.75rem] border border-white/[0.14] bg-gradient-to-b from-[#171309]/95 to-black/95 p-6 shadow-[0_44px_110px_-36px_rgba(201,162,39,0.35),0_30px_70px_-30px_rgba(0,0,0,0.9)] backdrop-blur-sm sm:p-10"
          >
            <span
              aria-hidden="true"
              className="absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-[#C9A227]/70 to-transparent"
            />

            {/* Contact */}
            <fieldset className="min-w-0">
              <legend className="px-0">
                <span className="text-[1.05rem] font-semibold tracking-[-0.01em] text-white">How we reach you</span>
              </legend>
              <div className="mt-6 grid min-w-0 gap-x-5 gap-y-6 sm:grid-cols-2">
                <div>
                  <label htmlFor="cf-name" className={labelCls}>
                    Full name <span aria-hidden="true" className="font-normal text-[#C9A227]">*</span>
                  </label>
                  <input
                    id="cf-name"
                    name="name"
                    required
                    aria-required="true"
                    autoComplete="name"
                    enterKeyHint="next"
                    className={field}
                    placeholder="Your name"
                  />
                </div>

                <div>
                  <label htmlFor="cf-phone" className={labelCls}>
                    Phone <span aria-hidden="true" className="font-normal text-[#C9A227]">*</span>
                  </label>
                  <input
                    id="cf-phone"
                    name="phone"
                    type="tel"
                    required
                    aria-required="true"
                    autoComplete="tel"
                    enterKeyHint="next"
                    className={field}
                    placeholder="07700 900 123"
                    aria-describedby="cf-phone-hint"
                  />
                  <p id="cf-phone-hint" className="mt-2 text-[13px] leading-snug text-white/40">We only call about this event. No lists, no spam.</p>
                </div>

                <div>
                  <label htmlFor="cf-email" className={labelCls}>
                    Email <span aria-hidden="true" className="font-normal text-[#C9A227]">*</span>
                  </label>
                  <input
                    id="cf-email"
                    name="email"
                    type="email"
                    required
                    aria-required="true"
                    autoComplete="email"
                    enterKeyHint="next"
                    className={field}
                    placeholder="you@example.co.uk"
                  />
                </div>

                <div>
                  <label htmlFor="cf-location" className={labelCls}>
                    Where is the event <span aria-hidden="true" className="font-normal text-[#C9A227]">*</span>
                  </label>
                  <div className="group relative">
                    <select
                      id="cf-location"
                      name="location"
                      required
                      aria-required="true"
                      className={`${field} cursor-pointer pr-11 [color-scheme:dark]`}
                      defaultValue=""
                    >
                      <option value="" disabled className="bg-[#141414] text-white/50">
                        Choose your area
                      </option>
                      {LOCATIONS.map((l) => (
                        <option key={l} value={l} className="bg-[#141414] text-white">
                          {l}
                        </option>
                      ))}
                    </select>
                    <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-white/45 transition-colors group-focus-within:text-[#C9A227]" />
                  </div>
                </div>
              </div>
            </fieldset>

            {/* Event */}
            <fieldset className="mt-10 min-w-0 border-t border-white/10 pt-8">
              <legend className="px-0">
                <span className="text-[1.05rem] font-semibold tracking-[-0.01em] text-white">About the evening</span>
              </legend>

              <div className="mt-6 grid min-w-0 gap-x-5 gap-y-6 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label htmlFor="cf-occasion" className={labelCls}>
                    What are you celebrating <span aria-hidden="true" className="font-normal text-[#C9A227]">*</span>
                  </label>
                  <div className="group relative">
                    <select
                      id="cf-occasion"
                      name="occasion"
                      required
                      aria-required="true"
                      className={`${field} cursor-pointer pr-11 [color-scheme:dark]`}
                      defaultValue=""
                    >
                      <option value="" disabled className="bg-[#141414] text-white/50">
                        Choose an occasion
                      </option>
                      {ENQUIRY_TYPES.map((t) => (
                        <option key={t.label} value={t.value} className="bg-[#141414] text-white">
                          {t.label}
                        </option>
                      ))}
                    </select>
                    <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-white/45 transition-colors group-focus-within:text-[#C9A227]" />
                  </div>
                </div>

                <div>
                  <label htmlFor="cf-date" className={labelCls}>
                    Preferred date <span className="font-normal text-white/40">(if known)</span>
                  </label>
                  <DateField
                    id="cf-date"
                    name="date"
                    min={todayIso}
                    aria-describedby="cf-date-hint"
                    className={field}
                  />
                  <p id="cf-date-hint" className="mt-2 text-[13px] leading-snug text-white/40">Weekends fill first. Approximate is fine.</p>
                </div>

                <div>
                  <label htmlFor="cf-guests" className={labelCls}>
                    Guests <span className="font-normal text-white/40">(rough count)</span>
                  </label>
                  <input
                    id="cf-guests"
                    name="guests"
                    type="number"
                    min={1}
                    max={200}
                    inputMode="numeric"
                    className={`${field} [color-scheme:dark]`}
                    placeholder="e.g. 10"
                    aria-describedby="cf-guests-hint"
                  />
                  <p id="cf-guests-hint" className="mt-2 text-[13px] leading-snug text-white/40">2 to 20+ is typical. Larger, we plan by phone.</p>
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="cf-message" className={labelCls}>
                    Anything that shapes the menu <span className="font-normal text-white/40">(optional)</span>
                  </label>
                  <textarea
                    id="cf-message"
                    name="message"
                    rows={4}
                    maxLength={1000}
                    aria-describedby="cf-message-hint"
                    className={`${field} min-h-[7.5rem] resize-y leading-[1.65]`}
                    placeholder="Allergies, diets, your kitchen, timings. Write freely, or leave this for the call."
                  />
                  <p id="cf-message-hint" className="mt-2 text-[13px] leading-snug text-white/40">Empty is fine. Most detail is easier on the call.</p>
                </div>
              </div>
            </fieldset>

            {/* Handoff */}
            <div className="mt-10 border-t border-white/10 pt-7">
              <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] px-5 py-4">
                <div className="flex items-start gap-2.5">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#C9A227]" aria-hidden="true" />
                  <div>
                    <p className="text-[14px] font-medium leading-relaxed text-white/80">
                      Free to enquire. Fixed price agreed on the call.
                    </p>
                    <p className="mt-1 text-[13px] leading-relaxed text-white/45">
                      No payment until you confirm, and you can cancel free before then.
                      We only use your details to arrange this event.
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-6 flex flex-col gap-4">
                <button
                  type="submit"
                  disabled={submitting}
                  aria-live="polite"
                  style={{ backgroundImage: CTA_FILL }}
                  className={`inline-flex w-full items-center justify-center gap-2.5 rounded-full px-8 py-[1.1rem] text-sm font-semibold text-black shadow-[0_14px_30px_-10px_rgba(201,162,39,0.45)] transition duration-200 hover:brightness-[1.07] hover:shadow-[0_18px_38px_-10px_rgba(201,162,39,0.55)] active:scale-[0.99] disabled:cursor-wait disabled:opacity-70 sm:mx-auto sm:w-auto sm:min-w-[19rem] ${focusRing}`}
                >
                  <PhoneCall className="h-4 w-4" aria-hidden="true" />
                  {submitting ? 'Taking you to booking…' : 'Request a free callback'}
                </button>
                <p className="flex items-center justify-center gap-1.5 text-center text-[13px] text-white/45">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  An event manager calls within one working day
                </p>
              </div>
            </div>
          </form>

          {HAS_BOOKING_MANAGER_PHONE && (
            <p className="mt-6 text-center text-[13px] leading-relaxed text-white/45">
              Prefer to talk now?{' '}
              <a href={`tel:${BOOKING_MANAGER_PHONE}`} className={`font-semibold text-[#C9A227] underline decoration-[#C9A227]/40 underline-offset-4 ${focusRing} rounded`}>
                Call the booking line
              </a>
            </p>
          )}
        </div>
      </Band>
    </div>
  );
}
