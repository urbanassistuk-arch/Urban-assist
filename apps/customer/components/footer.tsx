'use client';
import * as React from 'react';
import Link from 'next/link';
import { Logo } from '@urban-assist/ui';
import { Minus, Plus } from 'lucide-react';
import { AppStoreButton } from '@/components/ui/app-store-button';
import { PlayStoreButton } from '@/components/ui/play-store-button';
import {
  FacebookIcon,
  InstagramIcon,
  LinkedinIcon,
  TwitterIcon,
} from '@/components/ui/brand-icons';

// shadcn's stock neutral `.dark` palette, verbatim from the shadcn theming
// docs. It is scoped to <footer> rather than added to the shared Tailwind
// preset on purpose: the preset carries the Ink-on-Ember palette (--on-accent
// and the contrast rules built on it), and injecting shadcn's --foreground /
// --card / --primary globally would collide with it. Every colour below is a
// token from that palette, so the footer renders the 21st.dev component's dark
// mode exactly.
const SHADCN_DARK = {
  '--f-bg': 'oklch(0.145 0 0)', // --background
  '--f-fg': 'oklch(0.985 0 0)', // --foreground
  '--f-card': 'oklch(0.205 0 0)', // --card
  '--f-muted': 'oklch(0.708 0 0)', // --muted-foreground
  '--f-border': 'oklch(1 0 0 / 10%)', // --border
  '--f-input': 'oklch(1 0 0 / 15%)', // --input
  '--f-accent': 'oklch(0.269 0 0)', // --accent
  '--f-primary': 'oklch(0.922 0 0)', // --primary
  '--f-primary-fg': 'oklch(0.205 0 0)', // --primary-foreground
  '--f-ring': 'oklch(0.556 0 0)', // --ring
} as React.CSSProperties;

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

// Placeholder destinations, matching the 21st.dev reference. Urban Assist has
// no social accounts and no published apps yet -- swap these five hrefs when
// the real URLs exist.
const socialLinks = [
  { icon: FacebookIcon, href: '#', label: 'Facebook' },
  { icon: InstagramIcon, href: '#', label: 'Instagram' },
  { icon: LinkedinIcon, href: '#', label: 'LinkedIn' },
  { icon: TwitterIcon, href: '#', label: 'Twitter' },
];

// shadcn buttonVariants({ variant: 'outline', size: 'icon' }), with
// border-input / bg-background / accent resolved through the scoped vars.
const outlineIconButton =
  'inline-flex h-10 w-10 items-center justify-center whitespace-nowrap rounded-[0.5rem] border border-[var(--f-input)] bg-[var(--f-bg)] transition-colors hover:bg-[var(--f-accent)] hover:text-[var(--f-fg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--f-ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--f-bg)]';

