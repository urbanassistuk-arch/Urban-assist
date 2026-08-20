import { GradientCard } from '@/components/ui/gradient-card';
import { WHY_US_REASONS } from '@/components/why-us-reasons';
import { Reveal } from '@urban-assist/ui';

export function WhyUs() {
  return (
    <section className="bg-bg py-16 lg:py-24 border-t border-hairline">
      <div className="mx-auto max-w-page px-6">
        <div className="max-w-2xl">
          <p className="font-mono-utility text-[11px] font-semibold uppercase tracking-[0.14em] text-accent-deep">
            Why Urban Assist
          </p>
          <h2 className="mt-3 text-[30px] font-extrabold leading-tight tracking-tight text-ink lg:text-[36px]">
            The boring stuff, guaranteed
          </h2>
          <p className="mt-3 text-[15px] text-muted leading-relaxed">
            High quality services delivered by trusted professionals with full accountability and
            peace of mind.
          </p>
        </div>

        {/* One row of four. At 1024px that is ~220px per card, so the cards run
            the compact variant and the copy is cut to match; the old gap-8
            spent 96px of a 976px row on air. */}
        <div className="mt-12 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4 lg:gap-6">
          {WHY_US_REASONS.map((r, i) => (
            <Reveal key={r.title} index={i} className="h-full">
              <GradientCard
                size="compact"
                badgeText={r.badgeText}
                badgeColor={r.badgeColor}
                title={r.title}
                description={r.description}
                ctaText={r.ctaText}
                ctaHref={r.ctaHref}
                imageUrl={r.imageUrl}
                gradient={r.gradient}
              />
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
