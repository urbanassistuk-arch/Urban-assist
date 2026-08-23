import { headers } from 'next/headers';
import { Hero } from '@/components/hero';
import { CategoryGrid } from '@/components/category-grid';
import { PromoCarousel } from '@/components/promo-carousel';
import { FeaturedServices } from '@/components/featured-services';
import { WhyUs } from '@/components/why-us';
import { BecomeProviderSection } from '@/components/become-provider-section';
import { Testimonials } from '@/components/testimonials';
import { HowItWorks } from '@/components/how-it-works';
import { Footer } from '@/components/footer';
import { MobileHome } from '@/components/mobile-home';
import { getHomepageData } from '@/lib/homepage-data';
import { getRebookServices } from '@/lib/rebook';
import { BookAgain } from '@/components/book-again';
import { isMobileUA } from '@/lib/device';
import { getSupabaseServer } from '@urban-assist/db/server';
import { haversineKm } from '@urban-assist/utils';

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

  const topPros = customerLocation
    ? [...data.topPros].sort((a, b) => {
        const distanceA = a.location
          ? haversineKm(customerLocation.lat, customerLocation.lng, a.location.lat, a.location.lng)
          : Number.POSITIVE_INFINITY;
        const distanceB = b.location
          ? haversineKm(customerLocation.lat, customerLocation.lng, b.location.lat, b.location.lng)
          : Number.POSITIVE_INFINITY;
        return distanceA - distanceB || b.ratingAvg - a.ratingAvg || b.ratingCount - a.ratingCount;
      })
    : data.topPros;
  const mobileData = customerLocation ? { ...data, topPros } : data;

  // One "from" price for the whole page: the cheapest category entry, which is
  // exactly what the category tiles advertise. The hero used to hardcode £15
  // while the grid said £10+ — two different promises on one screen.
  const cheapestPence = data.categories.length
    ? Math.min(...data.categories.map((c) => c.minPricePence))
    : 0;

  // Review structured data — real DB reviews only, never demo fallbacks
  // (fabricated schema.org markup is both a Google-penalty and an
  // Honest-V1 violation). Emitted for both trees.
  const reviewsJson =
    data.reviewsAreReal && data.reviews.length > 0
      ? {
          '@context': 'https://schema.org',
          '@type': 'LocalBusiness',
          name: 'Urban Assist',
          url: process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000',
          review: data.reviews.slice(0, 6).map((r) => ({
            '@type': 'Review',
            reviewRating: { '@type': 'Rating', ratingValue: r.rating, bestRating: 5 },
            author: { '@type': 'Person', name: r.authorName },
            reviewBody: r.comment,
          })),
        }
      : null;

  const jsonLdScript = reviewsJson && (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(reviewsJson) }}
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
        <CategoryGrid categories={data.categories} />
        <PromoCarousel />
        <HowItWorks />
        <FeaturedServices trending={data.trending} />
        <WhyUs />
        <BecomeProviderSection />
        <Testimonials reviews={data.reviews} reviewsAreReal={data.reviewsAreReal} />
      </div>
      <Footer />
    </>
  );
}
