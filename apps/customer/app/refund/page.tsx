import Link from 'next/link';
import { SUPPORT_HOURS, SUPPORT_SLA } from '@urban-assist/utils';
import { LegalPage, Section } from '../../components/legal-page';

export const metadata = {
  title: 'Refund Policy',
  alternates: { canonical: '/refund' },
  description:
    'When you can get a refund from Urban Assist, how refunds are processed, and how long they take.',
  openGraph: {
    title: 'Refund Policy — Urban Assist',
    description: 'When you can get a refund and how long it takes.',
    url: '/refund',
  },
};

export default function RefundPolicy() {
  return (
    <LegalPage
      title="Refund policy"
      updated="5 September 2026"
      intro="If your booking does not go ahead or is not carried out with reasonable care and skill, you are entitled to a full or partial refund. This policy explains when refunds apply, how to request one, and how long they take."
    >
      <Section title="Summary">
        <ul>
          <li>
            Cancel before your professional sets off — full refund, no fee. Card payments go back to
            the card; cash bookings have nothing to refund.
          </li>
          <li>
            After the professional sets off, or if the work has been done poorly — tell us and we will
            arrange a partial or full refund case by case.
          </li>
          <li>We never deduct a platform fee from your refund.</li>
        </ul>
      </Section>

      <Section title="When a full refund applies">
        <ul>
          <li>
            You cancel before the professional sets off for your address. Use the Cancel button on the
            booking screen or email{' '}
            <a href="mailto:support@urbanassist.co.uk">support@urbanassist.co.uk</a>.
          </li>
          <li>
            We cancel because no professional could be assigned or the professional withdraws before
            setting off.
          </li>
          <li>We charged you in error or duplicated a payment.</li>
        </ul>
        <p>
          Full refunds return the entire amount you paid, including any area or time-slot adjustment
          shown in your price breakdown. See also our <Link href="/cancellation">Cancellation policy</Link>.
        </p>
      </Section>

      <Section title="When a partial refund or re-do applies">
        <p>
          Under the Consumer Rights Act 2015 a service must be carried out with reasonable care and
          skill. If it was not — for example, the work is incomplete, defective, or the professional
          does not attend — you are entitled to have it done again or to a price reduction.
        </p>
        <ul>
          <li>
            Raise the issue from <Link href="/help">Help &amp; support</Link> (Booking issue) or by
            email within a reasonable time.
          </li>
          <li>
            We will work with you and the professional to put it right — either by arranging a re-do at
            no extra cost or by agreeing a partial refund that reflects the shortfall.
          </li>
          <li>We will tell you the outcome and the refund amount before we process it.</li>
        </ul>
        <p>
          Nothing in this policy limits your statutory rights. Our <Link href="/terms">Terms of use</Link>{' '}
          section &ldquo;If something goes wrong&rdquo; sets out the same position.
        </p>
      </Section>

      <Section title="How to request a refund">
        <ol className="list-decimal space-y-2 [&_li]:ml-5">
          <li>
            Open the booking from <Link href="/bookings">your bookings</Link> and choose Cancel, or
            raise it from <Link href="/help">Help &amp; support</Link> → Booking issue.
          </li>
          <li>
            If the Cancel button is no longer available (the professional has set off), email{' '}
            <a href="mailto:support@urbanassist.co.uk">support@urbanassist.co.uk</a> with your booking
            reference.
          </li>
          <li>We confirm eligibility and the refund amount by email or in the app.</li>
        </ol>
        <p>
          Support hours are {SUPPORT_HOURS}. {SUPPORT_SLA} Outside those hours your request is
          queued and picked up the next morning.
        </p>
      </Section>

      <Section title="How refunds are paid and how long they take">
        <ul>
          <li>
            <strong>Card payments</strong> — the card portion is refunded to the original card via
            Stripe. The refund is issued immediately on our side; banks typically show it within 5–10
            business days depending on the issuer.
          </li>
          <li>
            <strong>Credit</strong> — any credit applied to the booking is returned to your Urban Assist
            Credit balance. It is not refunded to a card.
          </li>
          <li>
            <strong>Cash payments</strong> — paid directly to the professional on completion. No card
            refund applies. If a re-do or price reduction is agreed, we arrange it directly.
          </li>
          <li>
            We do not issue card refunds to a different card or bank account. You will receive an
            updated receipt from <Link href="/bookings">your bookings</Link>.
          </li>
        </ul>
      </Section>

      <Section title="When a refund does not apply">
        <ul>
          <li>You cancel after the professional has set off or arrived — handled case by case.</li>
          <li>Access to the property was not available at the agreed time.</li>
          <li>The issue is outside the service you booked (for example, an unrelated fault).</li>
        </ul>
        <p>
          We may suspend or close accounts that repeatedly request refunds for bookings where no
          underlying issue is found. We will tell you why if we do.
        </p>
      </Section>

      <Section title="Disputes and chargebacks">
        <p>
          Contact us first. {SUPPORT_SLA} Most cases are resolved within a few days. If you paid by
          card and we
          cannot agree, you can ask your card issuer to raise a dispute. Provide your booking reference
          and the correspondence with us; your issuer will set the timeline.
        </p>
      </Section>

      <Section title="Questions">
        <p>
          Email <a href="mailto:support@urbanassist.co.uk">support@urbanassist.co.uk</a> with your
          booking reference. If you are not satisfied with our response, you can complain to the
          Information Commissioner&apos;s Office as set out in our{' '}
          <Link href="/privacy">Privacy notice</Link>, or seek advice from Citizens Advice / Trading
          Standards.
        </p>
      </Section>
    </LegalPage>
  );
}
