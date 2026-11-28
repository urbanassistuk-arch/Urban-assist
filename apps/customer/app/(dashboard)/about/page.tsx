import * as React from 'react';
import Link from 'next/link';
import { Card, Button } from '@urban-assist/ui';
import { formatOperatingCityList } from '@urban-assist/utils';
import { ArrowLeft, ShieldCheck, BadgePoundSterling, MapPin, Briefcase } from 'lucide-react';

const ACTIVE_CITIES = formatOperatingCityList();

// Honest-V1: the page deliberately promises the model (vetting, fixed prices,
// where we actually operate) rather than the job/rating/city counts it used to
// claim, so the description promises the same and nothing more.
export const metadata = {
  title: 'About Us',
  description:
    'How Urban Assist works: ID-checked, vetted professionals and fixed prices agreed upfront, for homes across London and the South East.',
  alternates: { canonical: '/about' },
  openGraph: {
    title: 'About Urban Assist — Vetted Professionals, Fixed Prices',
    description:
      'ID-checked, vetted professionals and fixed upfront prices for homes across London and the South East.',
    url: '/about',
  },
};

/*
  Marine → Ink, not Ember → Marine. The old gradient ran across two hues whose
  text requirements are opposites, so no single foreground worked along its
  length. Both ends are dark now, so one light foreground holds the whole run.

  Honest-V1 rewrite: the previous version claimed 50,000+ jobs, a 4.8 average,
  10+ cities, 5k+ providers and "millions of households" — none of which is
  true, on the page every trust CTA on the site links to. What we can promise
  is the model itself: vetting, fixed prices, and where we actually operate.
*/
const AboutHero = () => (
  <div className="relative w-full h-48 md:h-60 rounded-2xl bg-gradient-to-br from-brand to-ink overflow-hidden flex items-center justify-center p-6 text-center border border-hairline/30 shadow-hero">
    <div className="space-y-2.5 z-10">
      <span className="font-mono-utility text-caption font-bold text-accent-deep bg-bg px-3 py-1 rounded-full uppercase tracking-wider">
        About Us
      </span>
      {/* Visual headline only — the page's h1 is "Our Company" in the header. */}
      <p className="font-display text-2xl md:text-3xl font-extrabold text-white">
        We make home care effortless.
      </p>
      <p className="text-xs text-white/80 max-w-sm mx-auto leading-relaxed">
        Vetted, reliable local professionals for homes across London and the South East.
      </p>
    </div>
    {/* Decorative blur rings */}
    <div className="absolute -top-10 -left-10 h-32 w-32 rounded-full bg-accent/30 blur-2xl" />
    <div className="absolute -bottom-10 -right-10 h-40 w-40 rounded-full bg-accent/15 blur-2xl" />
  </div>
);

export default function AboutPage() {
  return (
    <div className="space-y-6 py-2">
      {/* Header */}
      <header className="flex items-center justify-between">
        <Link href="/" className="tap flex items-center gap-1 text-sm font-bold text-muted hover:text-ink">
          <ArrowLeft className="h-4 w-4" /> Back
        </Link>
        <h1 className="font-display text-base font-bold text-ink">Our company</h1>
        <div className="w-10" /> {/* Spacer */}
      </header>

      {/* Hero Image / Banner */}
      <AboutHero />

      {/* Mission Section */}
      <section className="space-y-2.5">
        <h2 className="font-display text-xs font-bold text-muted uppercase tracking-wider pl-0.5">Our mission</h2>
        <Card className="border border-hairline bg-white p-5 rounded-xl shadow-card">
          <p className="font-display text-base font-bold text-ink leading-snug">
            To bring reliable, vetted home services to homes across London and the South East.
          </p>
          <p className="text-xs text-muted mt-2 leading-relaxed">
            You book a fixed-price time window; we match you with an ID-checked, vetted professional.
            No phone-tag, no callout surprises, and a real person accountable for every job.
          </p>
        </Card>
      </section>

      {/* The promise: verifiable commitments, not invented metrics. */}
      <section className="space-y-3">
        <h2 className="font-display text-xs font-bold text-muted uppercase tracking-wider pl-0.5">Our promise</h2>
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-3 lg:gap-4">
          <Card className="border border-hairline bg-white p-5 rounded-xl shadow-card flex items-start gap-3">
            <ShieldCheck className="h-5 w-5 shrink-0 text-accent-deep" aria-hidden="true" />
            <div>
              <div className="font-display text-sm font-extrabold text-ink">Every pro is vetted</div>
              <p className="text-xs text-muted mt-1 leading-relaxed">
                Identity and partner details reviewed before their first job — no exceptions.
              </p>
            </div>
          </Card>

          <Card className="border border-hairline bg-white p-5 rounded-xl shadow-card flex items-start gap-3">
            <BadgePoundSterling className="h-5 w-5 shrink-0 text-accent-deep" aria-hidden="true" />
            <div>
              <div className="font-display text-sm font-extrabold text-ink">The price is the price</div>
              <p className="text-xs text-muted mt-1 leading-relaxed">
                The price shown is the total you pay — shown in full before you book. No hidden fees on top.
              </p>
            </div>
          </Card>

          <Card className="border border-hairline bg-white p-5 rounded-xl shadow-card flex items-start gap-3">
            <MapPin className="h-5 w-5 shrink-0 text-accent-deep" aria-hidden="true" />
            <div>
              <div className="font-display text-sm font-extrabold text-ink">London &amp; the South East</div>
              <p className="text-xs text-muted mt-1 leading-relaxed">
                Operating across {ACTIVE_CITIES}. We&rsquo;d rather cover our areas properly than promise the map.
              </p>
            </div>
          </Card>
        </div>
      </section>

      {/* Join Our Mission Section */}
      <section className="space-y-2.5 pb-8">
        <h2 className="font-display text-xs font-bold text-muted uppercase tracking-wider pl-0.5">Join our mission</h2>
        <Card className="border border-hairline bg-white p-5 rounded-xl shadow-card flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-accent/10 text-accent-deep-hover shrink-0">
              <Briefcase className="h-5 w-5" />
            </span>
            <div>
              <div className="font-bold text-sm text-ink">
                <span className="lg:hidden">We're hiring!</span>
                <span className="hidden lg:inline">Join our mission</span>
              </div>
              <p className="text-xs text-muted mt-0.5">
                <span className="lg:hidden">Join our small team based in London.</span>
                <span className="hidden lg:inline">We are always looking for top talent.</span>
              </p>
            </div>
          </div>
          {/* No careers page exists, so the old button dead-ended on /coming-soon.
              Email is the one route that reaches a person. */}
          <a href="mailto:info@urbanassist.co.uk" className="w-full md:w-auto">
            <Button className="w-full">Email info@urbanassist.co.uk</Button>
          </a>
        </Card>
        <p className="pl-0.5 text-caption text-muted">
          Icons:{' '}
          <a
            href="https://github.com/Arcticons-Team/Arcticons"
            target="_blank"
            rel="noopener noreferrer"
            className="underline hover:text-ink"
          >
            Arcticons
          </a>
          , CC BY-SA 4.0.
        </p>
      </section>
    </div>
  );
}
