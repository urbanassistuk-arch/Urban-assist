import type { Metadata, Viewport } from 'next';
import './globals.css';
import { Providers } from './providers';
import { Footer } from '@/components/footer';
import { SpeedInsights } from '@vercel/speed-insights/next';
import { Analytics } from '@vercel/analytics/next';
import localFont from 'next/font/local';
import { customerAppUrl } from '@urban-assist/utils';

// Fonts are committed (latin subset, variable woff2, SIL OFL 1.1: see fonts/OFL.txt) and
// loaded with next/font/local. next/font/google fetched them from Google during
// next build, and under Turbopack that rewrite failed intermittently in CI
// ("next/font/google queries have exactly one entry"). Still preloaded, no layout
// shift; the CSS variables feed the shared Tailwind preset.
const outfit = localFont({
  src: './fonts/outfit-latin.woff2',
  weight: '400 800',
  variable: '--font-sans',
  display: 'swap',
});

const jetbrainsMono = localFont({
  src: './fonts/jetbrains-mono-latin.woff2',
  weight: '500 600',
  variable: '--font-mono',
  display: 'swap',
});


export const metadata: Metadata = {
  metadataBase: new URL(customerAppUrl()),
  title: {
    default: 'Urban Assist — Home Services in the UK',
    template: '%s — Urban Assist',
  },
  description:
    'Book trusted home services across the UK — cleaning, repair, installation, and more. Verified professionals, transparent pricing.',
  openGraph: {
    type: 'website',
    siteName: 'Urban Assist',
    locale: 'en_GB',
  },
  twitter: { card: 'summary_large_image' },
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Urban Assist',
  },
  applicationName: 'Urban Assist',
  // appleWebApp emits the deprecated apple-mobile-web-app-capable; Chrome wants
  // the unprefixed variant alongside it.
  other: { 'mobile-web-app-capable': 'yes' },
};

export const viewport: Viewport = {
  themeColor: '#F9F9F9',
  width: 'device-width',
  initialScale: 1,
  // Let fixed bottom bars extend under the iPhone home indicator (safe-area insets).
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GB" suppressHydrationWarning className={`${outfit.variable} ${jetbrainsMono.variable}`}>
      <body>
        <Providers>
          {/* One footer for every route -- dashboard, legal pages, login and
              coming-soon alike. It lives here rather than in (dashboard)/layout
              so the standalone legal routes get it too. The flex column keeps it
              at the bottom of short pages instead of below a blank viewport. */}
          <div className="flex min-h-dvh flex-col">
            <div className="flex-1">{children}</div>
            <Footer />
          </div>
        </Providers>
        <SpeedInsights />
        <Analytics />
      </body>
    </html>
  );
}
