import Link from 'next/link';
import { LegalPage, Section } from '../../components/legal-page';

export const metadata = {
  title: 'Disclaimer',
  alternates: { canonical: '/disclaimer' },
  description:
    'Important disclaimers about information accuracy, availability, and the limits of our responsibility.',
  openGraph: {
    title: 'Disclaimer — Urban Assist',
    description: 'Disclaimers about information accuracy and limits of responsibility.',
    url: '/disclaimer',
  },
};

export default function Disclaimer() {
  return (
    <LegalPage
      title="Disclaimer"
      updated="5 August 2026"
      intro="We work hard to keep Urban Assist accurate and reliable, but no platform can guarantee perfection. This page sets out the limits of what we promise, what we are responsible for, and what we are not."
    >
      <Section title="Information on the site">
        <p>
          We keep service descriptions, prices, availability, and professional profiles up to date, but
          errors can occur. The price shown is the total you pay — no booking fee is added unless we
          disclose it as a separate line in the price breakdown. Catalogue prices are stored net;
          the checkout total is what you are charged. For VAT on the work itself, your contract is with
          the professional — see <Link href="/terms">Terms</Link> &ldquo;Prices and payment&rdquo;.
          Catalogue pricing, area adjustments, and two-hour arrival windows are platform availability,
          not a live view of a single professional&apos;s diary. Where we discover a material error
          after you book, we will tell you and you can cancel for a full refund.
        </p>
      </Section>

      <Section title="We connect you with independent professionals">
        <p>
          Professionals on Urban Assist are independent businesses, not our employees. They are
          responsible for the quality, safety, and legality of the work they carry out. Your contract
          for the work itself is with the professional; your contract with us is for the platform and
          payment handling — see <Link href="/terms">Terms of use</Link> &ldquo;Who you are contracting
          with&rdquo;.
        </p>
        <p>
          We vet professionals and monitor standards, but we do not supervise each job. A profile, a
          rating, or a booking confirmation is not a guarantee of outcome.
        </p>
      </Section>

      <Section title="No professional advice">
        <p>
          Content on the site — including help articles, FAQs, and chat — is general information, not
          professional advice. For regulated work (for example, electrical, gas, or structural
          matters), the on-site professional&apos;s judgement and any required certifications prevail.
          If you are unsure whether a job needs a qualified or certified professional, ask before
          booking.
        </p>
      </Section>

      <Section title="Availability and interruptions">
        <p>
          We aim for high availability, but we do not guarantee that the site will always be
          uninterrupted or error-free. Maintenance, third-party outages (for example, Supabase, Stripe,
          or Firebase), or events beyond our control can temporarily affect access, messaging, or
          booking. Where a booking is affected, we will update you in the app and by email.
        </p>
      </Section>

      <Section title="External links and user content">
        <p>
          Links to third-party sites and content posted by users (including reviews and messages) are
          provided for convenience. We do not endorse them and we are not responsible for their
          accuracy or availability. Reviews are the author&apos;s own views; we remove those that breach
          our <Link href="/acceptable-use">Acceptable Use Policy</Link> or{' '}
          <Link href="/community">Community Guidelines</Link> but we do not edit reviews to improve a
          rating.
        </p>
      </Section>

      <Section title="Our responsibility to you">
        <p>
          This disclaimer does not limit our responsibility where it would be unlawful to do so. We do
          not exclude or limit liability for death or personal injury caused by our negligence, for
          fraud, or for any other matter that cannot be excluded under English law.
        </p>
        <p>
          Subject to that, we are responsible for loss you suffer that is a foreseeable result of us
          breaking our terms or failing to use reasonable care and skill. We are not responsible for
          loss that was not foreseeable, for indirect or consequential loss, or for loss caused by a
          professional&apos;s failure where the contract for the work is between you and the
          professional. Our Terms section &ldquo;Our responsibility to you&rdquo; states the same
          position in full.
        </p>
      </Section>

      <Section title="If you rely on this information">
        <p>
          Use the site and the services booked through it at your own judgement. If you notice an error
          or something that does not look right, email{' '}
          <a href="mailto:support@urbanassist.co.uk">support@urbanassist.co.uk</a> so we can fix it.
          Your statutory rights are not affected by anything on this page.
        </p>
      </Section>
    </LegalPage>
  );
}
