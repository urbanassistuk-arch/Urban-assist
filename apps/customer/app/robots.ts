import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  const base = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      // Everything auth-gated by middleware, plus flows that are useless in a SERP.
      // Gated routes MUST be listed here: middleware 307s anonymous requests to
      // /login, so a crawler never reaches the page and a `noindex` in its
      // metadata would be unreachable. robots.txt is the only lever that works.
      disallow: [
        '/api/',
        '/account',
        '/book',
        '/bookings',
        '/cart',
        '/chat',
        '/help',
        '/login',
        '/messages',
        '/notifications',
        // Publicly rendered, but the pages carry provider PII. Keeping them out
        // of the index is hygiene, NOT access control -- anyone with the URL
        // still gets the page.
        '/providers/',
        '/referrals',
        '/reviews',
        '/saved',
        '/coming-soon',
      ],
    },
    sitemap: `${base}/sitemap.xml`,
  };
}
