'use client';
import * as React from 'react';
import Link from 'next/link';
import { Logo } from '@urban-assist/ui';
import { ChevronDown, Minus, Plus, Smartphone } from 'lucide-react';

// The provider app is live on its own origin and is already the destination
// of the login page's "sign up as a pro" link; sending the footer's headline
// provider CTA to /coming-soon instead was the only dead end on the path.
const PROVIDER_APP_URL = process.env.NEXT_PUBLIC_PROVIDER_APP_URL || 'http://localhost:3001';

// Legal is split out from Company for compliance: 14 policies must be
// discoverable from the footer for Stripe/ICO checks. UC merges legal into
// Company, but Urban Assist opts for explicit LEGAL column.
// Headings are stored in sentence case and uppercased by CSS: an all-caps
// literal is read letter-by-letter by some screen readers and does not survive
// translation.
const footerLinks = {
  Company: [
    { label: 'About Us', href: '/about' },
    { label: 'Terms of Use', href: '/terms' },
    { label: 'Privacy Notice', href: '/privacy' },
  ],
  Legal: [
    { label: 'Cookies Policy', href: '/cookies' },
    { label: 'Cookie Reference', href: '/cookie-reference' },
    { label: 'Refund Policy', href: '/refund' },
    { label: 'Cancellation Policy', href: '/cancellation' },
    { label: 'Service Fulfilment', href: '/shipping' },
    { label: 'Disclaimer', href: '/disclaimer' },
    { label: 'Accessibility', href: '/accessibility' },
    { label: 'DPA', href: '/dpa' },
    { label: 'Acceptable Use', href: '/acceptable-use' },
    { label: 'Security', href: '/security' },
    { label: 'Responsible Disclosure', href: '/responsible-disclosure' },
    { label: 'Community Guidelines', href: '/community' },
  ],
  Services: [
    { label: 'Home cleaning', href: '/services/cleaning' },
    { label: 'Plumbing', href: '/services/plumbing' },
    { label: 'Electrical', href: '/services/electrical' },
    { label: 'Gardening', href: '/services/gardening' },
    { label: 'All services', href: '/services' },
  ],
  'For customers': [
    { label: 'Browse all services', href: '/browse' },
    { label: 'Reviews', href: '/reviews' },
    { label: 'Refer a friend', href: '/referrals' },
    { label: 'Help Centre', href: '/help' },
  ],
  'For providers': [
    { label: 'Join as a Pro', href: `${PROVIDER_APP_URL}/register` },
    { label: 'Partner Login', href: `${PROVIDER_APP_URL}/login` },
  ],
};

export function Footer() {
  // Mobile accordion state
  const [openSection, setOpenSection] = React.useState<string | null>(null);

  const toggleSection = (heading: string) => {
    setOpenSection((prev) => (prev === heading ? null : heading));
  };

  return (
    <footer className="bg-ink border-t border-white/10">
      {/* The install path is useful after booking discovery, but it stays a
          compact utility rather than competing with the page's primary CTA. */}
      <div className="mx-auto max-w-page px-6 pt-10">
        <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 sm:flex sm:items-center sm:justify-between sm:gap-6 sm:p-5">
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/10 text-amber">
              <Smartphone className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h3 className="text-[14px] font-bold text-bg">
                Keep Urban Assist on your home screen
              </h3>
              <p className="mt-1 max-w-xl text-[12px] leading-5 text-footer-muted">
                Get back to bookings and provider updates with one tap. No app store download.
              </p>
            </div>
          </div>
          <details className="group relative mt-3 shrink-0 sm:mt-0">
            <summary className="tap flex min-h-11 cursor-pointer list-none items-center gap-2 text-[12px] font-bold text-amber">
              How to install
              <ChevronDown
                className="h-4 w-4 transition-transform group-open:rotate-180"
                aria-hidden="true"
              />
            </summary>
            <div className="mt-2 space-y-1 text-[11px] leading-5 text-footer-muted sm:absolute sm:right-6 sm:w-72 sm:rounded-xl sm:border sm:border-white/10 sm:bg-ink sm:p-3 sm:shadow-hero">
              <p>
                <strong className="text-bg">iPhone:</strong> Share → Add to Home Screen.
              </p>
              <p>
                <strong className="text-bg">Android:</strong> Browser menu → Install app.
              </p>
            </div>
          </details>
        </div>
      </div>

      <div className="mx-auto max-w-page px-6 py-12">
        {/* DESKTOP VIEW: Link Columns (lg and up) */}
        <div className="hidden lg:grid grid-cols-6 gap-6 xl:gap-8">
          <div>
            <div className="flex items-center gap-2.5">
              <Logo inverted />
              <span className="text-[15px] font-extrabold text-bg">Urban Assist</span>
            </div>
            <p className="mt-4 text-[13px] leading-relaxed text-footer-muted">
              Your trusted platform for home services across the UK. We connect you with verified
              professionals for cleaning, repairs, installations, and more.
            </p>
            <p className="mt-4 text-[12px] leading-relaxed text-footer-muted">
              128 City Road, London EC1V 2NX
              <br />
              Company No. 14892337
            </p>
          </div>

          {Object.entries(footerLinks).map(([heading, links]) => (
            <div key={heading}>
              <h4 className="mb-4 text-[13px] font-bold text-bg uppercase tracking-wider">
                {heading}
              </h4>
              <ul className="space-y-2.5">
                {links.map((link) => (
                  <li key={link.label}>
                    <Link
                      href={link.href}
                      className="inline-flex min-h-12 items-center text-[13px] text-footer-muted hover:text-amber transition"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {/* MOBILE VIEW: Collapsible Accordion Columns (lg:hidden) */}
        <div className="lg:hidden space-y-3">
          {/* Brand Row */}
          <div className="pb-4">
            <div className="flex items-center gap-2.5">
              <Logo inverted />
              <span className="text-[15px] font-extrabold text-bg">Urban Assist</span>
            </div>
          </div>

          {Object.entries(footerLinks).map(([heading, links]) => {
            const isOpen = openSection === heading;
            return (
              <div key={heading} className="border-b border-white/10 pb-3">
                <button
                  onClick={() => toggleSection(heading)}
                  aria-expanded={isOpen}
                  className="w-full flex min-h-[44px] items-center justify-between text-left text-sm font-bold text-bg uppercase tracking-wider py-1"
                >
                  <span>{heading}</span>
                  {isOpen ? (
                    <Minus className="h-4 w-4 text-footer-muted" aria-hidden="true" />
                  ) : (
                    <Plus className="h-4 w-4 text-footer-muted" aria-hidden="true" />
                  )}
                </button>
                {isOpen && (
                  <ul className="mt-3 pl-1 space-y-2.5">
                    {links.map((link) => (
                      <li key={link.label}>
                        <Link
                          href={link.href}
                          className="inline-flex min-h-12 items-center text-xs text-footer-muted hover:text-amber transition"
                        >
                          {link.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>

        {/* Divider */}
        <hr className="my-8 border-0 h-[1px] bg-white/10" />

        {/* Bottom copyright & socials */}
        <div className="flex flex-col items-center justify-between gap-4 sm:flex-row">
          <p className="font-mono-utility text-[12px] text-footer-muted text-center sm:text-left">
            &copy; 2026 Urban Assist Services Ltd. Registered in England &amp; Wales. All rights
            reserved.
          </p>
        </div>
      </div>
    </footer>
  );
}
