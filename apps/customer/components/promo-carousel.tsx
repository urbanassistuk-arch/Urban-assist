'use client';

import * as React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn, ServiceImage } from '@urban-assist/ui';

// Real carousel, zero deps: CSS scroll-snap + JS that only observes
// (chevrons/dots). Scroll listeners attach after the section is visible.
//
// The discount slide was removed in the P1 honesty pass: the hero chip
// already surfaces the promo code, so a second "Limited offer" slide here
// repeated the offer on the same viewport. These value-prop slides carry
// the band instead.
const TINTS = ['#FFE3D9', '#D6E7F0', '#F1F4F5'];

const SLIDES = [
  {
    badge: 'Handpicked pros',
    headline: 'Vetted, rated, reviewed',
    body: 'Every professional completes identity checks and is rated by real customers after each job.',
    cta: { label: 'Find a pro', href: '/browse' },
    artSlug: 'handyman',
  },
  {
    badge: 'Refer a friend',
    headline: 'Both of you get rewarded',
    body: 'Share Urban Assist with a neighbour and earn credit towards your next booking.',
    cta: { label: 'Refer now', href: '/referrals' },
    artSlug: 'gardening',
  },
];

export function PromoCarousel() {

  const trackRef = React.useRef<HTMLDivElement>(null);
  const [active, setActive] = React.useState(0);
  const [visible, setVisible] = React.useState(false);

  React.useEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          io.disconnect();
        }
      },
      { rootMargin: '200px' }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  React.useEffect(() => {
    const el = trackRef.current;
    if (!el || !visible) return;
    const onScroll = () => {
      const i = Math.round(el.scrollLeft / el.clientWidth);
      setActive((prev) => (prev === i ? prev : i));
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, [visible]);

  const goTo = (i: number) => {
    const el = trackRef.current;
    if (!el) return;
    const clamped = Math.max(0, Math.min(i, SLIDES.length - 1));
    el.scrollTo({ left: clamped * el.clientWidth, behavior: 'smooth' });
    setActive(clamped);
  };

  return (
    <section className="bg-white py-12 lg:py-16">
      <div className="mx-auto max-w-page px-6">
        <div
          ref={trackRef}
          role="region"
          aria-roledescription="carousel"
          aria-label="Offers"
          className="relative flex snap-x snap-mandatory overflow-x-auto rounded-2xl scrollbar-none"
        >
          {SLIDES.map((slide, i) => (
            <article
              key={slide.headline}
              aria-roledescription="slide"
              aria-label={`${i + 1} of ${SLIDES.length}`}
              className="flex w-full shrink-0 snap-start items-center justify-between px-14 py-8"
              style={{ background: TINTS[i % TINTS.length] }}
            >
              <div className="max-w-md">
                <span className="inline-block rounded-full bg-white/30 px-3 py-1 text-[11px] font-extrabold uppercase tracking-[0.04em] text-ink">
                  {slide.badge}
                </span>
                <h3 className="mt-3 text-[22px] font-extrabold text-ink">{slide.headline}</h3>
                <p className="mt-2 text-[13px] text-muted">{slide.body}</p>
                <a
                  href={slide.cta.href}
                  className="mt-4 inline-block rounded-lg bg-accent px-5 py-2.5 text-[14px] font-bold text-on-accent transition-all duration-base ease-out-soft hover:bg-accent-hover active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
                >
                  {slide.cta.label}
                </a>
              </div>
              {/* Right art slot — the band was a text island in a ⅔-empty slab
                  at 1440 (critique P2); scene art balances the composition. */}
              <div className="relative hidden aspect-[16/10] w-[320px] shrink-0 overflow-hidden rounded-xl lg:block xl:w-[380px]">
                <ServiceImage slug={slide.artSlug} caption="" variant="card" />
              </div>
            </article>
          ))}

          <button
            onClick={() => goTo(active - 1)}
            className="absolute left-3 top-1/2 flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full border border-hairline bg-white/90 text-ink shadow-card backdrop-blur transition hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
            aria-label="Previous offer"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            onClick={() => goTo(active + 1)}
            className="absolute right-3 top-1/2 flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full border border-hairline bg-white/90 text-ink shadow-card backdrop-blur transition hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
            aria-label="Next offer"
          >
            <ChevronRight className="h-5 w-5" />
          </button>

          <div className="absolute bottom-4 left-1/2 flex -translate-x-1/2 gap-2">
            {SLIDES.map((slide, i) => (
              <button
                key={slide.headline}
                onClick={() => goTo(i)}
                aria-label={`Go to offer ${i + 1}`}
                className="grid h-12 w-12 place-items-center rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
              >
                <span className={cn('h-2 rounded-full transition', i === active ? 'w-5 bg-accent' : 'w-2 bg-ink/20')} />
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
