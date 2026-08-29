import Link from 'next/link';
import { PhoneCall } from 'lucide-react';

export const metadata = { title: 'Enquiry received | Urban Assist' };

export default async function ChefEnquiryThanksPage({
  searchParams,
}: {
  searchParams: Promise<{ ref?: string }>;
}) {
  const { ref } = await searchParams;

  return (
    <div className="mx-auto max-w-lg px-6 py-16 text-center">
      <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-ink text-white" aria-hidden="true">
        <PhoneCall className="h-6 w-6" />
      </span>
      <h1 className="mt-5 text-[26px] font-extrabold leading-tight tracking-tight text-ink">
        Enquiry received — we&apos;ll call you
      </h1>
      <p className="mt-3 text-[14px] leading-relaxed text-muted">
        One of our team will phone you within 2 hours to talk through your event
        and build a personal quote. Nothing to pay until everything is agreed.
      </p>
      {ref && (
        <p className="mt-4 text-[13px] text-muted">
          Your reference:{' '}
          <span className="font-mono-utility font-extrabold text-ink">#{ref}</span>
        </p>
      )}
      <Link
        href="/"
        className="mt-8 inline-flex items-center rounded-full bg-accent px-6 py-2.5 text-[13px] font-bold text-on-accent transition active:scale-[0.98]"
      >
        Back to home
      </Link>
    </div>
  );
}
