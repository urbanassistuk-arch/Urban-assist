import Link from 'next/link';
import { SUPPORT_SLA } from '@urban-assist/utils';
import { LegalPage, Section } from '../../components/legal-page';

export const metadata = {
  title: 'Responsible Disclosure',
  alternates: { canonical: '/responsible-disclosure' },
  description:
    'How to report a security vulnerability to Urban Assist and what to expect in return.',
  openGraph: {
    title: 'Responsible Disclosure — Urban Assist',
    description: 'Report a security vulnerability and track our response.',
    url: '/responsible-disclosure',
  },
};

export default function ResponsibleDisclosure() {
  return (
    <LegalPage
      title="Responsible disclosure"
      updated="5 September 2026"
      intro="We would rather hear from you than learn the hard way. If you have found a security vulnerability in Urban Assist, this page explains how to tell us privately, what we promise in return, and how coordinated disclosure works."
    >
      <Section title="Scope">
        <p>
          This policy covers the customer app, provider app, admin app, and any Supabase Edge Function
          or API endpoint we operate under urbanassist.co.uk. Out-of-scope: physical attacks,
          social-engineering of staff, and denial-of-service testing against production.
        </p>
        <p>
          If you are unsure whether something is in scope, include it and we will triage it.
        </p>
      </Section>

      <Section title="How to report">
        <p>Email <a href="mailto:security@urbanassist.co.uk">security@urbanassist.co.uk</a> with:</p>
        <ul>
          <li>A short description of the vulnerability and its potential impact.</li>
          <li>Steps to reproduce, including URLs, account type, and any proof-of-concept code.</li>
          <li>The date and time you observed the issue.</li>
          <li>Your contact details and, if you want credit, how you would like to be named.</li>
        </ul>
        <p>
          Do not report vulnerabilities via in-app chat or{' '}
          <a href="mailto:support@urbanassist.co.uk">support@urbanassist.co.uk</a>. Those channels are
          not monitored for security triage. If you cannot email, contact us through support and ask to
          be forwarded to security.
        </p>
      </Section>

      <Section title="What we ask of you">
        <ul>
          <li>Do not access, modify, or exfiltrate data that is not your own.</li>
          <li>Do not disrupt the service or degrade performance for others.</li>
          <li>Do not use the vulnerability beyond what is needed to demonstrate it.</li>
          <li>Keep the issue private until we have had a chance to fix it — see coordinated disclosure below.</li>
          <li>Comply with the law. This policy does not authorise unlawful activity.</li>
        </ul>
      </Section>

      <Section title="What we promise — safe harbour">
        <p>
          If you act in good faith and follow this policy, we will:
        </p>
        <ul>
          <li>Not pursue civil action or report you to law enforcement for the report itself.</li>
          <li>Treat your report as confidential and share it only with those who need to know to fix the issue.</li>
          <li>Acknowledge receipt and give you a timeline for a fix or a request for more detail. {SUPPORT_SLA}</li>
          <li>Credit you in an advisory if you would like to be named (otherwise we keep you anonymous).</li>
        </ul>
        <p>
          Our safe harbour applies only to the report. It does not cover subsequent misuse, data theft,
          or any other breach of the law.
        </p>
      </Section>

      <Section title="What to expect after you report">
        <ol className="list-decimal space-y-2 [&_li]:ml-5">
          <li>
            <strong>Acknowledgement</strong> — we confirm we received your report and whether we need more detail. {SUPPORT_SLA}
          </li>
          <li>
            <strong>Triage</strong> — we assess severity and assign an owner, typically within 5 business days.
          </li>
          <li>
            <strong>Fix</strong> — we schedule a fix proportionate to severity. Critical issues affecting payments or personal data are treated as incidents under our{' '}
            <Link href="/security">Security policy</Link>.
          </li>
          <li>
            <strong>Closure</strong> — we tell you when the fix is live and, if appropriate, ask you to verify it.
          </li>
        </ol>
        <p>
          We aim to resolve most reports within 30 days. Where a fix needs longer, we will keep you
          updated.
        </p>
      </Section>

      <Section title="Coordinated disclosure">
        <p>
          Give us a reasonable window to fix the issue before you disclose it publicly — typically 30
          days from acknowledgement, longer for complex fixes we are actively working on. We will
          coordinate the advisory timing with you. If we do not respond, you may disclose responsibly
          after that window, without disclosing exploit details that would put users at risk.
        </p>
      </Section>

      <Section title="Out-of-scope and misuse">
        <p>
          Reports of missing security headers, clickjacking on non-sensitive pages, or rate-limit
          observations without a demonstrated impact are low priority and may be closed as
          &ldquo;acknowledged — not planned&rdquo;. False positives generated by automated scanners
          without manual verification are also out of scope.
        </p>
        <p>
          Declaring participation in this programme does not excuse abuse, extortion, or any attempt to
          leverage a finding for gain. We track and may block automated abuse of this channel.
        </p>
      </Section>

      <Section title="Contact and alternative">
        <p>
          Primary: <a href="mailto:security@urbanassist.co.uk">security@urbanassist.co.uk</a>. If you need
          an encrypted channel, ask us for a PGP key and we will provide one. For general support, use{' '}
          <a href="mailto:support@urbanassist.co.uk">support@urbanassist.co.uk</a> — but security
          reports sent there will be forwarded and may be slower to triage.
        </p>
        <p>
          Questions about how we handle security overall? See our{' '}
          <Link href="/security">Security policy</Link> and{' '}
          <Link href="/privacy">Privacy notice</Link>.
        </p>
      </Section>
    </LegalPage>
  );
}
