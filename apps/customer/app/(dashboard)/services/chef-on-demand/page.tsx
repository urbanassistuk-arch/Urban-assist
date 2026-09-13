// Chef on Demand landing. Server shell: metadata, structured data and the
// sticky CTA; the page body is a client component because the FAQ accordion and
// the enquiry form both hold state.
//
// Trust-first — no price anywhere on this page, credibility sells instead. Step
// 2 of how-it-works makes the phone call explicit so the no-price model reads as
// deliberate rather than evasive.
import type { Metadata } from 'next';
import Link from 'next/link';
import { PhoneCall } from 'lucide-react';
import { getChefSocialProof } from '@/lib/chef-social-proof';
import { BOOKING_MANAGER_PHONE, HAS_BOOKING_MANAGER_PHONE } from '@/lib/chef';
import { ChefLanding } from './chef-landing';
import { FAQS } from './data';

export const metadata: Metadata = {
  // The root layout template already appends ' — Urban Assist'; the old title
  // carried its own copy and ran 79 chars, so the SERP truncated it mid-phrase.
  title: 'Private Chef Hire for Parties & Events',
  description:
    'Book a professional chef for parties, birthdays and dinners. Verified chefs cook and serve in your kitchen — menu and price fixed personally on a free callback.',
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
  const base = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';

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
      'Private chef hire for parties, birthdays and dinners — verified chefs cook and serve in your kitchen across London and the South East. Menu and price fixed on a free callback.',
    provider: { '@type': 'Organization', name: 'Urban Assist' },
    areaServed: [
      { '@type': 'City', name: 'London' },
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
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbs) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(serviceJsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }} />

      <ChefLanding />

      {/* Sticky CTA: free to request, price fixed on call. Black/gold here so it
          belongs to the page rather than the light app shell it floats over.
          above-tabbar clears the mobile tab bar — it used to paint over it; lg
          has no tab bar, so the bar drops to the viewport edge there. */}
      <div className="z-sticky fixed inset-x-0 above-tabbar border-t border-white/10 bg-black/90 px-4 py-3 backdrop-blur lg:bottom-0">
        <div className="mx-auto max-w-page">
          <Link
            href="/services/chef-on-demand/book"
            style={{ backgroundImage: 'linear-gradient(135deg, #C9A227, #a87f1c)' }}
            className="tap flex w-full items-center justify-center gap-2 rounded-full px-6 py-3 text-sm font-semibold text-black transition active:scale-[0.99] sm:mx-auto sm:max-w-md"
          >
            <PhoneCall className="h-4 w-4" aria-hidden="true" />
            Request a free callback
          </Link>
          <p className="mt-1.5 text-center text-caption font-medium text-white/50">
            No advance needed · Final price fixed on call
            {weekCount >= 3 && ` · ${weekCount} bookings requested this week`}
            {/* Phone-first escape hatch — hidden until a real ops number exists,
                so the placeholder is never dialled. */}
            {HAS_BOOKING_MANAGER_PHONE && (
              <>
                {' · '}
                <a href={`tel:${BOOKING_MANAGER_PHONE}`} className="font-semibold text-[#C9A227] underline">
                  Prefer to talk? Call us
                </a>
              </>
            )}
          </p>
        </div>
      </div>
    </>
  );
}
