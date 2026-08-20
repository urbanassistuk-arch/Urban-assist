import { GradientCard } from '@/components/ui/gradient-card';
import { Reveal } from '@urban-assist/ui';

/* Four guarantees as gradient cards. CTAs point at pages that exist — the
   card design wants a link, so each one goes somewhere real rather than "#". */
const reasons = [
  {
    badgeText: '100% Vetted',
    badgeColor: '#F59E0B', // Amber
    title: 'Background Verified Pros',
    description:
      'Every professional is ID-verified, background-checked, and rigorously vetted before joining.',
    ctaText: 'Meet our pros',
    ctaHref: '/browse',
    imageUrl:
      'https://www.thiings.co/_next/image?url=https%3A%2F%2Flftz25oez4aqbxpq.public.blob.vercel-storage.com%2Fimage-CVv0qK2DYZbOAQP2LboVFgQGt0UMfB.png&w=320&q=75',
    gradient: 'orange' as const,
  },
  {
    badgeText: 'Upfront Pricing',
    badgeColor: '#4B5563', // Slate
    title: 'Transparent Pricing',
    description:
      'See the full price upfront before you book. No hidden callout charges, no surprise fees.',
    ctaText: 'Browse services',
    ctaHref: '/services',
    imageUrl:
      'https://www.thiings.co/_next/image?url=https%3A%2F%2Flftz25oez4aqbxpq.public.blob.vercel-storage.com%2Fimage-5i9EDsbgEZk9k7NBeKt3ImNXkx0F66.png&w=320&q=75',
    gradient: 'gray' as const,
  },
  {
    badgeText: 'Comprehensive Protection',
    badgeColor: '#8B5CF6', // Violet
    title: 'Insurance Coverage',
    description: 'All services are covered by comprehensive public liability insurance.',
    ctaText: 'Read the terms',
    ctaHref: '/terms',
    imageUrl:
      'https://www.thiings.co/_next/image?url=https%3A%2F%2Flftz25oez4aqbxpq.public.blob.vercel-storage.com%2Fimage-5WJZLkaCfLUnCYpgNz89tPx5C4KYgJ.png&w=320&q=75',
    gradient: 'purple' as const,
  },
  {
    badgeText: 'Zero-Fee Flexibility',
    badgeColor: '#10B981', // Emerald
    title: 'Flexible Rescheduling',
    description:
      'Plans change. Easily adjust or reschedule your appointment with zero cancellation fees.',
    ctaText: 'Your bookings',
    ctaHref: '/bookings',
    imageUrl:
      'https://www.thiings.co/_next/image?url=https%3A%2F%2Flftz25oez4aqbxpq.public.blob.vercel-storage.com%2Fimage-Q24CTBwBqnBrGujxuykBW9GfOYTdeE.png&w=320&q=75',
    gradient: 'green' as const,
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

        <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-2 lg:gap-8">
          {reasons.map((r, i) => (
            <Reveal key={r.title} index={i} className="h-full">
              <GradientCard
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
