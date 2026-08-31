// Chef on Demand FAQ — answers the five real booking objections with our
// actual policy (no invented guarantees). Native <details> keeps it a server
// component: accessible, keyboard-correct, zero client state.
import { ChevronDown } from 'lucide-react';

// Exported so the page can build its FAQPage JSON-LD from the same array it
// renders. Google treats schema that does not match the visible answers as a
// manual-action offence, so these must never be two lists.
export const FAQS = [
  {
    q: 'Do chefs bring the ingredients?',
    a: 'Either works: shop yourself from the chef’s curated checklist, or ask the chef to handle the shopping — billed at the actual grocery cost, agreed on your call.',
  },
  {
    q: 'Can dishes be customised for vegetarians or allergies?',
    a: 'Yes, fully. On the call we note every dietary need — veg/non-veg splits, nut allergies, low spice, kid-friendly plates — and the chef prepares them separately.',
  },
  {
    q: 'Do I pay anything in advance?',
    a: 'No. Requesting a callback and planning your menu is completely free. Payment terms are agreed on the call, before you confirm anything.',
  },
  {
    q: 'Can I add helpers or waiters?',
    a: 'Yes — for larger events you can add a kitchen helper or a table server when you fill in the form, or ask for one on the call.',
  },
  {
    q: 'What if I need to cancel or reschedule?',
    a: 'Cancel or reschedule freely any time before you confirm the final quote with your booking manager. No charge.',
  },
];

export function ChefFaq() {
  return (
    <section aria-label="Frequently asked questions" className="mx-auto max-w-page px-6 pt-10">
      <h2 className="text-[24px] font-extrabold leading-tight tracking-tight text-ink">
        Good to know
      </h2>
      <div className="mt-4 divide-y divide-hairline rounded-2xl border border-hairline bg-white shadow-card">
        {FAQS.map(({ q, a }) => (
          <details key={q} className="group px-5">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 text-[14px] font-bold text-ink [&::-webkit-details-marker]:hidden">
              {q}
              <ChevronDown
                className="h-4 w-4 shrink-0 text-muted transition-transform group-open:rotate-180"
                aria-hidden="true"
              />
            </summary>
            <p className="max-w-[65ch] pb-4 text-[13px] leading-relaxed text-muted">{a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
