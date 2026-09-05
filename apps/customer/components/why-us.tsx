import { GradientCard } from '@/components/ui/gradient-card';
import { WHY_US_REASONS } from '@/components/why-us-reasons';
import { STEPS } from '@/components/how-it-works';
import { StepArt } from '@/components/step-art';
import { Reveal } from '@urban-assist/ui';

export function WhyUs() {
  return (
    <section className="bg-bg py-12 lg:py-16 border-t border-hairline">
      <div className="mx-auto max-w-page px-6">
        <div className="max-w-2xl">
          <h2 className="text-display-sm font-extrabold leading-tight tracking-tight text-ink lg:text-display">
            The details that build trust
          </h2>
          <p className="mt-3 text-body text-muted leading-relaxed">
            High quality services delivered by trusted professionals with full accountability and
            peace of mind.
          </p>
        </div>

        {/* How it works, folded in (B1): the 3-step strip replaces the standalone
            band above — same STEPS source, sequence carried by order, not numerals. */}
        <ol aria-label="How it works" className="mb-10 mt-10 grid gap-4 sm:grid-cols-3">
          {STEPS.map((s, i) => (
            <li
              key={s.title}
              className="flex items-center gap-4 rounded-2xl border border-hairline bg-white p-4 shadow-card"
            >
              <StepArt index={i + 1} className="h-16 w-16 shrink-0 rounded-xl object-cover" />
              <div className="min-w-0">
                <p className="text-body-sm font-bold text-ink">{s.title}</p>
                <p className="mt-0.5 text-meta leading-snug text-muted">{s.detail}</p>
              </div>
            </li>
          ))}
        </ol>

        {/* One row of four. At 1024px that is ~220px per card, so the cards run
            the compact variant and the copy is cut to match; the old gap-8
            spent 96px of a 976px row on air. */}
        <div className="mt-12 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4 lg:gap-6">
          {WHY_US_REASONS.map((r, i) => (
            <Reveal key={r.title} index={i} className="h-full">
              <GradientCard
                size="compact"
                badgeText={r.badgeText}
                badgeTone={r.badgeTone}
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
