import Link from 'next/link';
import { LegalPage, Section } from '../../components/legal-page';

export const metadata = {
  title: 'Security Policy',
  alternates: { canonical: '/security' },
  description:
    'How Urban Assist keeps your data and payments secure, and how we respond to incidents.',
  openGraph: {
    title: 'Security Policy — Urban Assist',
    description: 'How we keep your data and payments secure.',
    url: '/security',
  },
};

export default function SecurityPolicy() {
  return (
    <LegalPage
      title="Security policy"
      updated="5 August 2026"
      intro="We run Urban Assist as a marketplace that handles your identity, home address, and payments. This policy explains the measures we take to keep those things safe and what happens if something goes wrong."
    >
      <Section title="How we protect your data">
        <ul>
          <li>
            <strong>Encryption in transit and at rest</strong> — all traffic is over TLS (HTTPS);
            databases are encrypted at rest on Supabase.
          </li>
          <li>
            <strong>Authentication without passwords</strong> — sign-in is by one-time code, so we do
            not store passwords that could be reused elsewhere.
          </li>
          <li>
            <strong>Least privilege and Row Level Security</strong> — access to bookings, messages,
            and payments is scoped to the signed-in account and enforced by Row Level Security at
            the database. We continuously review policies as new tables and views are added.
          </li>
          <li>
            <strong>Isolated execution</strong> — payment handling is isolated from general application
            code; card details go directly to Stripe and never reach our servers.
          </li>
          <li>
            <strong>Logging and monitoring</strong> — access and booking events are logged so we can
            detect and investigate anomalous activity, including error monitoring via Sentry.
          </li>
          <li>
            <strong>Backups</strong> — automated database backups support recovery in a disaster. We
            test restores periodically; no backup strategy can guarantee zero data loss in every
            scenario.
          </li>
        </ul>
      </Section>

      <Section title="Payments">
        <p>
          Card payments are processed by Stripe. Card numbers, expiry dates, and CVCs are entered into
          Stripe&apos;s hosted form and are not stored on Urban Assist servers. We store only the
          payment reference, amount, and status needed to receipt and support your booking.
        </p>
        <p>
          We do not ask for payment details by message, email, or phone. If someone does, stop and
          contact <a href="mailto:support@urbanassist.co.uk">support@urbanassist.co.uk</a>.
        </p>
      </Section>

      <Section title="What we ask of you">
        <ul>
          <li>Keep your contact details accurate and the property available at the agreed time.</li>
          <li>Do not share verification codes or give others access to your account.</li>
          <li>Keep arrangements and payments on the platform — off-platform work removes protection for both sides.</li>
          <li>Tell us promptly if you suspect unauthorised access to your account.</li>
        </ul>
      </Section>

      <Section title="Our people and suppliers">
        <p>
          Staff access to personal data is restricted to those who need it for their role, and is
          conditioned on confidentiality. Our sub-processors are listed in the{' '}
          <Link href="/dpa">Data processing agreement</Link>: Supabase (database and auth), Twilio
          (SMS via Supabase Auth), Stripe (payments), Google Firebase / Firestore (push and chat
          messages), Sentry (error monitoring), Vercel (hosting), Postcodes.io/getAddress.io
          (address lookup), and Google Maps (map previews). Chat messages are stored in Firestore
          in the US.
        </p>
      </Section>

      <Section title="Vulnerability reporting">
        <p>
          If you discover a security vulnerability, tell us privately so we can fix it before it is
          abused. See our <Link href="/responsible-disclosure">Responsible disclosure</Link> page for
          how to report, what to include, and our safe-harbour promise. Do not use vulnerability
          reports to access or exfiltrate data.
        </p>
      </Section>

      <Section title="Incident and breach response">
        <p>When we become aware of an incident that affects your data or payments:</p>
        <ul>
          <li>We contain and assess the incident and work to restore service.</li>
          <li>
            Where the incident is a personal data breach, we assess the risk to individuals and notify
            the ICO within 72 hours where required by UK GDPR. If the risk is high, we inform affected
            users directly and without undue delay.
          </li>
          <li>We review the cause and apply fixes to prevent recurrence.</li>
          <li>We keep a record of the breach as required by law.</li>
        </ul>
      </Section>

      <Section title="Updates to this policy">
        <p>
          We review this policy on each significant platform change and at least annually. Changes are
          published here; where a change affects how we handle security-relevant behaviour, we will tell
          you before it takes effect.
        </p>
        <p>
          Questions? Email <a href="mailto:support@urbanassist.co.uk">support@urbanassist.co.uk</a>.
          For personal data matters, see our <Link href="/privacy">Privacy notice</Link>.
        </p>
      </Section>
    </LegalPage>
  );
}
