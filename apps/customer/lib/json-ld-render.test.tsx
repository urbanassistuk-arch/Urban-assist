import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

const XSS_PAYLOAD = '</script><script>alert(1)</script>&\u2028\u2029';

vi.mock('next/headers', () => ({
  headers: async () => new Headers({ 'user-agent': 'Mozilla/5.0' }),
}));
vi.mock('@urban-assist/db/server', () => ({
  getSupabaseServer: async () => ({
    auth: { getUser: async () => ({ data: { user: null } }) },
  }),
}));
vi.mock('@/lib/homepage-data', () => ({
  getHomepageData: async () => ({
    categories: [],
    reviews: [
      {
        id: 'r1',
        authorName: 'Mallory </script>',
        location: 'London',
        rating: 5,
        comment: XSS_PAYLOAD,
      },
    ],
    reviewsAreReal: true,
    trending: [
      {
        id: 't1',
        title: XSS_PAYLOAD,
        categorySlug: 'cleaning',
        categoryName: 'Cleaning',
        icon: 'sparkles',
        pricePence: 5000,
      },
    ],
    mostBooked: [],
    topPros: [],
    promoCode: null,
  }),
}));
vi.mock('@/lib/rebook', () => ({ getRebookServices: async () => [] }));
vi.mock('@/components/hero', () => ({ Hero: () => null }));
vi.mock('@/components/book-again', () => ({ BookAgain: () => null }));
vi.mock('@/components/chef-banner', () => ({ ChefBanner: () => null }));
vi.mock('@/components/category-grid', () => ({ CategoryGrid: () => null }));
vi.mock('@/components/why-us', () => ({ WhyUs: () => null }));
vi.mock('@/components/become-provider-section', () => ({ BecomeProviderSection: () => null }));
vi.mock('@/components/testimonials', () => ({ Testimonials: () => null }));
vi.mock('@/components/mobile-home', () => ({ MobileHome: () => null }));
vi.mock('@/components/trending-rail', () => ({ TrendingRail: () => null }));

const { default: LandingPage } = await import('../app/(dashboard)/page');
const { FeaturedServices } = await import('../components/featured-services');

describe('JSON-LD XSS escaping in customer pages and components', () => {
  it('renders a review containing </script> inert inside LandingPage JSON-LD', async () => {
    const html = renderToStaticMarkup(await LandingPage());
    const matches = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
    expect(matches.length).toBe(2);
    for (const m of matches) {
      const rawScriptBody = m[1]!;
      expect(rawScriptBody).not.toContain('<');
      expect(rawScriptBody).not.toContain('>');
      expect(rawScriptBody).not.toContain('&');
      expect(rawScriptBody).not.toContain('\u2028');
      expect(rawScriptBody).not.toContain('\u2029');
    }
    const business = JSON.parse(matches[0]![1]!);
    expect(business.review[0].reviewBody).toBe(XSS_PAYLOAD);
    const itemList = JSON.parse(matches[1]![1]!);
    expect(itemList.itemListElement[0].name).toBe(XSS_PAYLOAD);
  });

  it('renders a provider_services title containing </script> inert inside FeaturedServices JSON-LD', () => {
    const html = renderToStaticMarkup(
      <FeaturedServices
        trending={[
          {
            id: 't1',
            title: XSS_PAYLOAD,
            categorySlug: 'cleaning',
            categoryName: 'Cleaning',
            icon: 'sparkles',
            pricePence: 5000,
          },
        ]}
      />,
    );
    const match = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    expect(match).not.toBeNull();
    const rawScriptBody = match![1]!;
    expect(rawScriptBody).not.toContain('</script>');
    expect(rawScriptBody).toContain('\\u003c/script\\u003e');
    const parsed = JSON.parse(rawScriptBody);
    expect(parsed.itemListElement[0].name).toBe(XSS_PAYLOAD);
  });
});
