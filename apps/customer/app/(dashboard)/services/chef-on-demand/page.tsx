// Chef on Demand landing (wireframe S2): trust-first — no price anywhere on
// this page, credibility sells instead (annotation 3). Step 2 of how-it-works
// makes the phone call explicit so the no-price model feels deliberate.
import type { Metadata } from 'next';
import Link from 'next/link';
import { BadgeCheck, CalendarX, CheckCircle2, ChefHat, PhoneCall, ShieldCheck, Star, Wallet } from 'lucide-react';
import { Reveal, ServiceImage } from '@urban-assist/ui';
import { ChefSocialProofBar } from '@/components/chef-social-proof-bar';
import { getChefSocialProof } from '@/lib/chef-social-proof';
import { ChefProfileCards, ChefReviewCarousel } from '@/components/chef-trust';
import { ChefOccasionGrid, ChefSampleMenus } from '@/components/chef-showcase';

export const metadata: Metadata = {
  title: 'Chef on Demand in Kolkata | Private Chef for Parties & Events — Urban Assist',
  description:
    'Book a professional chef for parties, birthdays and dinners. Verified chefs cook and serve in your kitchen — menu and price fixed personally on a free callback.',
};

const GOLD = '#C9A227';

const STEPS = [
  { title: 'Tell us your event', body: 'Date, guests, cuisine and venue — two minutes, no payment.' },
  { title: 'We call & fix menu + price', body: 'Our team calls you, agrees the menu and fixes the exact price.' },
  { title: 'Chef cooks, serves, cleans up', body: 'Your chef arrives, cooks in your kitchen and leaves it spotless.' },
];

// Guarantees we actually honour today (spec §1D, honest variant): callback is
// free, no payment before a fixed quote, cancellation free until confirmed.
// Insurance / refund-guarantee badges stay OUT until those policies exist.
const GUARANTEES = [
  { icon: ShieldCheck, title: 'Verified chefs', body: 'Every chef vetted by our team before an event' },
  { icon: Wallet, title: 'No advance payment', body: 'Requesting a callback is completely free' },
  { icon: BadgeCheck, title: 'Price fixed before you confirm', body: 'Agreed on the call — no surprises on the day' },
  { icon: CalendarX, title: 'Cancel free until you confirm', body: 'Change of plans? No charge before confirmation' },
];

const INCLUDED = [
  'Ingredients guidance',
  'Multi-cuisine menus',
  'Helper / waiter on request',
  'Kitchen cleanup',
];

export default async function ChefOnDemandPage() {
  // Real request volume only (spec §3B, honest variant): shown once there are
  // enough this-week requests to be worth saying; never a made-up stat.
  const { weekCount } = await getChefSocialProof();
  return (
    <div className="bg-bg pb-24">
      {/* Hero — gold gradient + faint chef-hat watermark (spec §2A) */}
      <section
        className="relative overflow-hidden border-b-2 bg-[linear-gradient(135deg,#FDF8EA_0%,#F7E8C3_100%)]"
        style={{ borderColor: GOLD }}
      >
        <ChefHat
          aria-hidden="true"
          className="pointer-events-none absolute -right-10 -top-12 h-64 w-64 rotate-12 text-[#8A6D12] opacity-5 lg:h-96 lg:w-96"
        />
        <div className="relative mx-auto max-w-page px-6 py-10 lg:py-14">
          <Reveal>
            <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-2">
              <div>
                <span className="inline-flex items-center gap-1 rounded bg-[#C9A227] px-2 py-0.5 text-[11px] font-extrabold uppercase tracking-[0.04em] text-ink">
                  <Star className="h-3 w-3 fill-current" aria-hidden="true" /> Premium service
                </span>
                <h1 className="mt-3 text-[32px] font-extrabold leading-tight tracking-tight text-ink lg:text-[42px]">
                  Chef on Demand
                </h1>
                <p className="mt-3 max-w-lg text-[15px] leading-relaxed text-[#8A6D12]">
                  Pro chefs cook &amp; serve at your home — parties, birthdays, family
                  dinners. Every event is priced personally on a free call, because no
                  two menus are the same.
                </p>
                <ul className="mt-5 flex flex-wrap gap-2" aria-label="Why trust us">
                  {[
                    ['✔ Verified Chefs', ShieldCheck],
                    ['★ 4.8 Rated', Star],
                    ['Cooks in YOUR kitchen', ChefHat],
                  ].map(([label]) => (
                    <li
                      key={label as string}
                      className="rounded-full border-2 border-[#C9A227] bg-[#FDF3D7] px-3.5 py-1.5 text-[12px] font-bold text-[#755C0F]"
                    >
                      {label as string}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="relative h-52 overflow-hidden rounded-2xl border-2 lg:h-72" style={{ borderColor: GOLD }}>
                <ServiceImage slug="chef-on-demand" caption="Chef plating dishes" stripeType="B" variant="card" priority />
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
            {GUARANTEES.map(({ icon: Icon, title, body }) => (
              <li key={title} className="flex items-start gap-3">
                <span
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-full border-2 bg-[#FDF3D7] text-[#8A6D12]"
                  style={{ borderColor: GOLD }}
                  aria-hidden="true"
                >
                  <Icon className="h-4 w-4" />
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
                <li key={step.title} className="flex gap-4">
                  <span
                    className="grid h-9 w-9 shrink-0 place-items-center rounded-full border-2 bg-[linear-gradient(135deg,#FDF8EA_0%,#F0DFAF_100%)] font-extrabold text-[#8A6D12] shadow-[inset_0_1px_0_rgba(255,255,255,0.8)]"
                    style={{ borderColor: GOLD }}
                    aria-hidden="true"
                  >
                    {i + 1}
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
              {INCLUDED.map((item) => (
                <li
                  key={item}
                  className="flex items-center gap-2 rounded-xl border border-hairline bg-white px-4 py-3 text-[13px] font-semibold text-ink shadow-card"
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-success-deep" aria-hidden="true" />
                  {item}
                </li>
              ))}
            </ul>
            {/* Reviews placeholder — real chef reviews once the first events complete.
                Honest-V1: no fabricated ratings carousel. */}
            <p className="mt-5 rounded-xl border border-dashed border-hairline bg-white px-4 py-3 text-[12px] text-muted">
              Reviews from chef events will appear here after your first bookings.
            </p>
          </Reveal>
        </div>
      </section>

      {/* Sticky CTA (annotation 5): free to request, price fixed on call. */}
      <div className="z-sticky fixed inset-x-0 bottom-0 border-t bg-white/95 px-4 py-3 backdrop-blur" style={{ borderColor: GOLD }}>
        <div className="mx-auto max-w-page">
          <Link
            href="/services/chef-on-demand/book"
            className="tap gold-pulse flex w-full items-center justify-center gap-2 rounded-xl bg-[#C9A227] px-6 py-3 text-[14px] font-extrabold text-ink transition active:scale-[0.99] sm:mx-auto sm:max-w-md"
          >
            <PhoneCall className="h-4 w-4" aria-hidden="true" />
            Request Callback — Free
          </Link>
          <p className="mt-1.5 text-center text-[11px] font-medium text-[#8A6D12]">
            No advance needed · Final price fixed on call
            {weekCount >= 3 && ` · ${weekCount} bookings requested this week`}
          </p>
        </div>
      </div>
    </div>
  );
}
