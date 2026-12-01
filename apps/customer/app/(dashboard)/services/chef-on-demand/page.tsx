// Chef on Demand landing. Server shell: metadata, structured data and the
// sticky CTA; the page body is a client component because the FAQ accordion and
// the enquiry form both hold state.
//
// Trust-first — no price anywhere on this page, credibility sells instead. Step
// 2 of how-it-works makes the phone call explicit so the no-price model reads as
// deliberate rather than evasive.
import type { Metadata } from 'next';
import { getChefSocialProof } from '@/lib/chef-social-proof';
import { BOOKING_MANAGER_PHONE, HAS_BOOKING_MANAGER_PHONE } from '@/lib/chef';
import { ChefLanding } from './chef-landing';
import { StickyCta } from './sticky-cta';
import { FAQS } from './data';
import { customerAppUrl, OPERATING_CITIES, safeJsonLd } from '@urban-assist/utils';

export const metadata: Metadata = {
  // The root layout template already appends ' — Urban Assist'; the old title
  // carried its own copy and ran 79 chars, so the SERP truncated it mid-phrase.
  title: 'Private Chef Hire for Parties & Events',
  description:
    'Book a professional chef for parties, birthdays and dinners. Hand-matched chefs cook and serve in your kitchen — menu and price fixed personally on a free callback.',
  alternates: { canonical: '/services/chef-on-demand' },
  openGraph: {
    title: 'Private Chef Hire for Parties & Events — Urban Assist',
    description:
      'Pro chefs cook & serve at your home — parties, birthdays, dinners. Menu and price fixed on a free call, London & the South East.',
    url: '/services/chef-on-demand',
  },
};

export default async function ChefOnDemandPage() {
  // Real request volume only: shown once there are enough this-week requests to
  // be worth saying, never a made-up stat.
  const { weekCount } = await getChefSocialProof();
  const base = customerAppUrl();

  const breadcrumbs = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: `${base}/` },
      { '@type': 'ListItem', position: 2, name: 'Services', item: `${base}/services` },
      { '@type': 'ListItem', position: 3, name: 'Chef on Demand', item: `${base}/services/chef-on-demand` },
    ],
  };
  const serviceJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Service',
    name: 'Chef on Demand',
    description:
      'Private chef hire for parties, birthdays and dinners — hand-matched chefs cook and serve in your kitchen across London and the South East. Menu and price fixed on a free callback.',
    provider: { '@type': 'Organization', name: 'Urban Assist' },
    areaServed: [
      ...OPERATING_CITIES.map((city) => ({ '@type': 'City', name: city.name })),
      { '@type': 'AdministrativeArea', name: 'Hampshire' },
      { '@type': 'AdministrativeArea', name: 'South East England' },
    ],
    url: `${base}/services/chef-on-demand`,
  };
  // Derived from the array the page renders, never retyped — retyping is how
  // the visible answers and the schema drift apart.
  const faqJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: FAQS.map((f) => ({
      '@type': 'Question',
      name: f.q,
      acceptedAnswer: { '@type': 'Answer', text: f.a },
    })),
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(breadcrumbs) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(serviceJsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(faqJsonLd) }} />

      <ChefLanding />

      {/* Mobile-only sticky callback bar (desktop carries a CTA per section).
          Hides itself while the Register form is on screen. The phone link
          stays hidden until a real ops number exists, so the placeholder is
          never dialled. */}
      <StickyCta weekCount={weekCount} phone={HAS_BOOKING_MANAGER_PHONE ? BOOKING_MANAGER_PHONE : undefined} />
    </>
  );
}
