// Private Chef flagship banner — the one quote-based concierge service gets a
// premium placement above the category grid on desktop and at the top of the
// mobile feed. Dark ink treatment on purpose: it must NOT read as another
// category tile. No photo asset yet, so the design is typographic; drop
// private-chef art into public/images/services/ later without touching this.
import Link from 'next/link';
import { ArrowRight, ChefHat, PhoneCall, Sparkles } from 'lucide-react';
import { Reveal } from '@urban-assist/ui';

export function PrivateChefBanner() {
  return (
    <section className="bg-bg px-4 py-3 sm:bg-white sm:px-6 sm:py-8" aria-label="Private chef service">
      <Reveal className="mx-auto max-w-page">
        <Link
          href="/private-chef"
          className="group relative flex flex-col overflow-hidden rounded-2xl bg-ink text-white shadow-hero transition duration-base hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 sm:flex-row sm:items-center"
        >
          {/* Warm glow so the ink card doesn't sit flat on the page */}
          <div
            aria-hidden
            className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-accent/20 blur-3xl"
          />
          <div className="relative flex-1 p-5 sm:p-8">
            <p className="flex items-center gap-1.5 font-mono-utility text-[11px] font-semibold uppercase tracking-[0.14em] text-amber">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              New — flagship service
            </p>
            <h2 className="mt-2 text-[24px] font-extrabold leading-tight tracking-tight sm:text-[32px]">
              Your private chef, at home
            </h2>
            <p className="mt-2 max-w-xl text-[13px] leading-relaxed text-white/75 sm:text-[14px]">
              Dinner parties, celebrations, corporate events and weekly meal prep —
              a bespoke menu cooked in your kitchen. Tell us about your event and
              we&apos;ll call you to build a personal quote.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-2 rounded-full bg-accent px-4 py-2 text-[13px] font-bold text-on-accent transition-transform duration-base ease-out-soft group-hover:translate-x-0.5">
                Enquire now
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-white/60">
                <PhoneCall className="h-3.5 w-3.5" aria-hidden="true" />
                We call you within 2 hours
              </span>
            </div>
          </div>
          <div className="relative hidden shrink-0 items-center justify-center pr-10 sm:flex" aria-hidden="true">
            <span className="grid h-28 w-28 place-items-center rounded-full border border-white/15 bg-white/5">
              <ChefHat className="h-14 w-14 text-amber" />
            </span>
          </div>
        </Link>
      </Reveal>
    </section>
  );
}
