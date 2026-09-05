import Link from 'next/link';
import { LegalPage, Section } from '../../components/legal-page';

export const metadata = {
  title: 'Acceptable Use Policy',
  alternates: { canonical: '/acceptable-use' },
  description:
    'How to use Urban Assist responsibly — what is allowed, what is not, and what happens if you break the rules.',
  openGraph: {
    title: 'Acceptable Use Policy — Urban Assist',
    description: 'What is allowed on Urban Assist and what is not.',
    url: '/acceptable-use',
  },
};

export default function AcceptableUse() {
  return (
    <LegalPage
      title="Acceptable use policy"
      updated="5 August 2026"
      intro="This policy sets out how to use Urban Assist responsibly. Follow it and everyone benefits — customers get reliable service, professionals get respectful work, and the platform stays safe and fair."
    >
      <Section title="Be a good user">
        <ul>
          <li>Give accurate name, contact details, and service address, and make the property available at the agreed time.</li>
          <li>Treat professionals and customers with respect. Abuse or harassment ends the booking.</li>
          <li>Keep arrangements on the platform — taking a job off-platform removes payment protection and dispute handling.</li>
          <li>Leave honest, accurate reviews about bookings that actually took place.</li>
          <li>Keep your account secure and do not share access.</li>
        </ul>
      </Section>

      <Section title="Do not misuse the service">
        <p>You must not:</p>
        <ul>
          <li>
            Use the platform to scrape, copy, or harvest data — including profiles, prices, or images —
            by automated means.
          </li>
          <li>Attempt to interfere with, disrupt, or reverse engineer the service or its security.</li>
          <li>Create fake bookings, false reviews, or misleading profiles.</li>
          <li>Post content that is unlawful, discriminatory, harassing, or harmful.</li>
          <li>Share personal data of third parties in booking notes, messages, or reviews.</li>
          <li>
            Solicit professionals or customers to work outside Urban Assist to avoid fees or oversight.
          </li>
          <li>Use the platform for any unlawful purpose or to market unrelated services.</li>
        </ul>
      </Section>

      <Section title="Messages and reviews">
        <p>
          Messages between customers and professionals are for arranging and completing the booked
          service. Reviews stay yours; by posting one you allow us to display it on the
          professional&apos;s profile. We remove reviews that:
        </p>
        <ul>
          <li>Are abusive or identify third parties.</li>
          <li>Are not about a booking that took place.</li>
          <li>Disclose contact details, addresses, or payment information.</li>
          <li>Are incentivised, fake, or posted by someone with a conflict of interest.</li>
        </ul>
        <p>
          We do not edit reviews to improve a rating. See also our{' '}
          <Link href="/community">Community guidelines</Link>.
        </p>
      </Section>

      <Section title="Automated use and scraping">
        <p>
          Do not use bots, scrapers, or other automated tools to access or collect data from the
          platform without our prior written consent. Rate limits and bot protections are enforced
          technically; attempting to bypass them breaches this policy.
        </p>
      </Section>

      <Section title="What happens if you break this policy">
        <p>We enforce this policy proportionately:</p>
        <ul>
          <li>We may remove offending content and issue a warning.</li>
          <li>We may temporarily suspend messaging or booking for the account.</li>
          <li>For repeated or serious breaches we may suspend or close the account.</li>
        </ul>
        <p>
          Where we take action we will tell you why and, where appropriate, how to put it right. You
          can appeal by emailing{' '}
          <a href="mailto:support@urbanassist.co.uk">support@urbanassist.co.uk</a> within 14 days.
          This is without prejudice to any legal rights either party may have.
        </p>
      </Section>

      <Section title="Report misuse">
        <p>
          If you see misuse — abuse, fake reviews, scraping, or off-platform solicitation — report it
          from the booking or profile screen, or email{' '}
          <a href="mailto:support@urbanassist.co.uk">support@urbanassist.co.uk</a> with the booking
          reference and a brief description. We treat reports in confidence.
        </p>
        <p>
          For security issues, see our{' '}
          <Link href="/responsible-disclosure">Responsible disclosure</Link> page instead.
        </p>
      </Section>
    </LegalPage>
  );
}
