// Chef on Demand flagship hero (wireframe S1, annotation 1): ink banner above
// the category grid — the only service with this treatment. Quote-based
// service, so the CTA sells a callback, never a price. Ember CTA uses
// text-on-accent per the house contrast rule (white on ember is banned).
import Link from 'next/link';
import { ArrowRight, PhoneCall, Star } from 'lucide-react';
import { Badge, Reveal, ServiceImage } from '@urban-assist/ui';

// Desktop rhythm matches every other section on the page (py-12 lg:py-16 —
// CategoryGrid, FeaturedServices, WhyUs, Testimonials). It sat on py-8, so the
// one dark block on a light page was ALSO the one block with tighter gutters
// than its neighbours, which is what makes an element read as inserted
// advertising rather than as part of the page (Floto usability audit
// 2026-09-21, #7). The ink + ember treatment itself is deliberate and stays —
// see the header comment. Mobile keeps its tight py-3: there the banner is a
// card in a scrolling feed, not a section.
export function ChefBanner() {
  return (
    <section
      className="bg-bg px-4 py-3 sm:bg-white sm:px-0 sm:py-12 lg:py-16"
      aria-label="Chef on Demand premium service"
    >
      {/* The gutter belongs INSIDE max-w-page, exactly like every other
          section (`mx-auto max-w-page px-6`). With `px-6` on the <section>
          instead, the 1440 cap applied to an already-inset box and the banner
          landed 24px left of the grid's first tile and of every heading on the
          page — a block that does not line up with the page grid is a block
          that reads as inserted advertising. */}
      <Reveal className="mx-auto max-w-page sm:px-6">
        <Link
          href="/services/chef-on-demand"
          className="group relative flex flex-col overflow-hidden rounded-2xl bg-ink shadow-card transition duration-base hover:-translate-y-0.5 hover:shadow-hero focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 sm:flex-row-reverse sm:items-stretch"
        >
          {/* banner art (2.33:1), not card art (4:3 with an 8% safe margin):
              both slots here are wide, so the card asset lost 40%+ of its
              frame and the chef's face with it. The 2/5 column width is load-
              bearing: the slot stretches to the text column's height, so a
              wider image column means a WIDER slot ratio and a worse crop. */}
          <div className="relative h-36 shrink-0 overflow-hidden border-b border-white/10 sm:h-auto sm:w-2/5 sm:border-b-0 sm:border-l">
            <ServiceImage slug="chef-on-demand" caption="Chef cooking at a home party" stripeType="B" variant="banner" />
          </div>
          <div className="relative flex-1 p-5 sm:p-7">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-16 -left-10 h-48 w-72 rounded-full bg-[radial-gradient(circle,rgb(var(--accent)/0.14)_0%,transparent_70%)]"
            />
            <Badge
              tone="accent-solid"
              className="relative rounded px-2 py-0.5 font-extrabold uppercase tracking-[0.04em]"
            >
              <Star className="h-3 w-3 fill-current" aria-hidden="true" /> Premium
            </Badge>
            <h2 className="relative mt-2.5 text-title-sm font-extrabold leading-tight tracking-tight text-white sm:text-display-sm">
              Book a Chef for Your Party
            </h2>
            <p className="relative mt-2 max-w-lg text-body-sm leading-relaxed text-white/75 sm:text-body">
              Pro chefs cook &amp; serve at your home. Menu &amp; price fixed personally on call.
            </p>
            <div className="relative mt-4 flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-2 rounded-full bg-accent px-4 py-2 text-body-sm font-bold text-on-accent transition-transform duration-base ease-out-soft group-hover:translate-x-0.5">
                Request a free callback
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="inline-flex items-center gap-1.5 text-meta font-medium text-white/75">
                <PhoneCall className="h-3.5 w-3.5" aria-hidden="true" />
                No advance needed
              </span>
            </div>
          </div>
        </Link>
      </Reveal>
    </section>
  );
}
