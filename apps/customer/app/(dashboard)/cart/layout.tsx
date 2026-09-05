import type { Metadata } from 'next';

// The cart page is a client component (it reads localStorage), so its title
// lives here — without it the tab read the site-wide default (UA-54).
export const metadata: Metadata = {
  title: 'Cart',
  robots: { index: false, follow: false },
};

export default function CartLayout({ children }: { children: React.ReactNode }) {
  return children;
}
