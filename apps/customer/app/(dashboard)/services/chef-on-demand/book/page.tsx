// Chef booking form (wireframe S3). Server shell: prefills the address from
// the customer's latest chef booking (already in this form's free-text shape)
// or their default saved address (spec §3C), and frames the honest two-step
// journey — fill details now, accept the quote after our call (spec §3D).
import type { Metadata } from 'next';
import { getSupabaseServer } from '@urban-assist/db/server';
import { BookChefForm } from './book-form';

export const metadata: Metadata = { title: 'Book Your Chef | Urban Assist' };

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

export default async function BookChefPage() {
  const defaultAddress = await getDefaultAddress();

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
      {/* Two real steps: this form, then accepting the quote on the status page. */}
      <div className="mb-5 flex items-center gap-2 text-[11px] font-bold" aria-label="Step 1 of 2">
        <span className="flex items-center gap-1.5 text-[#8A6D12]">
          <span className="grid h-5 w-5 place-items-center rounded-full bg-[#C9A227] text-[11px] text-ink" aria-hidden="true">
            1
          </span>
          Event details
        </span>
        <span className="h-px w-6 bg-[#C9A227]/50" aria-hidden="true" />
        <span className="flex items-center gap-1.5 text-muted">
          <span className="grid h-5 w-5 place-items-center rounded-full border border-hairline text-[11px]" aria-hidden="true">
            2
          </span>
          Accept your quote
        </span>
      </div>
      <h1 className="text-[26px] font-extrabold leading-tight tracking-tight text-ink">
        Book Your Chef
      </h1>
      <p className="mt-1.5 mb-6 text-[13px] text-muted">
        Tell us about your event — every detail below helps us fix your menu and
        price on the call.
      </p>
      <BookChefForm defaultAddress={defaultAddress} />
    </div>
  );
}
