import Link from 'next/link';
import { LegalPage, Section } from '../../components/legal-page';

export const metadata = {
  title: 'Data Processing Agreement',
  alternates: { canonical: '/dpa' },
  description:
    'Urban Assist Data Processing Agreement covering GDPR Article 28 obligations, sub-processors, and transfer safeguards.',
  openGraph: {
    title: 'Data Processing Agreement — Urban Assist',
    description: 'GDPR Article 28 Data Processing Agreement and sub-processor list.',
    url: '/dpa',
  },
};

export default function DPA() {
  return (
    <LegalPage
      title="Data Processing Agreement"
      updated="1 December 2026"
      intro="This Data Processing Agreement (DPA) forms part of our Terms of use and Privacy notice. It sets out how Urban Assist Services Ltd processes personal data on behalf of customers and professionals in line with UK GDPR Article 28."
    >
      <Section title="Who this is for">
        <p>
          This DPA applies where Urban Assist processes personal data on behalf of a business
          customer or professional acting as controller — for example, where a property manager
          books on behalf of tenants and we handle tenant contact details on their instructions, or
          where we process data for professionals under their controller directions. In those
          cases Urban Assist is the processor and the business customer / professional is the
          controller.
        </p>
        <p>
          When you book as a consumer for your own home, you are a data subject, not a controller.
          We are the controller for your account, booking, and payment data — our{' '}
          <Link href="/privacy">Privacy notice</Link> describes that relationship. This DPA does not
          grant consumers controller or audit rights. Professionals and business customers who
          receive personal data through the platform are independent controllers for the data they
          control; contact your assigned professional directly if you need to exercise rights over
          data they hold separately.
        </p>
      </Section>

      <Section title="Definitions">
        <p>
          &ldquo;Controller&rdquo;, &ldquo;processor&rdquo;, &ldquo;data subject&rdquo;,
          &ldquo;personal data&rdquo;, and &ldquo;processing&rdquo; have the meanings in the UK GDPR
          and Data Protection Act 2018. &ldquo;Standard Contractual Clauses&rdquo; means the EU SCCs
          as given effect for UK transfers by the International Data Transfer Addendum (IDTA).
        </p>
      </Section>

      <Section title="Subject matter and duration">
        <p>
          Subject matter: provision of the Urban Assist marketplace — discovery, booking, messaging,
          payment handling, and support. Duration: for as long as your account is active and for the
          retention periods in our <Link href="/privacy">Privacy notice</Link> (for example, 6 years
          for financial records after the end of the relevant tax year).
        </p>
      </Section>

      <Section title="Nature, purpose, and types of data">
        <ul>
          <li>
            <strong>Purpose:</strong> create a booking, assign a professional, take payment, exchange
            messages about the job, and resolve disputes.
          </li>
          <li>
            <strong>Data subjects:</strong> customers, professionals, and operational staff handling
            bookings.
          </li>
          <li>
            <strong>Categories of data:</strong> account details (name, email, phone), service
            addresses and derived coordinates, booking and payment records, messages, reviews, and
            device data (session token, postcode preference, and push token only if enabled).
          </li>
          <li>
            <strong>Special category data:</strong> not required for standard bookings — do not
            include health, medical, or other special category details in booking notes or messages.
            Where customers voluntarily provide dietary or allergy requirements on bespoke Chef on
            Demand bookings (UK GDPR Article 9 health-adjacent information), those details are kept
            restricted to booking handling and are never forwarded to external AI triage processors
            without explicit DPA acknowledgement.
          </li>
        </ul>
      </Section>

      <Section title="Our obligations as processor">
        <ul>
          <li>Process personal data only on documented instructions from you, unless required by law.</li>
          <li>Ensure staff who access data are bound by confidentiality.</li>
          <li>
            Implement appropriate technical and organisational measures — encryption in transit and at
            rest, granular access controls at the database level, least-privilege access, logging, and backups — see our{' '}
            <Link href="/security">Security policy</Link>.
          </li>
          <li>Assist you with data subject requests where we hold data on your behalf.</li>
          <li>
            Notify you without undue delay after becoming aware of a personal data breach, with the
            information required by Article 33(3) as it becomes available.
          </li>
          <li>
            On termination, delete or return personal data at your choice, except where retention is
            required by law (for example, tax records retained without contact details attached).
          </li>
          <li>Make available information necessary to demonstrate compliance and allow for audits.</li>
        </ul>
      </Section>

      <Section title="Sub-processors">
        <p>We use the following sub-processors. A sub-processor processes only what it needs:</p>
        <div className="-mx-5 overflow-x-auto px-5 sm:mx-0 sm:px-0">
          <table className="w-full min-w-[640px] text-left text-sm leading-6">
            <thead>
              <tr className="border-b border-hairline text-xs font-semibold uppercase tracking-wider text-muted">
                <th className="pb-3 pr-4 font-semibold">Provider</th>
                <th className="pb-3 pr-4 font-semibold">Role</th>
                <th className="pb-3 pr-4 font-semibold">Data shared</th>
                <th className="pb-3 font-semibold">Location</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline text-charcoal">
              <tr>
                <td className="py-3 pr-4 font-medium">Supabase</td>
                <td className="py-3 pr-4">Database and authentication</td>
                <td className="py-3 pr-4">Account, bookings, messages, reviews</td>
                <td className="py-3">UK / EEA</td>
              </tr>
              <tr>
                <td className="py-3 pr-4 font-medium">Twilio</td>
                <td className="py-3 pr-4">SMS delivery and masked voice bridging</td>
                <td className="py-3 pr-4">Phone numbers, delivery and call metadata</td>
                <td className="py-3">US / EEA (SCCs + IDTA)</td>
              </tr>
              <tr>
                <td className="py-3 pr-4 font-medium">Resend</td>
                <td className="py-3 pr-4">Transactional email delivery</td>
                <td className="py-3 pr-4">Recipient email address, booking/support email content</td>
                <td className="py-3">US / EEA (SCCs + IDTA)</td>
              </tr>
              <tr>
                <td className="py-3 pr-4 font-medium">Upstash Redis</td>
                <td className="py-3 pr-4">Rate limiting and ephemeral matching cache</td>
                <td className="py-3 pr-4">Rate-limit identifiers (user ID / IP hash), cached postcode and short-lived matching state</td>
                <td className="py-3">EEA / US (SCCs + IDTA)</td>
              </tr>
              <tr>
                <td className="py-3 pr-4 font-medium">Stripe</td>
                <td className="py-3 pr-4">Payment processing (controller of card data)</td>
                <td className="py-3 pr-4">Payment reference, amount — card details go directly to Stripe</td>
                <td className="py-3">US / EEA (SCCs + IDTA)</td>
              </tr>
              <tr>
                <td className="py-3 pr-4 font-medium">Google Firebase</td>
                <td className="py-3 pr-4">Push delivery and chat storage</td>
                <td className="py-3 pr-4">Push token, booking reference, chat message content</td>
                <td className="py-3">US (SCCs + IDTA)</td>
              </tr>
              <tr>
                <td className="py-3 pr-4 font-medium">Sentry</td>
                <td className="py-3 pr-4">Error monitoring</td>
                <td className="py-3 pr-4">Scrubbed error reports, device metadata</td>
                <td className="py-3">US / EU (SCCs + IDTA)</td>
              </tr>
              <tr>
                <td className="py-3 pr-4 font-medium">Vercel</td>
                <td className="py-3 pr-4">Hosting</td>
                <td className="py-3 pr-4">IP address, request logs</td>
                <td className="py-3">US / EU (SCCs + IDTA)</td>
              </tr>
              <tr>
                <td className="py-3 pr-4 font-medium">Postcodes.io / getAddress.io</td>
                <td className="py-3 pr-4">Address lookup</td>
                <td className="py-3 pr-4">Postcode only</td>
                <td className="py-3">UK</td>
              </tr>
              <tr>
                <td className="py-3 pr-4 font-medium">Google Maps</td>
                <td className="py-3 pr-4">Map previews</td>
                <td className="py-3 pr-4">Service address when you open a booking</td>
                <td className="py-3">US (SCCs + IDTA)</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="mt-3">
          We will inform you before adding a new sub-processor and give you an opportunity to object on
          reasonable grounds related to data protection.
        </p>
      </Section>

      <Section title="International transfers">
        <p>
          Data is stored in the UK or the European Economic Area. Where a sub-processor transfers data
          outside the UK, the transfer relies on UK adequacy regulations or the IDTA to the EU SCCs. A
          copy of the relevant safeguards can be made available on request.
        </p>
      </Section>

      <Section title="Data subject rights and assistance">
        <p>
          Consumers can download their data and delete their account from{' '}
          <Link href="/account">account settings</Link>. For any other request, email{' '}
          <a href="mailto:info@urbanassist.co.uk">info@urbanassist.co.uk</a>.
        </p>
        <p>
          Where you are the controller under this DPA and need our help to respond to a data subject
          request, we will assist taking into account the nature of the processing.
        </p>
      </Section>

      <Section title="Audit rights">
        <p>
          Where you are the controller under this DPA, on reasonable notice we will make available
          the information necessary to demonstrate compliance with Article 28, and allow for and
          contribute to audits, including inspections where required. Audits are to be conducted
          during business hours, with minimal disruption, and under confidentiality.
        </p>
      </Section>

      <Section title="Liability and precedence">
        <p>
          Liability under this DPA follows our <Link href="/terms">Terms of use</Link>{' '}
          &ldquo;Our responsibility to you&rdquo;. In case of conflict between this DPA and the Privacy
          notice on processing roles, this DPA prevails for processor activity.
        </p>
      </Section>

      <Section title="Contact and acceptance">
        <p>
          Urban Assist Services Ltd, 128 City Road, London EC1V 2NX —{' '}
          <a href="mailto:info@urbanassist.co.uk">info@urbanassist.co.uk</a>. For providers,
          acceptance of this DPA is included in platform onboarding. A signed PDF is available on
          request.
        </p>
        <p>
          This page is a public summary. The binding DPA for enterprise or public-sector customers
          may be executed as a separate annex.
        </p>
      </Section>
    </LegalPage>
  );
}
