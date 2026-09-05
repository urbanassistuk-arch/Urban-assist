import Link from 'next/link';
import { LegalPage, Section } from '../../components/legal-page';

export const metadata = {
  title: 'Community Guidelines',
  alternates: { canonical: '/community' },
  description:
    'How to participate in the Urban Assist community — chat, reviews, and profiles — with respect and fairness.',
  openGraph: {
    title: 'Community Guidelines — Urban Assist',
    description: 'How to participate on Urban Assist — chat, reviews, and profiles.',
    url: '/community',
  },
};

export default function CommunityGuidelines() {
  return (
    <LegalPage
      title="Community guidelines"
      updated="5 August 2026"
      intro="Urban Assist is built on trust between customers, professionals, and our team. Reviews, messages, and profiles are community spaces — this guide explains how to use them so everyone benefits."
    >
      <Section title="The basics">
        <ul>
          <li>Be respectful. No abuse, harassment, or discrimination.</li>
          <li>Be honest. Only share what you know to be true about a booking that took place.</li>
          <li>Stay on topic — use messages to arrange and complete the booked service.</li>
          <li>Keep it on the platform. Off-platform solicitation removes payment protection and dispute handling.</li>
        </ul>
      </Section>

      <Section title="Messages">
        <p>
          In-app messages are for the job — confirming access, sharing arrival details, and discussing
          the work. They are not for marketing, unrelated solicitation, or sharing personal data of
          third parties.
        </p>
        <ul>
          <li>Do not ask for or share card, bank, or government-ID details in chat. Payments are handled securely through the platform.</li>
          <li>Do not send spam, bulk messages, or repeated contact after being asked to stop.</li>
          <li>Keep language professional even when something has gone wrong — we are here to help.</li>
        </ul>
        <p>
          Messages are stored as part of the booking record and may be reviewed when resolving a
          dispute, subject to our <Link href="/privacy">Privacy notice</Link>.
        </p>
      </Section>

      <Section title="Reviews">
        <p>
          Reviews help the next customer decide and help professionals build their reputation. A good
          review is specific, fair, and about the service you received.
        </p>
        <ul>
          <li>Only review bookings you participated in.</li>
          <li>Focus on the work — quality, punctuality, communication, and cleanliness.</li>
          <li>Do not include personal data such as addresses, phone numbers, or payment details.</li>
          <li>Do not offer or accept rewards for reviews, and do not post fake or edited reviews.</li>
          <li>Do not use reviews to harass, dox, or discriminate.</li>
        </ul>
        <p>
          We remove reviews that are abusive, identify third parties, are not about a booking that took
          place, or breach our <Link href="/acceptable-use">Acceptable use policy</Link>. We do not
          edit reviews to improve a rating.
        </p>
      </Section>

      <Section title="Profiles and listings">
        <ul>
          <li>Use your real name and an accurate description of what you offer.</li>
          <li>Do not impersonate another person or business.</li>
          <li>Do not post misleading prices, availability, or qualifications.</li>
          <li>Keep profile photos appropriate and relevant to the service.</li>
        </ul>
      </Section>

      <Section title="What is not allowed">
        <ul>
          <li>Hate speech, slurs, or encouragement of harm.</li>
          <li>Sexual content, nudity, or harassment.</li>
          <li>Scraping, bulk collection, or automated posting.</li>
          <li>Off-platform solicitation to avoid fees — see Terms &ldquo;Using the platform responsibly&rdquo;.</li>
          <li>Posting another person&apos;s private information without consent.</li>
          <li>Attempts to manipulate ratings, rankings, or discovery.</li>
        </ul>
      </Section>

      <Section title="Moderation and enforcement">
        <p>
          We moderate content reported to us and content we discover proactively. Depending on severity
          and history, we may:
        </p>
        <ul>
          <li>Remove offending content and issue a warning.</li>
          <li>Temporarily restrict messaging or booking.</li>
          <li>Suspend or close the account for repeated or serious breaches.</li>
        </ul>
        <p>
          Where we take action we will tell you why. You can appeal within 14 days by emailing{' '}
          <a href="mailto:support@urbanassist.co.uk">support@urbanassist.co.uk</a> with the booking or
          review reference and why you think the decision was wrong. Appeals are reviewed by someone
          not involved in the original decision.
        </p>
      </Section>

      <Section title="Report a concern">
        <p>
          See something that breaches this guide? Report it from the booking, message, or review screen,
          or email <a href="mailto:support@urbanassist.co.uk">support@urbanassist.co.uk</a> with the
          reference and a brief description. We treat reports in confidence and will tell you the
          outcome where appropriate.
        </p>
        <p>
          For security vulnerabilities, use our{' '}
          <Link href="/responsible-disclosure">Responsible disclosure</Link> process instead.
        </p>
      </Section>

      <Section title="Changes">
        <p>
          We may update this guide as the community and product evolve. The version in force is the one
          published here. Where a change is significant we will tell you beforehand.
        </p>
      </Section>
    </LegalPage>
  );
}
