import Link from 'next/link';
import { LegalPage, Section } from '../../components/legal-page';

export const metadata = {
  title: 'Cookies Policy',
  alternates: { canonical: '/cookies' },
  description:
    'How Urban Assist uses cookies and similar technologies, what we set, why we set it, and how to manage your preferences.',
  openGraph: {
    title: 'Cookies Policy — Urban Assist',
    description: 'How Urban Assist uses cookies and similar technologies.',
    url: '/cookies',
  },
};

/**
 * PECR + UK GDPR. Today the platform sets only strictly necessary cookies
 * (auth, postcode gate, Stripe). No analytics or advertising cookies — so no
 * consent banner is required. If that changes, this page and the banner must
 * ship together and the Cookie reference must be updated in the same commit.
 *
 * This notice still requires legal review before launch.
 */
export default function CookiesPolicy() {
  return (
    <LegalPage
      title="Cookies policy"
      updated="7 September 2026"
      intro="We use cookies to keep Urban Assist working reliably. This policy explains what cookies are, which ones we use, why we use them, and how you can control them."
    >
      <Section title="What cookies are">
        <p>
          Cookies are small text files stored on your device when you visit a website. Some are set by
          us; others are set by trusted services we use to run the platform, such as our payment
          provider. You can delete or block cookies in your browser at any time — see{' '}
          <a href="#manage-cookies">how to manage cookies</a> below.
        </p>
      </Section>

      <Section title="How we categorise cookies">
        <ul>
          <li>
            <strong>Strictly necessary</strong> — required for the site to work. They keep you signed
            in and let payments complete securely. The site cannot function without them. These do not
            require consent under PECR regulation 6.
          </li>
          <li>
            <strong>Analytics</strong> — help us understand how people use the site so we can improve
            it. We do not use analytics cookies today.
          </li>
          <li>
            <strong>Advertising</strong> — used to show you relevant ads on other sites. We do not use
            advertising or cross-site tracking cookies.
          </li>
        </ul>
        <p>
          For a complete list of every cookie we set — including name, provider, purpose, and expiry —
          see our <Link href="/cookie-reference">Cookie reference</Link>.
        </p>
      </Section>

      <Section title="Cookies we set today">
        <p>
          At present we set only strictly necessary cookies (authentication and payments). Local storage
          on your device remembers your last postcode and cart selection. PECR applies to any storage
          on your device, not only cookies — both items are strictly necessary for the service you
          asked for, so the same exemption applies. See the reference for details. Because we do not
          set analytics, advertising, or other non-essential cookies, no consent banner is required. If
          we introduce them, we will show a banner first and update this policy before they are set.
        </p>
        <ul>
          <li>
            <strong>Authentication</strong> — keeps you signed in and protects your session
            after you verify your one-time code.
          </li>
          <li>
            <strong>Payments (Stripe)</strong> — fraud prevention and payment completion when you pay by
            card or another payment method. Stripe may set its own strictly necessary cookies when the payment form loads.
          </li>
        </ul>
      </Section>

      <Section title="Third-party cookies">
        <p>
          When you open a map preview, Google Maps may set cookies to display the map. When you enter
          payment details, Stripe sets cookies inside its hosted payment form. We do not control those
          cookies directly, and their own policies apply. We do not pass your name or contact details
          to these providers through cookies.
        </p>
      </Section>

      <Section title="Legal basis">
        <p>
          Strictly necessary cookies are exempt from consent under PECR regulation 6. We rely on that
          exemption for the cookies listed above. Any future analytics or advertising cookies will
          rely on your consent. We will ask for it before any such cookie is set, and you can withdraw it at
          any time.
        </p>
      </Section>

      <Section title="How long cookies last">
        <p>
          Session cookies expire when you close your browser. Persistent cookies stay for the period
          shown in the <Link href="/cookie-reference">Cookie reference</Link> — for example,
          authentication tokens last up to 7 days, functional preferences up to 6 months. You can delete
          them sooner in your browser settings.
        </p>
      </Section>

      <Section title="How to manage cookies">
        <p>Use your browser settings to block or delete cookies:</p>
        <ul>
          <li>Chrome: Settings → Privacy and security → Third-party cookies</li>
          <li>Safari: Settings → Privacy → Manage Website Data</li>
          <li>Firefox: Settings → Privacy and Security → Cookies and Site Data</li>
          <li>Edge: Settings → Cookies and site permissions → Manage and delete cookies</li>
        </ul>
        <p>
          Blocking strictly necessary cookies will prevent you from signing in, booking, or paying. If
          you do not want analytics cookies in future, you will be able to turn them off without losing
          access to the service.
        </p>
      </Section>

      <Section title="Changes to this policy">
        <p>
          We will update this page when we change how we use cookies. Where the change is significant —
          for example, adding analytics — we will tell you before the new cookies are set.
        </p>
        <p>
          Questions? Email <a href="mailto:info@urbanassist.co.uk">info@urbanassist.co.uk</a>.
        </p>
      </Section>
    </LegalPage>
  );
}
