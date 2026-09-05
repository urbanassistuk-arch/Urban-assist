// Chef on Demand landing (wireframe S2): trust-first — no price anywhere on
// this page, credibility sells instead (annotation 3). Step 2 of how-it-works
// makes the phone call explicit so the no-price model feels deliberate.
import type { Metadata } from 'next';
import Link from 'next/link';
import { PhoneCall, Star } from 'lucide-react';
import { ArcticonIcon, Reveal, ServiceImage } from '@urban-assist/ui';
import { ChefFaq, FAQS as CHEF_FAQS } from '@/components/chef-faq';
import { ChefSocialProofBar } from '@/components/chef-social-proof-bar';
import { getChefSocialProof } from '@/lib/chef-social-proof';
import { ChefProfileCards, ChefReviewCarousel } from '@/components/chef-trust';
import { ChefOccasionGrid, ChefSampleMenus } from '@/components/chef-showcase';
import { BOOKING_MANAGER_PHONE, HAS_BOOKING_MANAGER_PHONE } from '@/lib/chef';

export const metadata: Metadata = {
  // The root layout template already appends ' — Urban Assist'; the old title
  // carried its own copy and ran 79 chars, so the SERP truncated it mid-phrase.
  title: 'Private Chef Hire for Parties & Events',
  description:
    'Book a professional chef for parties, birthdays and dinners. Verified chefs cook and serve in your kitchen — menu and price fixed personally on a free callback.',
  alternates: { canonical: '/services/chef-on-demand' },
  openGraph: {
    title: 'Private Chef Hire for Parties & Events — Urban Assist',
    description:
      'Pro chefs cook & serve at your home — parties, birthdays, dinners. Menu and price fixed on a free call, London & the South East.',
    url: '/services/chef-on-demand',
  },
};

const STEPS = [
  { title: 'Tell us your event', body: 'Date, guests, cuisine and venue — two minutes, no payment.' },
  { title: 'We call & fix menu + price', body: 'Our team calls you, agrees the menu and fixes the exact price.' },
  { title: 'Chef cooks, serves, cleans up', body: 'Your chef arrives, cooks in your kitchen and leaves it spotless.' },
];

// Guarantees we actually honour today (spec §1D, honest variant): callback is
// free, no payment before a fixed quote, cancellation free until confirmed.
// Insurance / refund-guarantee badges stay OUT until those policies exist.
// Icons are Arcticon domain line art (tier 2 of the icon system).
const GUARANTEES = [
  { icon: 'shield-check', title: 'Verified chefs', body: 'Every chef vetted by our team before an event' },
  { icon: 'banknote', title: 'No advance payment', body: 'Requesting a callback is completely free' },
  { icon: 'receipt', title: 'Price fixed before you confirm', body: 'Agreed on the call — no surprises on the day' },
  { icon: 'calendar', title: 'Cancel free until you confirm', body: 'Change of plans? No charge before confirmation' },
];

const INCLUDED = [
  { icon: 'package', label: 'Ingredients guidance' },
  { icon: 'palette', label: 'Multi-cuisine menus' },
  { icon: 'account', label: 'Helper / waiter on request' },
  { icon: 'cleaner', label: 'Kitchen cleanup' },
];

