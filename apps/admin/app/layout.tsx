import type { Metadata, Viewport } from 'next';
import './globals.css';
import { Providers } from './providers';
import { SpeedInsights } from '@vercel/speed-insights/next';
import localFont from 'next/font/local';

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
  title: 'Urban Assist Admin',
  description: 'Internal admin panel for Urban Assist platform operations.',
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: '#F9F9F9',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GB" className={`${outfit.variable} ${jetbrainsMono.variable}`}>
      <body>
        <Providers>{children}</Providers>
        <SpeedInsights />
      </body>
    </html>
  );
}
