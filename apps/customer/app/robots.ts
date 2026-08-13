import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  const base = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      // Everything auth-gated by middleware, plus flows that are useless in a SERP.
      disallow: [
        '/api/',
        '/account',
        '/book',
        '/bookings',
        '/cart',
        '/chat',
        '/login',
        '/messages',
        '/notifications',
        '/referrals',
        '/reviews',
        '/saved',
        '/coming-soon',
      ],
    },
    sitemap: `${base}/sitemap.xml`,
  };
}
