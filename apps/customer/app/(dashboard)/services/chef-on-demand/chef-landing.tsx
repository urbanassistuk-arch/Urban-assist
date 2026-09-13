'use client';

// Chef on Demand landing — premium black/gold treatment.
//
// This page deliberately leaves the customer app's ink/ember world. That was a
// standing rule (chef-showcase.tsx carried "no gold" in a comment) and the
// owner overrode it on 2026-09-14: the flagship premium surface gets its own
// skin. Everywhere else in the customer app stays ink/ember, and gold in the
// admin app is a separate, unrelated token set.
//
// One rule the rebrand does NOT touch: no number that looks like a price
// appears anywhere on this page. The whole model is that the menu and the
// price are fixed personally on a free call.
import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronDown, Clock, PhoneCall } from 'lucide-react';
import {
  BOOK_PATH,
  ENQUIRY_TYPES,
  FAQS,
  FEATURES,
  INCLUDED,
  LOCATIONS,
  MENUS,
  STEPS,
} from './data';

const GOLD = '#C9A227';
/** One definition of the CTA fill so a button can't drift from the others. */
const CTA_FILL = `linear-gradient(135deg, ${GOLD}, #a87f1c)`;

const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A227] focus-visible:ring-offset-2 focus-visible:ring-offset-black';

/**
 * Photograph with a gold-tinted fallback.
 *
 * Several of these files are not in the repo yet. A broken <img> on the
 * flagship page is worse than no photograph, so a failed load swaps to a
 * gradient panel that still reads as intentional.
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
  // onError alone is not enough. The markup is server-rendered, so an image
  // that 404s does so BEFORE hydration attaches the handler — the error is
  // simply missed and a broken icon survives. Below-the-fold images happen to
  // work because they load after hydration; the eager hero never did. This
  // re-checks the real decode state once on mount and catches both.
  React.useEffect(() => {
    const el = ref.current;
    if (el && el.complete && el.naturalWidth === 0) setFailed(true);
  }, []);
  if (failed) {
    return (
      <div
        aria-hidden="true"
        className={`bg-[radial-gradient(circle_at_30%_25%,rgba(201,162,39,0.28),transparent_60%),linear-gradient(135deg,#161208,#000)] ${className}`}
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

function Eyebrow({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-xs font-semibold uppercase tracking-[0.28em] text-[#C9A227]">{children}</p>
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
      className={`inline-flex items-center justify-center gap-2 rounded-full px-6 py-3 text-sm font-semibold text-black transition hover:brightness-110 active:scale-[0.99] ${focusRing}`}
    >
      {icon && <PhoneCall className="h-4 w-4" aria-hidden="true" />}
      {children}
    </Link>
  );
}

/** Alternating band. The subtle wash is what separates sections on pure black. */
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
      className={tinted ? 'border-y border-white/10 bg-white/[0.02]' : undefined}
    >
      <div className="mx-auto max-w-page px-6 py-16 lg:py-24">{children}</div>
    </section>
  );
}

