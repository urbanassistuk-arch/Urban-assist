import Link from 'next/link';
import { SUPPORT_HOURS, SUPPORT_SLA } from '@urban-assist/utils';
import { LegalPage, Section } from '../../components/legal-page';

export const metadata = {
  title: 'Accessibility Statement',
  alternates: { canonical: '/accessibility' },
  description:
    'How Urban Assist commits to WCAG 2.1 AA accessibility, known limitations, and how to get help in an alternative format.',
  openGraph: {
    title: 'Accessibility Statement — Urban Assist',
    description: 'Our commitment to WCAG 2.1 AA and how to request alternative formats.',
    url: '/accessibility',
  },
};

export default function AccessibilityStatement() {
  return (
    <LegalPage
      title="Accessibility statement"
      updated="5 September 2026"
      intro="Everyone should be able to use Urban Assist. We aim to meet WCAG 2.1 AA, test with assistive technologies where we can, and fix accessibility issues quickly when you tell us about them."
    >
      <Section title="Our commitment">
        <p>
          We aim to meet the Web Content Accessibility Guidelines (WCAG) 2.1 at level AA. That means
          perceivable, operable, understandable, and robust — text alternatives, keyboard access,
          sufficient contrast, resizable text, and compatibility with screen readers.
        </p>
      </Section>

      <Section title="What we do">
        <ul>
          <li>
            Design tokens with a minimum contrast ratio of 4.5:1 for normal text and 3:1 for large
            text; interactive targets at least 44px.
          </li>
          <li>Keyboard-navigable flows for booking, messaging, and account actions.</li>
          <li>Semantic HTML, landmarks, and ARIA where native elements need augmentation.</li>
          <li>
            Automated checks with axe on every route, in CI on every pull request; manual
            screen-reader testing is ongoing.
          </li>
          <li>
            Alternative formats on request — if you need information in large print, easy read, or
            another format, we will provide it.
          </li>
        </ul>
      </Section>

      <Section title="Compatibility">
        <p>
          The site is built to work with current versions of Chrome, Edge, Firefox, and Safari, and
          with screen readers including VoiceOver (macOS/iOS) and NVDA/JAWS (Windows). Older
          browsers may still work but are not actively tested.
        </p>
        <p>
          If you use keyboard only, you can tab through the site, open menus with Enter or Space, and
          dismiss dialogs with Escape. Focus is managed so dialogs and drawers trap correctly.
        </p>
      </Section>

      <Section title="Known limitations">
        <p>We are working on:</p>
        <ul>
          <li>Map previews — alternatives are provided as text addresses and booking details.</li>
          <li>Some third-party embeds (Stripe payment form, Google Maps) — we provide accessible
            alternatives for the booking and payment information outside the embed.</li>
        </ul>
        <p>
          If you encounter a barrier, we will fix it. A fix for a confirmed issue on a core journey
          (search, book, pay, message) is prioritised as a defect, not a feature request.
        </p>
      </Section>

      <Section title="Feedback and contact">
        <p>If you experience an accessibility issue:</p>
        <ul>
          <li>
            Email <a href="mailto:support@urbanassist.co.uk">support@urbanassist.co.uk</a> with the page
            URL, the assistive technology and browser you use, and what went wrong.
          </li>
          <li>
            {SUPPORT_SLA} Support hours are {SUPPORT_HOURS}. We will share a timeline for a fix.
          </li>
        </ul>
      </Section>

      <Section title="Enforcement">
        <p>
          Under the Equality Act 2010 we must make reasonable adjustments. If you are not satisfied
          with our response, you can contact the Equality Advisory and Support Service (EASS) or the
          Equality and Human Rights Commission (EHRC) for advice, or raise the matter under our
          complaints process via <a href="mailto:support@urbanassist.co.uk">support@urbanassist.co.uk</a>.
        </p>
      </Section>

      <Section title="Assessment and review">
        <p>
          This statement was prepared on 5 August 2026 and last reviewed on 5 September 2026. We
          assess the site against WCAG 2.1 AA on each significant release and at least annually,
          using automated testing and, as it progresses, manual assistive-technology checks.
        </p>
        <p>
          Need this statement in another format? Email{' '}
          <a href="mailto:support@urbanassist.co.uk">support@urbanassist.co.uk</a> and we will send it.
          See also our <Link href="/help">Help centre</Link>.
        </p>
      </Section>
    </LegalPage>
  );
}
