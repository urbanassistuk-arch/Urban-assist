/* Shared by the desktop grid (why-us.tsx) and the mobile carousel
   (mobile-home.tsx) so both trees make the same four promises.

   Copy is cut to fit a ~220px card: at four across on a 1024px viewport the
   old badge strings ("Comprehensive Protection") could not fit a pill, and
   the three-line descriptions pushed the CTA out of the card.

   CTAs point at pages that exist (/about, /services, /help) rather than "#":
   nobody should land on a dead anchor from the section whose job is trust. */
export type WhyUsBadgeTone = 'amber' | 'muted' | 'brand' | 'success';

export const WHY_US_REASONS: {
  badgeText: string;
  badgeTone: WhyUsBadgeTone;
  title: string;
  description: string;
  ctaText: string;
  ctaHref: string;
  imageUrl: string;
  gradient: 'orange' | 'gray' | 'purple' | 'green';
}[] = [
  {
    badgeText: 'Vetted',
    badgeTone: 'amber',
    title: 'Verified pros',
    description: 'Identity and partner details reviewed before their first job.',
    ctaText: 'Our vetting',
    ctaHref: '/about',
    imageUrl:
      '/images/why-us/vetted.webp',
    gradient: 'orange' as const,
  },
  {
    badgeText: 'Fixed price',
    badgeTone: 'muted',
    title: 'No surprise fees',
    description: 'The price you see upfront is the price you pay.',
    ctaText: 'See pricing',
    ctaHref: '/services',
    imageUrl:
      '/images/why-us/fixed-price.webp',
    gradient: 'gray' as const,
  },
  {
    badgeText: 'Support',
    badgeTone: 'brand',
    title: 'Help when needed',
    description: 'Raise a booking issue directly with our support team.',
    ctaText: 'Get support',
    ctaHref: '/help',
    imageUrl:
      '/images/why-us/support.webp',
    gradient: 'purple' as const,
  },
  {
    badgeText: 'Free cancellation',
    badgeTone: 'success',
    title: 'Cancel for free',
    // Mirrors CANCELLATION_POLICY (packages/utils/src/constants.ts): the
    // promise is free cancellation before travel, not free rescheduling.
    description: 'Cancel any time before your professional sets off — no fee.',
    ctaText: 'How it works',
    ctaHref: '/help',
    imageUrl:
      '/images/why-us/free-changes.webp',
    gradient: 'green' as const,
  },
];
