'use client';

import * as React from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { ArrowRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { providerAppUrl } from '@urban-assist/utils';

const DEFAULT_PROVIDER_URL = providerAppUrl();

export interface GlobeFeatureSectionProps {
  providerUrl?: string;
  className?: string;
  title?: string;
  subtitle?: string;
  ctaText?: string;
}

const LazyGlobe = dynamic(() => import('./provider-globe').then((m) => m.ProviderGlobe), {
  ssr: false,
  loading: () => <div aria-hidden="true" className="aspect-square h-full" />,
});

/**
 * Renders the globe only once the section is near the viewport.
 *
 * The observed element must have a box. The first version wrapped the globe
 * in `display: contents`, which generates no box: its rect is 0×0 and
 * IntersectionObserver reports it as never intersecting, so the globe never
 * mounted on any viewport (measured on main: no canvas, cobe chunk never
 * requested). The sentinel below is a real positioned box that fills the
 * column, and it is REPLACED by the globe rather than wrapping it — so when
 * ProviderGlobe bails on a lost WebGL context and returns null, the column is
 * genuinely `:empty` again and its `empty:hidden` collapse still works.
 */
function ViewportGlobe({ className }: { className?: string }) {
  const ref = React.useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = React.useState(false);
  React.useEffect(() => {
    if (visible) return;
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          io.disconnect();
        }
      },
      { rootMargin: '200px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [visible]);
  if (visible) return <LazyGlobe className={className} />;
  return <span ref={ref} aria-hidden="true" className="absolute inset-0" />;
}

/** Recruitment band. Headline, CTA, globe. Nothing else: the paragraph, the
    eyebrow pill and the feature chips all competed with the CTA for the same
    glance, and the headline already says the thing. */
export function BecomeProviderSection({
  providerUrl = DEFAULT_PROVIDER_URL,
  className,
  title = 'Earn on your own schedule',
  subtitle = 'Join Urban Assist as a pro',
  ctaText = 'Join as a pro',
}: GlobeFeatureSectionProps) {
  return (
    <section className="bg-bg px-4 py-6 sm:px-6 sm:py-8 lg:px-8 lg:py-10">
      <div
        className={cn(
          'relative mx-auto w-full max-w-page overflow-hidden rounded-3xl border border-hairline bg-white px-6 py-6 shadow-card sm:px-10 sm:py-10 lg:px-12 lg:py-10',
          className,
        )}
      >
        {/* No glow blobs. They were carrying the dark panel; on white a 384px
            tinted blur covers half a phone-width card and reads as a render
            artifact with a visible edge, not as atmosphere. */}
        <div className="relative z-10 flex flex-col-reverse items-center justify-between gap-8 lg:flex-row lg:gap-10">
          {/* z-10 over the globe: the canvas is square and bleeds out of its
              column, so without this it can cover the end of the headline. */}
          <div className="relative z-10 w-full max-w-md text-left">
            <h2 className="text-balance text-title font-extrabold leading-[1.1] tracking-tight text-ink sm:text-display-sm">
              {title}
              {/* accent-deep, not accent: Ember on white measures 2.8:1 and is
                  banned as text. C84518 is the AA-safe step of the same hue. */}
              <span className="block text-accent-deep">{subtitle}</span>
            </h2>

            <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-3">
              <Link
                href={`${providerUrl}/register`}
                target="_blank"
                rel="noopener noreferrer"
                className="tap inline-flex items-center gap-2 rounded-full bg-accent px-6 py-3 text-body-sm font-bold text-on-accent shadow-card transition-all duration-base ease-out-soft hover:bg-accent-hover active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                <span>{ctaText}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>

              <Link
                href="/about"
                className="inline-flex min-h-11 items-center px-1 text-body-sm font-semibold text-muted underline-offset-4 transition-colors hover:text-ink hover:underline"
              >
                Partner standards
              </Link>
            </div>
          </div>

          {/* empty:hidden collapses the column when Globe bails on a lost
              WebGL context, instead of leaving a hole in the panel. */}
          {/* The canvas is a square sized off this column's HEIGHT, so the
              h-* steps below are what size the sphere; this column's max-w-*
              only caps how much room it reserves. Hidden below sm: on a
              phone the globe alone is ~230px of a 5,000px budget — the strip
              (headline + CTA) carries the recruitment without it. */}
          <div className="relative hidden h-[200px] w-full max-w-[240px] items-center justify-center empty:hidden sm:flex sm:h-[260px] sm:max-w-[320px] lg:h-[300px] lg:max-w-[380px]">
            {/* No scale-up: the canvas is now sized off this column's height,
                so a 5-10% bleed is exactly what the card's overflow-hidden
                would clip off the bottom of the sphere. */}
            <ViewportGlobe />
          </div>
        </div>
      </div>
    </section>
  );
}

export default BecomeProviderSection;
