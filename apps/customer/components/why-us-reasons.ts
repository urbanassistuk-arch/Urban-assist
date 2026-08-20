/* Shared by the desktop grid (why-us.tsx) and the mobile carousel
   (mobile-home.tsx) so both trees make the same four promises.

   Copy is cut to fit a ~220px card: at four across on a 1024px viewport the
   old badge strings ("Comprehensive Protection") could not fit a pill, and
   the three-line descriptions pushed the CTA out of the card.

   CTAs point at pages that exist (/about, /services, /help) rather than "#":
   nobody should land on a dead anchor from the section whose job is trust. */
export const WHY_US_REASONS = [
  {
    badgeText: 'Vetted',
    badgeColor: '#F59E0B', // Amber
    title: 'Verified pros',
    description: 'ID-verified and background-checked before they join.',
    ctaText: 'Our vetting',
    ctaHref: '/about',
    imageUrl:
      'https://www.thiings.co/_next/image?url=https%3A%2F%2Flftz25oez4aqbxpq.public.blob.vercel-storage.com%2Fimage-CVv0qK2DYZbOAQP2LboVFgQGt0UMfB.png&w=320&q=75',
    gradient: 'orange' as const,
  },
  {
    badgeText: 'Fixed price',
    badgeColor: '#4B5563', // Slate
    title: 'No surprise fees',
    description: 'The price you see upfront is the price you pay.',
    ctaText: 'See pricing',
    ctaHref: '/services',
    imageUrl:
      'https://www.thiings.co/_next/image?url=https%3A%2F%2Flftz25oez4aqbxpq.public.blob.vercel-storage.com%2Fimage-5i9EDsbgEZk9k7NBeKt3ImNXkx0F66.png&w=320&q=75',
    gradient: 'gray' as const,
  },
  {
    badgeText: 'Insured',
    badgeColor: '#8B5CF6', // Purple
    title: 'Covered work',
    description: 'Every booking is backed by public liability insurance.',
    ctaText: 'What is covered',
    ctaHref: '/help',
    imageUrl:
      'https://www.thiings.co/_next/image?url=https%3A%2F%2Flftz25oez4aqbxpq.public.blob.vercel-storage.com%2Fimage-5WJZLkaCfLUnCYpgNz89tPx5C4KYgJ.png&w=320&q=75',
    gradient: 'purple' as const,
  },
  {
    badgeText: 'Free changes',
    badgeColor: '#10B981', // Emerald
    title: 'Reschedule free',
    description: 'Move or cancel your slot at no cost.',
    ctaText: 'How it works',
    ctaHref: '/help',
    imageUrl:
      'https://www.thiings.co/_next/image?url=https%3A%2F%2Flftz25oez4aqbxpq.public.blob.vercel-storage.com%2Fimage-Q24CTBwBqnBrGujxuykBW9GfOYTdeE.png&w=320&q=75',
    gradient: 'green' as const,
  },
];
