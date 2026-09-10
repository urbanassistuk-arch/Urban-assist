import Link from 'next/link';
import { LegalPage, Section } from '../../components/legal-page';

export const metadata = {
  title: 'Cookie Reference',
  alternates: { canonical: '/cookie-reference' },
  description:
    'Technical inventory of every cookie Urban Assist sets: name, provider, purpose, type, and expiry.',
  openGraph: {
    title: 'Cookie Reference — Urban Assist',
    description: 'Technical inventory of every cookie Urban Assist sets.',
    url: '/cookie-reference',
  },
};

export default function CookieReference() {
  return (
    <LegalPage
      title="Cookie reference"
      updated="7 September 2026"
      intro="A technical inventory of every cookie Urban Assist sets today. Pair this with our Cookies Policy for the plain-English explanation and your management options."
    >
      <Section title="About this table">
        <p>
          This reference lists each cookie by name, who sets it, what it does, how long it lasts, and
          its category under PECR. If a cookie is not listed here, we do not set it. We update this
          table before any new cookie goes live — check the last updated date above.
        </p>
        <p>
          Need the overview first? Read the <Link href="/cookies">Cookies policy</Link>.
        </p>
      </Section>

      <Section title="Strictly necessary">
        <p>Required for the site to work. Block these and you cannot sign in, book, or pay.</p>
        <div className="-mx-5 overflow-x-auto px-5 sm:mx-0 sm:px-0">
          <table className="w-full min-w-[640px] text-left text-sm leading-6">
            <thead>
              <tr className="border-b border-hairline text-xs font-semibold uppercase tracking-wider text-muted">
                <th className="pb-3 pr-4 font-semibold">Name</th>
                <th className="pb-3 pr-4 font-semibold">Provider</th>
                <th className="pb-3 pr-4 font-semibold">Purpose</th>
                <th className="pb-3 pr-4 font-semibold">Type</th>
                <th className="pb-3 font-semibold">Expiry</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline text-charcoal">
              <tr>
                <td className="py-3 pr-4 font-mono text-body-sm">sb-customer-auth</td>
                <td className="py-3 pr-4">Supabase</td>
                <td className="py-3 pr-4">Keeps you signed in (authentication session token)</td>
                <td className="py-3 pr-4">Secure, SameSite=Lax (may be split into .0 / .1)</td>
                <td className="py-3">Session / 60 minutes (refresh 7 days)</td>
              </tr>
              <tr>
                <td className="py-3 pr-4 font-mono text-body-sm">__stripe_mid</td>
                <td className="py-3 pr-4">Stripe</td>
                <td className="py-3 pr-4">Fraud prevention for card payments</td>
                <td className="py-3 pr-4">Secure, SameSite=None</td>
                <td className="py-3">1 year</td>
              </tr>
              <tr>
                <td className="py-3 pr-4 font-mono text-body-sm">__stripe_sid</td>
                <td className="py-3 pr-4">Stripe</td>
                <td className="py-3 pr-4">Completes the payment session</td>
                <td className="py-3 pr-4">Secure</td>
                <td className="py-3">30 minutes</td>
              </tr>
            </tbody>
          </table>
        </div>
      </Section>

      <Section title="Local storage (not cookies)">
        <p>
          These are not cookies and are not sent to our servers automatically. They stay on your
          device only.
        </p>
        <div className="-mx-5 overflow-x-auto px-5 sm:mx-0 sm:px-0">
          <table className="w-full min-w-[640px] text-left text-sm leading-6">
            <thead>
              <tr className="border-b border-hairline text-xs font-semibold uppercase tracking-wider text-muted">
                <th className="pb-3 pr-4 font-semibold">Name</th>
                <th className="pb-3 pr-4 font-semibold">Provider</th>
                <th className="pb-3 pr-4 font-semibold">Purpose</th>
                <th className="pb-3 pr-4 font-semibold">Type</th>
                <th className="pb-3 font-semibold">Expiry</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline text-charcoal">
              <tr>
                <td className="py-3 pr-4 font-mono text-body-sm">ua_location</td>
                <td className="py-3 pr-4">Urban Assist</td>
                <td className="py-3 pr-4">Remembers the postcode you last searched</td>
                <td className="py-3 pr-4">localStorage</td>
                <td className="py-3">6 months</td>
              </tr>
              <tr>
                <td className="py-3 pr-4 font-mono text-body-sm">ua_cart_v5</td>
                <td className="py-3 pr-4">Urban Assist</td>
                <td className="py-3 pr-4">Remembers your cart selection</td>
                <td className="py-3 pr-4">localStorage</td>
                <td className="py-3">Until checkout or cleared</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-sm text-muted">
          Push notification tokens are stored server-side in our database when you enable
          notifications — not as a cookie or localStorage item on this domain.
        </p>
      </Section>

      <Section title="Third-party cookies we do not control">
        <p>
          When you open a map preview, Google Maps may set cookies to render the map. When you enter
          card details, Stripe may set additional device cookies inside its hosted form. Those cookies
          are covered by Google&apos;s and Stripe&apos;s own policies. We do not set advertising or
          cross-site tracking cookies.
        </p>
      </Section>

      <Section title="Analytics and advertising">
        <p>
          <strong>We do not set analytics or advertising cookies today.</strong> Our product
          analytics — Vercel Web Analytics — is cookieless: it sets no cookie, stores no
          persistent identifier, and performs no cross-site tracking. It sits alongside the
          strictly-necessary cookies above as a strictly-necessary, cookieless sibling. If we
          introduce a cookie-setting tag (for example GA or a Meta pixel), it will appear here
          first, with a new category, purpose, and expiry — and a consent banner will be shown
          before it is set.
        </p>
      </Section>

      <Section title="Manage your preferences">
        <p>
          Block or delete cookies in your browser settings. See{' '}
          <Link href="/cookies">how to manage cookies</Link> for step-by-step instructions. Blocking
          strictly necessary cookies will prevent sign-in, booking, and payment.
        </p>
        <p>
          Questions about a specific cookie? Email{' '}
          <a href="mailto:support@urbanassist.co.uk">support@urbanassist.co.uk</a>.
        </p>
      </Section>
    </LegalPage>
  );
}
