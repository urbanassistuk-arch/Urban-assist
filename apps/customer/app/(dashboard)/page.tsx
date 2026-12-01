import { headers } from 'next/headers';
import { Hero } from '@/components/hero';
import { CategoryGrid } from '@/components/category-grid';
import { ChefBanner } from '@/components/chef-banner';
import { FeaturedServices } from '@/components/featured-services';
import { WhyUs } from '@/components/why-us';
import { BecomeProviderSection } from '@/components/become-provider-section';
import { Testimonials } from '@/components/testimonials';
import { MobileHome } from '@/components/mobile-home';
import { getHomepageData } from '@/lib/homepage-data';
import { getRebookServices } from '@/lib/rebook';
import { BookAgain } from '@/components/book-again';
import { isMobileUA } from '@/lib/device';
import { getSupabaseServer } from '@urban-assist/db/server';
import { sortProsByDistance } from '@/lib/top-pros';
import { customerAppUrl, OPERATING_CITIES, safeJsonLd } from '@urban-assist/utils';

async function getCustomerLocation() {
  const db = await getSupabaseServer();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user) return null;

  const { data } = await db
    .from('addresses')
    .select('lat,lng')
    .eq('profile_id', user.id)
    .order('is_default', { ascending: false })
    .limit(1)
    .maybeSingle();

  return data?.lat != null && data.lng != null ? { lat: data.lat, lng: data.lng } : null;
}

export const metadata = {
  // Per-route <title> (the layout default is only a fallback — PR1 gates that
  // no indexable crawled route renders it bare).
  title: 'Trusted Home Services in London & the South East',
  alternates: { canonical: '/' },
  openGraph: {
    title: 'Urban Assist — Trusted Home Services in London & the South East',
    description:
      'Book trusted home services across London and the South East — cleaning, repairs, installation and more. Verified professionals, upfront pricing.',
    url: '/',
  },
};

export const dynamic = 'force-dynamic';

export default async function LandingPage() {
  // UC-style delivery: the UA picks the tree, so each request ships one tree
  // instead of both hidden by CSS. The page is already force-dynamic, so the
  // per-request header read costs nothing extra.
  const ua = (await headers()).get('user-agent') ?? '';
  const [data, rebook, customerLocation] = await Promise.all([
    getHomepageData(),
    getRebookServices(),
    getCustomerLocation(),
  ]);

  const topPros = sortProsByDistance(data.topPros, customerLocation);
  const mobileData = customerLocation ? { ...data, topPros } : data;

  // One "from" price for the whole page: the cheapest category entry, which is
  // exactly what the category tiles advertise. The hero used to hardcode £15
  // while the grid said £10+ — two different promises on one screen.
  const cheapestPence = data.categories.length
    ? Math.min(...data.categories.map((c) => c.minPricePence))
    : 0;

  // The identity half of this node — who we are, where to reach us, which
  // country we trade in — is what makes the homepage eligible for a knowledge
  // panel, and it does not depend on having any reviews. It used to ride along
  // with them, so a site with no real reviews emitted no structured data at all.
  //
  // Only `review` stays gated: real DB reviews only, never demo fallbacks.
  // Fabricated schema.org markup is both a Google penalty and an Honest-V1
  // violation.
  const hasRealReviews = data.reviewsAreReal && data.reviews.length > 0;

  const base = customerAppUrl();
  const businessJson = {
    '@context': 'https://schema.org',
    '@type': 'LocalBusiness',
    name: 'Urban Assist',
    description:
      'Book trusted home services across London and the South East — cleaning, repair, installation, and more. Verified professionals, transparent pricing.',
    url: base,
    address: {
      '@type': 'PostalAddress',
      streetAddress: '128 City Road',
      addressLocality: 'London',
      addressRegion: 'England',
      postalCode: 'EC1V 2NX',
      addressCountry: 'GB',
    },
    areaServed: [
      ...OPERATING_CITIES.map((city) => ({ '@type': 'City', name: city.name })),
      { '@type': 'AdministrativeArea', name: 'Hampshire' },
      { '@type': 'AdministrativeArea', name: 'South East England' },
    ],
    ...(hasRealReviews
      ? {
        review: data.reviews.slice(0, 8).map((r) => ({
          '@type': 'Review',
          reviewRating: { '@type': 'Rating', ratingValue: r.rating, bestRating: 5 },
          author: { '@type': 'Person', name: r.authorName },
          reviewBody: r.comment,
        })),
      }
      : {}),
  };

  const jsonLdScript = (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: safeJsonLd(businessJson) }}
    />
  );

  if (isMobileUA(ua)) {
    return (
      <>
        {jsonLdScript}
        {/* Page h1 first in document order — BookAgain opens with an h2, and
            the visible headline lives further down inside MobileHome. */}
        <h1 className="sr-only">Urban Assist — trusted home services</h1>
        {/* Returners first: the same-again job outranks browsing. Renders
            nothing for guests and for anyone with no completed bookings. */}
        <BookAgain services={rebook} />
        <MobileHome data={mobileData} nearYou={Boolean(customerLocation)} />
      </>
    );
  }

  return (
    <>
      {jsonLdScript}
      <div>
        <Hero promoCode={data.promoCode} fromPence={cheapestPence} />
        <BookAgain services={rebook} />
        <ChefBanner />
        <CategoryGrid categories={data.categories} />
        <FeaturedServices trending={data.trending} />
        <WhyUs />
        <BecomeProviderSection />
        <Testimonials reviews={data.reviews} reviewsAreReal={data.reviewsAreReal} />
      </div>
    </>
  );
}
