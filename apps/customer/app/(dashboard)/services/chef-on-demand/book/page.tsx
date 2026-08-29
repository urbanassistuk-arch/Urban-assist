import type { Metadata } from 'next';
import { BookChefForm } from './book-form';

export const metadata: Metadata = { title: 'Book Your Chef | Urban Assist' };

export default function BookChefPage() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
      <h1 className="text-[26px] font-extrabold leading-tight tracking-tight text-ink">
        Book Your Chef
      </h1>
      <p className="mt-1.5 mb-6 text-[13px] text-muted">
        Tell us about your event — every detail below helps us fix your menu and
        price on the call.
      </p>
      <BookChefForm />
    </div>
  );
}
