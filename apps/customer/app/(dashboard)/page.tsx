import { headers } from 'next/headers';
import { Hero } from '@/components/hero';
import { CategoryGrid } from '@/components/category-grid';
import { PromoCarousel } from '@/components/promo-carousel';
import { FeaturedServices } from '@/components/featured-services';
import { WhyUs } from '@/components/why-us';
import { Testimonials } from '@/components/testimonials';
import { HowItWorks } from '@/components/how-it-works';
import { Footer } from '@/components/footer';
import { MobileHome } from '@/components/mobile-home';
import { getHomepageData } from '@/lib/homepage-data';
import { isMobileUA } from '@/lib/device';

export const dynamic = 'force-dynamic';

export default async function LandingPage() {
  // UC-style delivery: the UA picks the tree, so each request ships one tree
  // instead of both hidden by CSS. The page is already force-dynamic, so the
  // per-request header read costs nothing extra.
  const ua = (await headers()).get('user-agent') ?? '';
  const data = await getHomepageData();

  if (isMobileUA(ua)) {
    return <MobileHome data={data} />;
  }

  return (
    <>
      <main>
        <Hero promoCode={data.promoCode} />
        <CategoryGrid categories={data.categories} />
        <PromoCarousel promoCode={data.promoCode} />
        <HowItWorks />
        <FeaturedServices trending={data.trending} />
        <WhyUs />
        <Testimonials reviews={data.reviews} />
      </main>
      <Footer />
    </>
  );
}
