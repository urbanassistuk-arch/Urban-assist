// Live social proof bar for the Chef on Demand landing page (S2).
// Server component: reads anonymized aggregates (guest count + cuisine +
// slot only — never names or addresses) and renders nothing until there are
// enough real confirmed bookings for the bar to be honest AND look alive.
import type * as React from 'react';
import { getChefSocialProof } from '@/lib/chef-social-proof';

const SLOT_WORD: Record<string, string> = {
  lunch: 'lunch',
  evening: 'evening party',
  dinner: 'dinner',
};

export async function ChefSocialProofBar() {
  const { recent } = await getChefSocialProof();
  if (recent.length < 3) return null;

  const pills = recent.map((b, i) => (
    <span
      key={i}
      className="mr-2 inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#C9A227]/50 bg-white px-3.5 py-1.5 text-[12px] font-semibold text-[#8A6D12]"
    >
      <span className="h-1.5 w-1.5 rounded-full bg-[#C9A227]" aria-hidden="true" />
      Just booked — {b.guest_count}-guest {b.cuisine.join(' & ') || 'multi-cuisine'}{' '}
      {SLOT_WORD[b.time_slot] ?? 'event'}
    </span>
  ));

  return (
    <section
      aria-label="Recently booked chef events"
      className="overflow-hidden border-b border-[#C9A227]/30 bg-[#FDF3D7]/60 py-2.5"
    >
      <div className="marquee-track" style={{ '--marquee-duration': '30s' } as React.CSSProperties}>
        <div className="flex px-2">{pills}</div>
        <div className="flex px-2" aria-hidden="true">
          {pills}
        </div>
      </div>
    </section>
  );
}
