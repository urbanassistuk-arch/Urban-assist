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
    address?: string;
  }>;
}) {
  const [defaultAddress, { occasion, cuisine, date, guests, notes, address: addressParam }] = await Promise.all([
    getDefaultAddress(),
    props.searchParams,
  ]);
  // Prefills from landing (menu cards + Register form) — validated, never trusted.
  const defaultOccasion = OCCASIONS.some((o) => o.value === occasion) ? occasion : undefined;
  const defaultCuisine = cuisine && CUISINES.includes(cuisine) ? cuisine : undefined;
  // Address: prefer explicit ?address= from landing, else the user's saved address.
  const rawAddress = typeof addressParam === 'string' ? addressParam.slice(0, 300).trim() : '';
  const resolvedAddress = rawAddress || defaultAddress;
  const todayIso = new Date().toISOString().slice(0, 10);
  const isIsoDay = typeof date === 'string' && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(date);
  const defaultDate =
    isIsoDay && !Number.isNaN(Date.parse(date)) && date >= todayIso ? date : undefined;
  const guestCount = guests ? Number(guests) : Number.NaN;
  const defaultGuests =
    Number.isInteger(guestCount) && guestCount > 0 && guestCount <= 200 ? guestCount : undefined;
  const defaultNotes = notes ? notes.slice(0, 1000) : undefined;

  return (
    <div className="min-h-screen bg-black selection:bg-[#C9A227] selection:text-black">
      <div className="mx-auto max-w-3xl px-5 py-10 sm:px-8 sm:py-14">
        {/* Keep the honest two-step framing, now on the same black/gold world */}
        <div className="mb-6 flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.16em] text-white/45" aria-label="Step 1 of 2">
          <span className="flex items-center gap-1.5 text-white">
            <span className="grid h-5 w-5 place-items-center rounded-full bg-[#C9A227] text-[11px] font-semibold text-black" aria-hidden="true">
              1
            </span>
            Event details
          </span>
          <span className="h-px w-6 bg-white/15" aria-hidden="true" />
          <span className="flex items-center gap-1.5 text-white/40">
            <span className="grid h-5 w-5 place-items-center rounded-full border border-white/15 text-[11px]" aria-hidden="true">
              2
            </span>
            Accept your quote
          </span>
        </div>
        <h1 className="text-balance text-[1.9rem] font-semibold leading-[1.1] tracking-[-0.028em] text-white sm:text-[2.2rem]">
          Book Your Chef
        </h1>
        <p className="mt-3 max-w-[52ch] text-pretty text-[0.95rem] leading-[1.65] text-white/60">
          Tell us about the evening — every detail helps us fix your menu and
          price on the call. Same form you saw on the previous page.
        </p>
        <p className="mt-2 text-[13px] leading-relaxed text-white/40">
          London &amp; Home Counties · 7 days · Free to enquire
        </p>
        <div className="mt-8">
          <BookChefForm
            defaultAddress={resolvedAddress}
            defaultOccasion={defaultOccasion}
            defaultCuisine={defaultCuisine}
            defaultDate={defaultDate}
            defaultGuests={defaultGuests}
            defaultNotes={defaultNotes}
          />
        </div>
      </div>
    </div>
  );
}
