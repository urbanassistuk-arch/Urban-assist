// Chef booking form (wireframe S3). Server shell: prefills the address from
// the customer's latest chef booking (already in this form's free-text shape)
// or their default saved address (spec §3C), and frames the honest two-step
// journey — fill details now, accept the quote after our call (spec §3D).
import type { Metadata } from 'next';
import { getSupabaseServer } from '@urban-assist/db/server';
import { CUISINES, OCCASIONS } from '@/lib/chef';
import { BookChefForm } from './book-form';

export const metadata: Metadata = {
  title: 'Book Your Chef',
  // Thin conversion form with nothing to rank for. robots.txt disallows /book,
  // not this path, so the exclusion has to live here.
  robots: { index: false, follow: true },
};

export const dynamic = 'force-dynamic';

async function getDefaultAddress(): Promise<string> {
  try {
    const db = await getSupabaseServer();
    const {
      data: { user },
    } = await db.auth.getUser();
    if (!user) return '';

    const [{ data: lastChef }, { data: saved }] = await Promise.all([
      db
        .from('chef_bookings')
        .select('address')
        .eq('customer_id', user.id)
        .neq('address', '')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
      db
        .from('addresses')
        .select('line1, line2, city')
        .eq('profile_id', user.id)
        .order('is_default', { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

    if (lastChef?.address) return lastChef.address;
    if (saved?.line1) return [saved.line1, saved.line2, saved.city].filter(Boolean).join(', ');
    return '';
  } catch {
    return '';
  }
}

export default async function BookChefPage(props: {
  searchParams: Promise<{
    occasion?: string;
    cuisine?: string;
    date?: string;
    guests?: string;
    notes?: string;
  }>;
}) {
  const [defaultAddress, { occasion, cuisine, date, guests, notes }] = await Promise.all([
    getDefaultAddress(),
    props.searchParams,
  ]);
  // Deep-link prefills from the landing page (menu cards, the enquiry form) —
  // unknown values are silently ignored.
  const defaultOccasion = OCCASIONS.some((o) => o.value === occasion) ? occasion : undefined;
  const defaultCuisine = cuisine && CUISINES.includes(cuisine) ? cuisine : undefined;
  // The landing page's "Register your event" form hands its answers over rather
  // than writing a row of its own, so nobody types the same thing twice. Every
  // value is re-validated here: these arrive from a URL anyone can edit, so a
  // date must be a real ISO day that is not in the past, and guests must be a
  // sane positive integer.
  const todayIso = new Date().toISOString().slice(0, 10);
  const isIsoDay = typeof date === 'string' && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(date);
  const defaultDate =
    isIsoDay && !Number.isNaN(Date.parse(date)) && date >= todayIso ? date : undefined;
  const guestCount = guests ? Number(guests) : Number.NaN;
  const defaultGuests =
    Number.isInteger(guestCount) && guestCount > 0 && guestCount <= 200 ? guestCount : undefined;
  const defaultNotes = notes ? notes.slice(0, 1000) : undefined;

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
      {/* Two real steps: this form, then accepting the quote on the status page. */}
      <div className="mb-5 flex items-center gap-2 text-caption font-bold" aria-label="Step 1 of 2">
        <span className="flex items-center gap-1.5 text-ink">
          <span className="grid h-5 w-5 place-items-center rounded-full bg-accent text-caption text-on-accent" aria-hidden="true">
            1
          </span>
          Event details
        </span>
        <span className="h-px w-6 bg-hairline" aria-hidden="true" />
        <span className="flex items-center gap-1.5 text-muted">
          <span className="grid h-5 w-5 place-items-center rounded-full border border-hairline text-caption" aria-hidden="true">
            2
          </span>
          Accept your quote
        </span>
      </div>
      <h1 className="text-title font-extrabold leading-tight tracking-tight text-ink">
        Book Your Chef
      </h1>
      <p className="mt-1.5 mb-6 text-body-sm text-muted">
        Tell us about your event — every detail below helps us fix your menu and
        price on the call.
      </p>
      <BookChefForm
        defaultAddress={defaultAddress}
        defaultOccasion={defaultOccasion}
        defaultCuisine={defaultCuisine}
        defaultDate={defaultDate}
        defaultGuests={defaultGuests}
        defaultNotes={defaultNotes}
      />
    </div>
  );
}