export function Footer() {
  // Mobile accordion state
  const [openSection, setOpenSection] = React.useState<string | null>(null);

  const toggleSection = (heading: string) => {
    setOpenSection((prev) => (prev === heading ? null : heading));
  };

  return (
    <footer
      style={SHADCN_DARK}
      className="bg-[var(--f-bg)] text-[var(--f-fg)] border-t border-[var(--f-border)]"
    >
      {/* The reference's `bg-card/60` assumes a dark page behind it. This page
          is light, so the translucent card sits on an explicit --f-bg ground
          rather than letting the page bleed through. */}
      {/* The mobile tab bar is `fixed`, and this footer renders from the root
          layout -- outside AppShell's <main> and so outside its clearance
          padding. Without this the copyright line sits under the tab bar.
          Same derived expression mobile-home.tsx used before it was folded in. */}
      <div className="bg-[var(--f-card)]/60 pb-[calc(var(--tabbar-clearance)+env(safe-area-inset-bottom))] lg:pb-0">
        {/* Full-bleed: no max-w-page cap, so the footer spans the browser at
            any width rather than stopping at 1440. */}
        <div className="w-full px-6 py-12 lg:px-10">
          {/* DESKTOP VIEW: Link Columns (lg and up)
              Brand sits in a fixed-width flex cell rather than a grid track so the
              link groups can be counted independently of it: adding a group used
              to silently steal the brand's column. Legal carries 12 compliance
              links against 2-5 elsewhere, so it takes a double-width cell and
              splits its list into two CSS columns -- at one link per row it
              towered ~570px over every neighbour. */}
          <div className="hidden lg:flex gap-8 xl:gap-12">
            <div className="w-72 shrink-0">
              <div className="flex items-center gap-2.5">
                <Logo inverted />
                <span className="text-[15px] font-extrabold text-[var(--f-fg)]">Urban Assist</span>
              </div>
              <p className="mt-4 text-[13px] leading-relaxed text-[var(--f-muted)]">
                Your trusted platform for home services across the UK. We connect you with verified
                professionals for cleaning, repairs, installations, and more.
              </p>
            </div>

            <div className="grid flex-1 grid-cols-6 gap-6 xl:gap-8">
              {Object.entries(footerLinks).map(([heading, links]) => {
                const wide = heading === 'Legal';
                return (
                  <div key={heading} className={wide ? 'col-span-2' : undefined}>
                    <h4 className="mb-4 text-[13px] font-bold text-[var(--f-fg)] uppercase tracking-wider">
                      {heading}
                    </h4>
                    <ul className={wide ? 'columns-2 gap-6' : 'space-y-2.5'}>
                      {links.map((link) => (
                        <li key={link.label}>
                          <Link
                            href={link.href}
                            className="inline-flex min-h-12 items-center text-[13px] text-[var(--f-muted)] hover:text-[var(--f-fg)] transition-colors"
                          >
                            {link.label}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          </div>

          {/* MOBILE VIEW: Collapsible Accordion Columns (lg:hidden) */}
          <div className="lg:hidden space-y-3">
            {/* Brand Row */}
            <div className="pb-4">
              <div className="flex items-center gap-2.5">
                <Logo inverted />
                <span className="text-[15px] font-extrabold text-[var(--f-fg)]">Urban Assist</span>
              </div>
            </div>

            {Object.entries(footerLinks).map(([heading, links]) => {
              const isOpen = openSection === heading;
              return (
                <div key={heading} className="border-b border-[var(--f-border)] pb-3">
                  <button
                    onClick={() => toggleSection(heading)}
                    aria-expanded={isOpen}
                    className="w-full flex min-h-[44px] items-center justify-between text-left text-sm font-bold text-[var(--f-fg)] uppercase tracking-wider py-1"
                  >
                    <span>{heading}</span>
                    {isOpen ? (
                      <Minus className="h-4 w-4 text-[var(--f-muted)]" aria-hidden="true" />
                    ) : (
                      <Plus className="h-4 w-4 text-[var(--f-muted)]" aria-hidden="true" />
                    )}
                  </button>
                  {isOpen && (
                    <ul className="mt-3 pl-1 space-y-2.5">
                      {links.map((link) => (
                        <li key={link.label}>
                          <Link
                            href={link.href}
                            className="inline-flex min-h-12 items-center text-xs text-[var(--f-muted)] hover:text-[var(--f-fg)] transition-colors"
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

          <div className="mt-8 h-px bg-[var(--f-border)]" />

          {/* Social buttons + app links */}
          <div className="py-5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex gap-2 items-center">
              {socialLinks.map(({ icon: Icon, href, label }) => (
                <a key={label} href={href} aria-label={label} className={outlineIconButton}>
                  <Icon className="size-5 text-[var(--f-muted)]" aria-hidden="true" />
                </a>
              ))}
            </div>

            <div className="flex gap-4">
              <AppStoreButton href="#" />
              <PlayStoreButton href="#" />
            </div>
          </div>

          <div className="h-px bg-[var(--f-border)]" />

          {/* The registered address and company number used to live in the
              desktop-only brand column, so mobile never rendered them at all. */}
          <div className="py-4 text-center text-xs text-[var(--f-muted)]">
            <p className="font-mono-utility">
              &copy; 2026 Urban Assist Services Ltd. Registered in England &amp; Wales. All rights
              reserved.
            </p>
            <p className="font-mono-utility mt-1">
              128 City Road, London EC1V 2NX &middot; Company No. 14892337
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
}