function FaqItem({ faq, open, onToggle, id }: { faq: { q: string; a: string }; open: boolean; onToggle: () => void; id: string }) {
  return (
    <li className="border-b border-white/10">
      <h3>
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          aria-controls={`${id}-panel`}
          id={`${id}-button`}
          className={`flex w-full items-center justify-between gap-6 py-5 text-left ${focusRing}`}
        >
          <span className="text-base font-semibold tracking-tight text-white">{faq.q}</span>
          <ChevronDown
            aria-hidden="true"
            className={`h-5 w-5 shrink-0 text-[#C9A227] transition-transform duration-300 motion-reduce:transition-none ${open ? 'rotate-180' : ''}`}
          />
        </button>
      </h3>
      {/* grid-template-rows 0fr→1fr animates to the content's real height,
          which a max-height guess cannot do without either clipping a long
          answer or easing through dead space. */}
      <div
        id={`${id}-panel`}
        role="region"
        aria-labelledby={`${id}-button`}
        className={`grid transition-all duration-300 ease-out motion-reduce:transition-none ${open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}
      >
        <div className="overflow-hidden">
          <p className="max-w-2xl pb-5 pr-10 text-[15px] leading-relaxed text-white/60">{faq.a}</p>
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
    // Rather than ship params it would drop on the floor, the contact details
    // the visitor just typed are folded into the notes prefill so nothing they
    // entered is lost between the two forms.
    const contact = [read('name'), read('phone'), read('email'), read('location')]
      .filter(Boolean)
      .join(' · ');
    const notes = [read('message'), contact && `Contact: ${contact}`]
      .filter(Boolean)
      .join('\n');

    const params = new URLSearchParams();
    if (read('occasion')) params.set('occasion', read('occasion'));
    if (read('date')) params.set('date', read('date'));
    if (read('guests')) params.set('guests', read('guests'));
    if (notes) params.set('notes', notes);
    router.push(`${BOOK_PATH}?${params.toString()}`);
  }

  const field =
    `w-full rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 text-sm text-white placeholder:text-white/30 transition focus:border-[#C9A227]/50 ${focusRing}`;
  const labelCls = 'mb-2 block text-xs font-medium uppercase tracking-wider text-white/50';

  return (
    // pb-36 reserves room for the fixed CTA bar AND, on phones, the tab bar it
    // sits above — without it the submit button hides behind them. The bar
    // shows at every width, as it did before this rebuild.
    <div className="bg-black pb-36">
      {/* 1 — Hero */}
      <section aria-label="Chef on Demand" className="relative overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-40 -top-40 h-[38rem] w-[38rem] rounded-full bg-[radial-gradient(circle,rgba(201,162,39,0.16),transparent_65%)] blur-2xl"
        />
        <div className="relative mx-auto grid max-w-page items-center gap-12 px-6 py-16 lg:grid-cols-2 lg:gap-16 lg:py-24">
          <div>
            <Eyebrow>Premium service</Eyebrow>
            <h1 className="mt-5 text-4xl font-semibold leading-[1.05] tracking-tight text-white sm:text-5xl">
              Chef on Demand
            </h1>
            <p className="mt-6 text-2xl font-semibold leading-[1.25] tracking-tight text-white/90 sm:text-[28px]">
              Top private chefs,
              <br />
              <span className="text-white/70">from intimate dinners to grand celebrations,</span>
              <br />
              cooked &amp; served in your home.
            </p>
            <p className="mt-6 max-w-lg text-[15px] leading-relaxed text-white/60">
              Pro chefs cook &amp; serve at your home — parties, birthdays, family dinners.
              Every event is priced personally on a free call, because no two menus are the
              same.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <CtaLink href={BOOK_PATH}>Request a free callback</CtaLink>
              <a
                href="#sample-menus"
                className={`inline-flex items-center justify-center rounded-full border border-white/20 px-6 py-3 text-sm font-semibold text-white transition hover:border-white/40 hover:bg-white/5 ${focusRing}`}
              >
                View sample menus
              </a>
            </div>
            <p className="mt-5 text-sm text-white/40">
              Ideal for 2–20+ guests · Restaurant-style dining at home
            </p>
          </div>
          <div className="relative aspect-[4/3] overflow-hidden rounded-3xl border border-white/10 lg:aspect-[5/4]">
            <Shot
              src="/images/chef/hero.webp"
              alt="A private chef plating a course in a home kitchen during an event"
              eager
              className="h-full w-full object-cover"
            />
          </div>
        </div>
      </section>

      {/* 2 — Solutions */}
      <Band tinted label="What you get">
        <Eyebrow>Tailored to your needs</Eyebrow>
        <h2 className="mt-4 max-w-2xl text-3xl font-semibold tracking-tight text-white sm:text-4xl">
          Private chef solutions, built around your evening
        </h2>
        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, body }) => (
            <div
              key={title}
              className="rounded-3xl border border-white/10 bg-white/[0.04] p-7 backdrop-blur-xl transition hover:border-[#C9A227]/30 hover:bg-white/[0.06]"
            >
              <Icon className="h-6 w-6 text-[#C9A227]" aria-hidden="true" />
              <h3 className="mt-5 text-lg font-semibold tracking-tight text-white">{title}</h3>
              <p className="mt-2.5 text-sm leading-relaxed text-white/60">{body}</p>
            </div>
          ))}
        </div>
      </Band>

      {/* 3 — Safety */}
      <Band label="Safety">
        <div className="grid items-center gap-12 lg:grid-cols-[1.15fr_1fr] lg:gap-16">
          <div>
            <Eyebrow>Vetting</Eyebrow>
            <h2 className="mt-4 text-3xl font-semibold tracking-tight text-white sm:text-4xl">
              Safety taken seriously.
            </h2>
            <p className="mt-6 max-w-xl text-[15px] leading-relaxed text-white/60">
              Every chef is checked before they are ever offered an event: identity,
              right-to-work and references, with no exceptions made for a busy weekend.
              Each holds a current Food Hygiene Certificate and allergen training, so
              dietary requirements are designed into the menu rather than worked around on
              the night. Where an event includes children or vulnerable guests, we place a
              chef who has passed an enhanced DBS check. You are letting someone into your
              home to cook for the people you care about — that is the standard the pool is
              held to.
            </p>
          </div>
          <div className="relative aspect-[4/3] overflow-hidden rounded-3xl border border-white/10">
            <Shot
              src="/images/chef/safety.webp"
              alt="A chef working in a clean, well-organised home kitchen"
              className="h-full w-full object-cover"
            />
          </div>
        </div>
      </Band>

      {/* 4 — Menus */}
      <Band tinted id="sample-menus" label="Sample menus">
        <Eyebrow>Menus we specialise in</Eyebrow>
        <h2 className="mt-4 text-3xl font-semibold tracking-tight text-white sm:text-4xl">
          Eight starting points
        </h2>
        <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-white/60">
          Illustrative sample menus — your exact menu and price are fixed personally on the
          free call.
        </p>
        <ul className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {MENUS.map((menu) => (
            <li key={menu.cuisine}>
              <Link
                href={`${BOOK_PATH}?cuisine=${encodeURIComponent(menu.cuisine)}`}
                className={`group flex h-full flex-col overflow-hidden rounded-3xl border border-white/10 bg-white/[0.04] backdrop-blur-xl transition hover:border-[#C9A227]/30 hover:bg-white/[0.06] ${focusRing}`}
              >
                <div className="relative aspect-[4/3] overflow-hidden">
                  <Shot
                    src={menu.image}
                    alt={`${menu.title} — example dishes`}
                    className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
                  />
                </div>
                <div className="flex flex-1 flex-col p-6">
                  <h3 className="text-base font-semibold tracking-tight text-white">{menu.title}</h3>
                  <p className="mt-2 flex-1 text-sm leading-relaxed text-white/55">{menu.dishes}</p>
                  <span className="mt-5 text-sm font-semibold text-[#C9A227] transition group-hover:brightness-110">
                    Request this menu style →
                  </span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </Band>

      {/* 5 — Chefs available now */}
      <Band label="Our chefs">
        <div className="grid items-center gap-12 lg:grid-cols-2 lg:gap-16">
          <div className="relative order-last aspect-[4/3] overflow-hidden rounded-3xl border border-white/10 lg:order-first">
            <Shot
              src="/images/chef/showcase.webp"
              alt="A chef preparing service at a private event"
              className="h-full w-full object-cover"
            />
          </div>
          <div>
            <Eyebrow>Chefs available now</Eyebrow>
            <h2 className="mt-4 text-3xl font-semibold tracking-tight text-white sm:text-4xl">
              Some of our chefs
            </h2>
            <p className="mt-6 max-w-lg text-[15px] leading-relaxed text-white/60">
              We keep a curated pool rather than an open marketplace, so the chef who
              arrives has been cooked with before. Tell us your date and we will match you
              with the chefs free that evening whose cooking fits the menu you want — and
              you can speak to them before the event.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <CtaLink href={`${BOOK_PATH}?chef=requested`} icon={false}>
                Request a chef
              </CtaLink>
              <Link
                href="/browse"
                className={`inline-flex items-center justify-center rounded-full border border-white/20 px-6 py-3 text-sm font-semibold text-white transition hover:border-white/40 hover:bg-white/5 ${focusRing}`}
              >
                Browse all services
              </Link>
            </div>
          </div>
        </div>
      </Band>

      {/* 6 — How it works */}
      <Band tinted label="How it works">
        <Eyebrow>How it works</Eyebrow>
        <h2 className="mt-4 text-3xl font-semibold tracking-tight text-white sm:text-4xl">
          Three steps, one call
        </h2>
        <ol className="mt-12 grid gap-8 sm:grid-cols-3">
          {STEPS.map((step, i) => (
            <li key={step.title}>
              <span
                className="font-mono-utility text-3xl font-semibold tabular-nums text-[#C9A227]"
                aria-hidden="true"
              >
                {String(i + 1).padStart(2, '0')}
              </span>
              <h3 className="mt-4 text-lg font-semibold tracking-tight text-white">{step.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-white/60">{step.body}</p>
            </li>
          ))}
        </ol>

        <h3 className="mt-16 text-xs font-semibold uppercase tracking-[0.28em] text-white/40">
          What&apos;s included
        </h3>
        <ul className="mt-5 flex flex-wrap gap-2.5">
          {INCLUDED.map((item) => (
            <li
              key={item}
              className="rounded-full border border-white/10 bg-white/[0.04] px-4 py-2 text-sm text-white/70"
            >
              {item}
            </li>
          ))}
        </ul>

        {/* Honest-V1: no fabricated ratings carousel. This stays an empty state
            until real events complete and real reviews exist to show. */}
        <p className="mt-10 rounded-2xl border border-dashed border-white/15 px-5 py-4 text-sm text-white/45">
          Reviews from chef events will appear here after the first events complete.
        </p>
      </Band>

      {/* 7 — FAQ */}
      <Band label="Good to know">
        <Eyebrow>Good to know</Eyebrow>
        <h2 className="mt-4 text-3xl font-semibold tracking-tight text-white sm:text-4xl">
          Questions people ask before booking
        </h2>
        <ul className="mt-12 border-t border-white/10">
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
      </Band>

      {/* 8 — Register your event */}
      <Band tinted label="Register your event">
        {/* No eyebrow here: it read "REGISTER YOUR EVENT" directly above a
            heading saying the same words. The heading carries it alone. */}
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-3xl font-semibold tracking-tight text-white sm:text-4xl">
            Register your event
          </h2>
          <p className="mt-5 text-[15px] leading-relaxed text-white/60">
            We&apos;re here when you need us, seven days a week.
            <br />
            We&apos;ll ensure that you get the very best.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="mx-auto mt-12 max-w-3xl rounded-3xl border border-white/10 bg-white/[0.04] p-7 backdrop-blur-xl sm:p-10"
        >
          <div className="grid gap-5 sm:grid-cols-2">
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
            <div>
              <label htmlFor="cf-guests" className={labelCls}>Guests</label>
              <input id="cf-guests" name="guests" type="number" min={1} max={200} inputMode="numeric" className={field} placeholder="12" />
            </div>
          </div>

          <div className="mt-5">
            <label htmlFor="cf-message" className={labelCls}>Message</label>
            <textarea id="cf-message" name="message" rows={4} className={field} placeholder="Anything we should know — dietary needs, the occasion, your kitchen." />
          </div>

          <button
            type="submit"
            disabled={submitting}
            style={{ backgroundImage: CTA_FILL }}
            className={`mt-7 inline-flex w-full items-center justify-center gap-2 rounded-full px-6 py-3.5 text-sm font-semibold text-black transition hover:brightness-110 active:scale-[0.99] disabled:opacity-70 ${focusRing}`}
          >
            <PhoneCall className="h-4 w-4" aria-hidden="true" />
            {submitting ? 'Taking you to the details…' : 'Request a free callback'}
          </button>
          <p className="mt-4 flex items-center justify-center gap-2 text-sm text-white/40">
            <Clock className="h-4 w-4" aria-hidden="true" />
            No advance needed · Final price fixed on call
          </p>
        </form>
      </Band>
    </div>
  );
}
