import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { Reveal } from '@urban-assist/ui';
import { StepArt } from './step-art';

export const STEPS = [
  { title: 'Choose a service', detail: 'See the price before booking.' },
  { title: 'Pick a time', detail: 'Choose a visit window that suits you.' },
  { title: 'We match your pro', detail: 'A vetted professional is assigned.' },
];

// Shared desktop band — used by the home page and service detail.
export function HowItWorks() {
  return (
    <section className="bg-bg py-16 lg:py-24">
      <div className="mx-auto max-w-page px-6">
        <div className="grid gap-12 lg:grid-cols-[2fr_3fr]">
          <div className="lg:sticky lg:top-24 lg:self-start">
          <h2 className="text-display-sm font-extrabold leading-tight tracking-tight text-ink">
              Book without the phone-tag
            </h2>
            <p className="mt-2 max-w-[36ch] text-sm leading-relaxed text-muted">
              Three steps between you and a sorted home. No calls, no chasing, no waiting around.
            </p>
            <Link
              href="/services"
              className="group mt-7 inline-flex min-h-12 items-center gap-3 rounded-full bg-accent py-2 pl-6 pr-2 text-sm font-bold text-on-accent transition-all duration-base ease-out-soft hover:bg-accent-hover active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
            >
              Browse services
              <span className="grid h-8 w-8 place-items-center rounded-full bg-on-accent/10 text-on-accent transition-transform duration-base ease-out-soft group-hover:translate-x-0.5">
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </span>
            </Link>
          </div>

          <ol className="divide-y divide-hairline">
            {/* Reveal IS the <li>. Wrapping one in a div put a non-li between
                the <ol> and its items, which drops list semantics. */}
            {STEPS.map((step, i) => (
              <Reveal
                key={step.title}
                index={i}
                as="li"
                className="group flex items-center gap-6 py-6 first:pt-0"
              >
                  {/* ink/[0.08] measured 1.15:1 — the numeral carries the step
                      order, so it is not "pure decoration" and needs contrast.
                      Measured against --ink over --bg, /60 is the first step that
                      clears the 3:1 large-text floor (3.46:1). */}
                  <span className="w-16 shrink-0 select-none text-[64px] font-extrabold leading-none text-ink/60 transition-colors duration-base group-hover:text-accent-deep">
                    0{i + 1}
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-base font-bold text-ink">{step.title}</h3>
                    <p className="mt-1 text-body-sm leading-relaxed text-muted">{step.detail}</p>
                  </div>
                  <span className="ml-auto hidden h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-bg sm:block">
                    <StepArt
                      index={i + 1}
                      className="h-full w-full object-cover transition-transform duration-base ease-out-soft group-hover:scale-105"
                    />
                  </span>
              </Reveal>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
