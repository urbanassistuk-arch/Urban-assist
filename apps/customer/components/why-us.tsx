import { GradientCard } from '@/components/ui/gradient-card';
import { Reveal } from '@urban-assist/ui';

/* Four promises, four palette-v2 washes. Deliberately no per-card link: these
   are guarantees, not destinations, and four "#" hrefs on the trust section
   would be four dead ends. Badges name the promise; they do not claim a
   metric no record backs. */
const reasons = [
  {
    badgeText: 'ID checked',
    title: 'Background Verified Pros',
    description: 'Every professional is ID-verified and background-checked before they take a job.',
    icon: 'shield-check',
    tone: 'marine' as const,
    span: 'md:col-span-3',
  },
  {
    badgeText: 'Price upfront',
    title: 'Transparent Pricing',
    description: 'See the full price before you book. No hidden callout charges, no surprise fees.',
    icon: 'banknote',
    tone: 'ember' as const,
    span: 'md:col-span-2',
  },
  {
    badgeText: 'Covered',
    title: 'Insurance Coverage',
    description: 'All services are covered by public liability insurance.',
    icon: 'shield',
    tone: 'ink' as const,
    span: 'md:col-span-2',
  },
  {
    badgeText: 'No fees',
    title: 'Flexible Rescheduling',
    description: 'Plans change. Move or cancel your booking any time, with zero cancellation fees.',
    icon: 'calendar',
    tone: 'sage' as const,
    span: 'md:col-span-3',
  },
];

export function WhyUs() {
  return (
    <section className="border-t border-hairline bg-bg py-16 lg:py-24">
      <div className="mx-auto max-w-page px-6">
        <div className="max-w-2xl">
          <p className="font-mono-utility text-[11px] font-semibold uppercase tracking-[0.14em] text-accent-deep">
            Why Urban Assist
          </p>
          <h2 className="mt-3 text-[30px] font-extrabold leading-tight tracking-tight text-ink text-balance lg:text-[36px]">
            The boring stuff, guaranteed
          </h2>
          <p className="mt-3 text-[15px] leading-relaxed text-muted">
            High quality services delivered by trusted professionals with full accountability and
            peace of mind.
          </p>
        </div>

        {/* 3+2 / 2+3 rhythm rather than four equal tiles — the same card
            anatomy repeated in a perfect square is what reads as filler. */}
        <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-5 lg:gap-8">
          {reasons.map((r, i) => (
            <Reveal key={r.title} index={i} className={`h-full ${r.span}`}>
              <GradientCard
                badgeText={r.badgeText}
                title={r.title}
                description={r.description}
                icon={r.icon}
                tone={r.tone}
              />
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
