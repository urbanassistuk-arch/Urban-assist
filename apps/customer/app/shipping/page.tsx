import Link from 'next/link';
import { LegalPage, Section } from '../../components/legal-page';

export const metadata = {
  title: 'Service Fulfilment Policy',
  alternates: { canonical: '/shipping' },
  description:
    'Urban Assist provides in-person home services. We do not ship physical goods. Learn how service fulfilment works.',
  openGraph: {
    title: 'Service Fulfilment Policy — Urban Assist',
    description: 'We provide in-person home services, not shipped goods.',
    url: '/shipping',
  },
};

export default function ShippingPolicy() {
  return (
    <LegalPage
      title="Service fulfilment — shipping policy"
      updated="5 August 2026"
      intro="Urban Assist provides in-person home services — cleaning, plumbing, electrical, gardening, and more. We do not manufacture, stock, or ship physical goods. This page exists so our fulfilment model is clear before you book, and so payment providers that expect a shipping policy see an accurate one."
    >
      <Section title="We do not ship">
        <p>
          There is no parcel, courier, or tracking number. &ldquo;Delivery&rdquo; is the professional
          arriving at your address in the two-hour window you chose when you booked. You will see the
          window and the service address on your booking confirmation and in{' '}
          <Link href="/bookings">your bookings</Link>.
        </p>
      </Section>

      <Section title="How fulfilment works">
        <ol className="list-decimal space-y-2 [&_li]:ml-5">
          <li>You choose a service, an address, and a two-hour arrival window.</li>
          <li>We assign a vetted professional and confirm the booking in the app.</li>
          <li>The professional travels to your address and carries out the work there.</li>
          <li>You can message the professional about access on the booking screen.</li>
          <li>A receipt is available from your bookings after the visit.</li>
        </ol>
        <p>
          Windows are platform availability, not a live view of a single professional&apos;s diary — see{' '}
          <Link href="/terms">Terms of use</Link> &ldquo;How a booking works&rdquo;.
        </p>
      </Section>

      <Section title="No shipping fees or customs charges">
        <p>
          The price shown is the total you pay. There is no shipping fee, packaging charge, or customs
          charge added. Some areas and time slots carry an adjustment on the catalogue rate; where one
          applies it is shown as a named line in your price breakdown. Catalogue prices are stored net;
          the checkout total is what you are charged. For VAT on the work itself, see{' '}
          <Link href="/terms">Terms of use</Link> &ldquo;Prices and payment&rdquo;.
        </p>
      </Section>

      <Section title="Materials and goods used during a visit">
        <p>
          For some jobs the professional brings consumables or small fittings (for example, cleaning
          products or a replacement valve). Where a charge for materials applies, the professional
          tells you before continuing and agrees the amount with you first. That charge is for goods
          used in providing the service — it is not a shipped item and does not have a separate
          delivery.
        </p>
        <p>
          Any guarantee on materials is given by the professional who supplied them, not by Urban
          Assist.
        </p>
      </Section>

      <Section title="Timing, delays, and access">
        <p>
          Professionals aim to arrive inside your two-hour window. Traffic or a preceding job can cause
          a delay — we will update you in the app if that happens.
        </p>
        <p>
          Make the property available at the agreed time. If the professional cannot gain access, the
          visit may be treated as completed. If that happens unfairly, email{' '}
          <a href="mailto:support@urbanassist.co.uk">support@urbanassist.co.uk</a> and we will review
          it case by case.
        </p>
      </Section>

      <Section title="Cancellations and refunds">
        <p>
          Fulfilment is tied to the booking, not a shipment. Cancellation and refund rules are in our{' '}
          <Link href="/cancellation">Cancellation policy</Link> and{' '}
          <Link href="/refund">Refund policy</Link>: cancel before the professional sets off for a
          full refund; after that, contact support.
        </p>
      </Section>

      <Section title="Questions">
        <p>
          Still unsure? Email <a href="mailto:support@urbanassist.co.uk">support@urbanassist.co.uk</a>{' '}
          with your booking reference. For the underlying contract, see our{' '}
          <Link href="/terms">Terms of use</Link>.
        </p>
      </Section>
    </LegalPage>
  );
}