export default async function ChefOnDemandPage() {
  // Real request volume only (spec §3B, honest variant): shown once there are
  // enough this-week requests to be worth saying; never a made-up stat.
  const { weekCount } = await getChefSocialProof();
  const base = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';
  const breadcrumbs = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: `${base}/` },
      { '@type': 'ListItem', position: 2, name: 'Services', item: `${base}/services` },
      { '@type': 'ListItem', position: 3, name: 'Chef on Demand', item: `${base}/services/chef-on-demand` },
    ],
  };
  const serviceJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Service',
    name: 'Chef on Demand',
    description:
      'Private chef hire for parties, birthdays and dinners — verified chefs cook and serve in your kitchen across London and the South East. Menu and price fixed on a free callback.',
    provider: { '@type': 'Organization', name: 'Urban Assist' },
    areaServed: [
      { '@type': 'City', name: 'London' },
      { '@type': 'AdministrativeArea', name: 'South East England' },
    ],
    url: `${base}/services/chef-on-demand`,
  };
  // Derived from the array <ChefFaq> renders, never retyped — see the note on
  // FAQS in components/chef-faq.tsx.
  const faqJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: CHEF_FAQS.map((f) => ({
      '@type': 'Question',
      name: f.q,
      acceptedAnswer: { '@type': 'Answer', text: f.a },
    })),
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbs) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(serviceJsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }} />
      {/* pb-40 reserves room for the fixed CTA bar AND the mobile tab bar it
          now sits above, so the last FAQ / conversion block stays reachable. */}
      <div className="bg-bg pb-40">
      {/* Hero — image-led on every breakpoint. Trust chips carry only true
          claims (Honest-V1: the old fabricated "4.8 Rated" chip is gone until
          real ratings exist). */}
      <section className="relative overflow-hidden bg-ink">
        {/* Mobile: the 4:3 card photo goes full-bleed behind the text — the
            photo IS the hero, not an afterthought below a text wall. It is
            the LCP, so it stays priority. */}
        <div aria-hidden="true" className="absolute inset-0 lg:hidden">
          <ServiceImage slug="chef-on-demand" caption="" stripeType="B" variant="card" priority />
          <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/60 to-ink/10" />
        </div>
        {/* Desktop: the 21:9 banner (quiet left third by design) is the
            background; an ink gradient keeps the left text column AA.
            display:none below lg, so lazy-loading skips it on mobile. */}
        <div aria-hidden="true" className="absolute inset-0 hidden lg:block">
          <ServiceImage slug="chef-on-demand" caption="" stripeType="B" variant="banner" />
          <div className="absolute inset-0 bg-gradient-to-r from-ink via-ink/85 to-ink/25" />
        </div>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-32 -left-24 hidden h-80 w-[36rem] rounded-full bg-[radial-gradient(circle,rgb(var(--accent)/0.16)_0%,transparent_70%)] lg:block"
        />
        {/* Mobile: min-height + justify-end sinks the text onto the gradient
            foot of the photo; desktop keeps the flowing left column. */}
        <div className="relative mx-auto flex min-h-[480px] max-w-page flex-col justify-end px-6 pb-8 pt-24 lg:block lg:min-h-0 lg:py-16">
          <Reveal>
            <div>
              <div className="max-w-xl">
                <span className="inline-flex items-center gap-1.5 rounded bg-accent px-2 py-0.5 text-[11px] font-extrabold uppercase tracking-[0.04em] text-on-accent">
                  <Star className="h-3 w-3 fill-current" aria-hidden="true" /> Premium service
                </span>
                <h1 className="mt-3 text-[36px] font-extrabold leading-[1.05] tracking-tight text-white lg:text-[44px]">
                  Chef on Demand
                </h1>
                <p className="mt-3 max-w-lg text-[15px] leading-relaxed text-white/85">
                  Pro chefs cook &amp; serve at your home — parties, birthdays, family
                  dinners. Every event is priced personally on a free call, because no
                  two menus are the same.
                </p>
                <ul className="mt-5 flex flex-wrap gap-2" aria-label="Why trust us">
                  {(
                    [
                      ['Verified chefs', 'shield-check'],
                      ['Cooks in your kitchen', 'home'],
                    ] as const
                  ).map(([label, icon]) => (
                    <li
                      key={label}
                      className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-ink/45 px-3.5 py-1.5 text-[12px] font-bold text-white backdrop-blur-sm"
                    >
                      <ArcticonIcon name={icon} className="h-3.5 w-3.5 text-accent" strokeWidth={3.5} />
                      {label}
                    </li>
                  ))}
                </ul>
                <div className="mt-6 flex flex-wrap items-center gap-3">
                  {/* Mobile already has the sticky ember CTA in-viewport — a
                      second identical button would just stack the same intent. */}
                  <Link
                    href="/services/chef-on-demand/book"
                    className="tap hidden items-center justify-center gap-2 rounded-xl bg-accent px-5 py-2.5 text-[14px] font-extrabold text-on-accent transition active:scale-[0.99] sm:inline-flex"
                  >
                    <PhoneCall className="h-4 w-4" aria-hidden="true" />
                    Request a free callback
                  </Link>
                  <a
                    href="#sample-menus"
                    className="tap inline-flex items-center justify-center rounded-xl border border-white/25 px-5 py-2.5 text-[14px] font-bold text-white transition hover:bg-white/10 active:scale-[0.99]"
                  >
                    View sample menus
                  </a>
                </div>
                <p className="mt-3 text-[12px] font-medium text-white/70">
                  Ideal for 2–20+ guests · Restaurant-style dining at home
                </p>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* Live social proof (spec §1A) — anonymized real bookings, auto-hidden
          until enough confirmed events exist for it to be honest. */}
      <ChefSocialProofBar />

      {/* Trust content (spec §1B/§1C) — renders only once real founder-supplied
          chefs/reviews land in lib/chef-content.ts (Honest-V1). */}
      <div className="mx-auto max-w-page space-y-10 px-6 [&>*:first-child]:pt-10">
        <ChefProfileCards />
        <ChefReviewCarousel />
      </div>

      {/* Guarantees row (spec §1D) — true claims only. */}
      <section aria-label="Our guarantees" className="mx-auto max-w-page px-6 pt-10">
        <Reveal>
          <ul className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-4">
            {GUARANTEES.map(({ icon, title, body }) => (
              <li key={title} className="flex items-start gap-3">
                <span
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-full border-2 border-hairline bg-bg text-accent-deep"
                  aria-hidden="true"
                >
                  <ArcticonIcon name={icon} className="h-4.5 w-4.5" strokeWidth={3} />
                </span>
                <div>
                  <p className="text-[13px] font-bold text-ink">{title}</p>
                  <p className="mt-0.5 text-[12px] leading-relaxed text-muted">{body}</p>
                </div>
              </li>
            ))}
          </ul>
        </Reveal>
      </section>

      {/* Occasions + obsidian sample-menu showcase (luxury plan, honest variant) */}
      <ChefOccasionGrid />
      <ChefSampleMenus />

      <section className="mx-auto max-w-page px-6 py-10 lg:py-14">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-2 lg:gap-14">
          <Reveal>
            <h2 className="text-[24px] font-extrabold leading-tight tracking-tight text-ink">How it works</h2>
            <ol className="mt-5 space-y-5">
              {STEPS.map((step, i) => (
                <li key={step.title} className="flex items-start gap-4">
                  {/* Illustrated step tile — the ember number chip keeps the
                      sequence explicit (the order IS the information). */}
                  <span className="relative grid h-16 w-16 shrink-0 place-items-center rounded-2xl border border-hairline bg-white p-1.5 shadow-card">
                    <img
                      src={`/images/steps/chef-step-${i + 1}.webp`}
                      alt=""
                      loading="lazy"
                      className="h-full w-full object-contain"
                    />
                    <span
                      className="absolute -left-1.5 -top-1.5 grid h-5 w-5 place-items-center rounded-full bg-accent text-[11px] font-extrabold text-on-accent"
                      aria-hidden="true"
                    >
                      {i + 1}
                    </span>
                  </span>
                  <div>
                    <h3 className="text-[15px] font-bold text-ink">{step.title}</h3>
                    <p className="mt-0.5 text-[13px] leading-relaxed text-muted">{step.body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </Reveal>

          <Reveal>
            <h2 className="text-[24px] font-extrabold leading-tight tracking-tight text-ink">What&apos;s included</h2>
            <ul className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {INCLUDED.map(({ icon, label }) => (
                <li
                  key={label}
                  className="flex items-center gap-2.5 rounded-xl border border-hairline bg-white px-4 py-3 text-[13px] font-semibold text-ink shadow-card"
                >
                  <ArcticonIcon name={icon} className="h-4.5 w-4.5 shrink-0 text-accent-deep" strokeWidth={3} />
                  {label}
                </li>
              ))}
            </ul>
            {/* Reviews placeholder — real chef reviews once the first events complete.
                Honest-V1: no fabricated ratings carousel. */}
            <p className="mt-5 rounded-xl border border-dashed border-hairline bg-white px-4 py-3 text-[12px] text-muted">
              Reviews from chef events will appear here after the first events complete.
            </p>
          </Reveal>
        </div>
      </section>

      <ChefFaq />

      {/* Final conversion block — ink echo of the hero closing the page's
          story before the sticky bar takes over. */}
      <section aria-label="Plan your event" className="mx-auto max-w-page px-6 pt-10">
        <Reveal>
          <div className="relative overflow-hidden rounded-2xl bg-ink px-6 py-10 text-center lg:py-12">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-24 left-1/2 h-72 w-[36rem] -translate-x-1/2 rounded-full bg-[radial-gradient(circle,rgb(var(--accent)/0.18)_0%,transparent_70%)]"
            />
            <h2 className="relative text-[24px] font-extrabold leading-tight tracking-tight text-white">
              Plan your private chef experience
            </h2>
            <p className="relative mx-auto mt-2 max-w-md text-[13px] leading-relaxed text-white/70">
              Tell us your date, guests and cuisine — we call you back, build the
              menu together and fix the exact price. Free, no advance.
            </p>
            <Link
              href="/services/chef-on-demand/book"
              className="tap relative mt-5 inline-flex items-center justify-center gap-2 rounded-xl bg-accent px-6 py-3 text-[14px] font-extrabold text-on-accent transition active:scale-[0.99]"
            >
              <PhoneCall className="h-4 w-4" aria-hidden="true" />
              Request a free callback
            </Link>
          </div>
        </Reveal>
      </section>

      {/* Sticky CTA (annotation 5): free to request, price fixed on call.
          above-tabbar clears the mobile tab bar (it used to paint over it:
          bottom-0 sat one layer above the tab bar); lg has no tab bar, so the
          bar drops back to the viewport edge there. cta-pulse is a pure CSS
          animation, so the global reduced-motion clamp collapses it. */}
      <div className="z-sticky fixed inset-x-0 above-tabbar border-t border-hairline bg-white/95 px-4 py-3 backdrop-blur lg:bottom-0">
        <div className="mx-auto max-w-page">
          <Link
            href="/services/chef-on-demand/book"
            className="tap cta-pulse flex w-full items-center justify-center gap-2 rounded-xl bg-accent px-6 py-3 text-[14px] font-extrabold text-on-accent transition active:scale-[0.99] sm:mx-auto sm:max-w-md"
          >
            <PhoneCall className="h-4 w-4" aria-hidden="true" />
            Request a free callback
          </Link>
          <p className="mt-1.5 text-center text-[11px] font-medium text-muted">
            No advance needed · Final price fixed on call
            {weekCount >= 3 && ` · ${weekCount} bookings requested this week`}
            {/* Phone-first escape hatch (agency pattern) — hidden until a real
                ops number exists, so the placeholder is never dialled. */}
            {HAS_BOOKING_MANAGER_PHONE && (
              <>
                {' · '}
                <a href={`tel:${BOOKING_MANAGER_PHONE}`} className="font-bold text-ink underline">
                  Prefer to talk? Call us
                </a>
              </>
            )}
          </p>
        </div>
      </div>
      </div>
    </>
  );
}
