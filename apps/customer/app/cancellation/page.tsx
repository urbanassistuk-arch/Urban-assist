import Link from 'next/link';
import { CANCELLATION_POLICY, RESCHEDULE_POLICY, SUPPORT_HOURS, SUPPORT_SLA } from '@urban-assist/utils';
import { LegalPage, Section } from '../../components/legal-page';

export const metadata = {
  title: 'Cancellation Policy',
  alternates: { canonical: '/cancellation' },
  description:
    'How to cancel or reschedule a booking on Urban Assist and when charges apply.',
  openGraph: {
    title: 'Cancellation Policy — Urban Assist',
    description: 'How to cancel or reschedule a booking and when charges apply.',
    url: '/cancellation',
  },
};

export default function CancellationPolicy() {
  return (
    <LegalPage
      title="Cancellation policy"
      updated="7 September 2026"
      intro="You can cancel a booking without charge before your professional sets off. This policy explains how to cancel, how to reschedule, and what happens in edge cases."
    >
      <Section title="Our rule">
        <p>{CANCELLATION_POLICY}</p>
        <p>
          You can cancel any booking at any time before your professional sets off, including while
          we are still finding one — no cancellation fee, no penalty. If we change this rule, we will
          update this page and the in-app wording at the same time.
        </p>
      </Section>

      <Section title="How to cancel">
        <ol className="list-decimal space-y-2 [&_li]:ml-5">
          <li>
            Open the booking from <Link href="/bookings">your bookings</Link>.
          </li>
          <li>Choose Cancel and confirm.</li>
          <li>The booking is cancelled immediately and any card payment is refunded in full.</li>
        </ol>
        <p>
          You will see a confirmation in the app and by email. The refund timing is covered in our{' '}
          <Link href="/refund">Refund policy</Link>.
        </p>
      </Section>

      <Section title="How to reschedule">
        <p>{RESCHEDULE_POLICY}</p>
        <p>
          Open the booking from <Link href="/bookings">your bookings</Link> and choose Reschedule
          while it is still being matched. If you need a different service or address, create a new
          booking rather than editing the existing one.
        </p>
      </Section>

      <Section title="After the professional sets off">
        <p>
          Once the professional has set off, the Cancel button is removed. Contact{' '}
          <a href="mailto:support@urbanassist.co.uk">support@urbanassist.co.uk</a> and we will deal
          with it case by case — for example, if the professional is significantly delayed or you have
          an emergency.
        </p>
        <p>
          Support hours are {SUPPORT_HOURS}. {SUPPORT_SLA}
        </p>
      </Section>

      <Section title="If we or the professional cancels">
        <ul>
          <li>
            If no professional can be assigned, we cancel the request and refund any card payment in
            full.
          </li>
          <li>
            If the assigned professional withdraws before setting off, we reassign where possible or
            cancel and refund. We will tell you what happened.
          </li>
          <li>
            If the professional does not attend without notice, the booking is treated as a failure to
            provide the service — see <Link href="/refund">Refund policy</Link> and{' '}
            <Link href="/terms">Terms of use</Link> &ldquo;If something goes wrong&rdquo;.
          </li>
        </ul>
      </Section>

      <Section title="Subscriptions">
        <p>
          Urban Assist does not sell subscriptions. Each booking is a single contract for a single
          visit. There is nothing to pause or cancel on a recurring basis — to stop future bookings,
          simply do not place them.
        </p>
        <p>
          If we introduce subscriptions or memberships, this policy will be updated beforehand to cover
          billing cycles, renewal, and how to cancel future charges.
        </p>
      </Section>

      <Section title="No-show and access">
        <p>
          Give accurate address and contact details and make the property available at the agreed time.
          If the professional cannot gain access, the visit may be treated as completed. Late access
          that shortens the visit does not entitle you to an automatic price reduction, but tell us
          what happened and we will review it.
        </p>
      </Section>

      <Section title="Questions">
        <p>
          Email <a href="mailto:support@urbanassist.co.uk">support@urbanassist.co.uk</a> with your
          booking reference. For refunds, see our <Link href="/refund">Refund policy</Link>.
        </p>
      </Section>
    </LegalPage>
  );
}
