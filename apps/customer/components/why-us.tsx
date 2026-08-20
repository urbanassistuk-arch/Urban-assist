import { GradientCard } from '@/components/ui/gradient-card';
import { Reveal } from '@urban-assist/ui';

/* CTAs point at pages that exist (/about, /services, /help) rather than "#":
   the visual is unchanged, but nobody lands on a dead anchor from the
   section whose job is trust. */
const reasons = [
  {
    badgeText: '100% Vetted',
    badgeColor: '#F59E0B', // Amber
    title: 'Background Verified Pros',
    description:
      'Every professional is ID-verified, background-checked, and rigorously vetted before joining.',
    ctaText: 'Our vetting standards',
    ctaHref: '/about',
    imageUrl:
      'https://www.thiings.co/_next/image?url=https%3A%2F%2Flftz25oez4aqbxpq.public.blob.vercel-storage.com%2Fimage-CVv0qK2DYZbOAQP2LboVFgQGt0UMfB.png&w=320&q=75',
    gradient: 'orange' as const,
  },
  {
    badgeText: 'Upfront Pricing',
    badgeColor: '#4B5563', // Slate/Gray
    title: 'Transparent Pricing',
    description:
      'See the full price upfront before you book. No hidden callout charges, no surprise fees.',
    ctaText: 'Explore pricing',
    ctaHref: '/services',
    imageUrl:
      'https://www.thiings.co/_next/image?url=https%3A%2F%2Flftz25oez4aqbxpq.public.blob.vercel-storage.com%2Fimage-5i9EDsbgEZk9k7NBeKt3ImNXkx0F66.png&w=320&q=75',
    gradient: 'gray' as const,
  },
  {
    badgeText: 'Comprehensive Protection',
    badgeColor: '#8B5CF6', // Purple
    title: 'Insurance Coverage',
    description:
      'All services booked through Urban Assist are backed by comprehensive public liability insurance.',
    ctaText: 'Coverage details',
    ctaHref: '/help',
    imageUrl:
      'https://www.thiings.co/_next/image?url=https%3A%2F%2Flftz25oez4aqbxpq.public.blob.vercel-storage.com%2Fimage-5WJZLkaCfLUnCYpgNz89tPx5C4KYgJ.png&w=320&q=75',
    gradient: 'purple' as const,
  },
  {
    badgeText: 'Zero-Fee Flexibility',
    badgeColor: '#10B981', // Green/Emerald
    title: 'Flexible Rescheduling',
    description:
      'Plans change. Easily adjust or reschedule your appointment with zero cancellation fees.',
    ctaText: 'Booking flexibility',
    ctaHref: '/help',
    imageUrl:
      'https://www.thiings.co/_next/image?url=https%3A%2F%2Flftz25oez4aqbxpq.public.blob.vercel-storage.com%2Fimage-Q24CTBwBqnBrGujxuykBW9GfOYTdeE.png&w=320&q=75',
    gradient: 'green' as const,
  },
];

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
