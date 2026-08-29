// Private Chef landing: the flagship quote-based service. No cart, no SKUs —
// the customer enquires, an admin calls back and builds a bespoke quote.
import type { Metadata } from 'next';
import { CalendarCheck2, ChefHat, PhoneCall, ShieldCheck, Sparkles, UtensilsCrossed } from 'lucide-react';
import { Reveal } from '@urban-assist/ui';
import { EnquiryForm } from './enquiry-form';

export const metadata: Metadata = {
  title: 'Private Chef | Urban Assist',
  description:
    'A private chef in your home — dinner parties, celebrations, corporate events and weekly meal prep. Bespoke menus, personally quoted.',
};

const STEPS = [
  {
    icon: CalendarCheck2,
    title: 'Tell us about your event',
    body: 'Occasion, date, guests and any preferences — two minutes, no payment.',
  },
  {
    icon: PhoneCall,
    title: 'We call you within 2 hours',
    body: 'A real person builds your menu and agrees a personal quote on the phone.',
  },
  {
    icon: ChefHat,
    title: 'Your chef arrives',
    body: 'Shopping, cooking, serving and a spotless kitchen afterwards.',
  },
];

const OCCASIONS = [
  'Dinner parties',
  'Birthdays',
  'Corporate events',
  'Weddings',
  'Weekly meal prep',
  'Holiday gatherings',
];

export default function PrivateChefPage() {
  return (
    <div className="bg-bg">
      {/* Hero */}
      <section className="bg-ink text-white">
        <div className="mx-auto max-w-page px-6 py-14 lg:py-20">
          <Reveal>
            <p className="flex items-center gap-1.5 font-mono-utility text-[11px] font-semibold uppercase tracking-[0.14em] text-amber">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Flagship service
            </p>
            <h1 className="mt-3 max-w-2xl text-[34px] font-extrabold leading-tight tracking-tight lg:text-[46px]">
              Your private chef experience, at home
            </h1>
            <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-white/75">
              From an intimate dinner for two to a fifty-guest celebration — a
              professional chef designs the menu, brings the ingredients and cooks
              in your kitchen. Every event is priced personally, because no two are
              the same.
            </p>
            <ul className="mt-6 flex flex-wrap gap-2" aria-label="Popular occasions">
              {OCCASIONS.map((o) => (
                <li
                  key={o}
                  className="rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-[12px] font-semibold text-white/85"
                >
                  {o}
                </li>
              ))}
            </ul>
          </Reveal>
        </div>
      </section>

      {/* How it works + form */}
      <section className="mx-auto max-w-page px-6 py-12 lg:py-16">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-[1fr_1.1fr] lg:gap-14">
          <div>
            <Reveal>
              <h2 className="text-[24px] font-extrabold leading-tight tracking-tight text-ink lg:text-[28px]">
                How it works
              </h2>
              <ol className="mt-6 space-y-6">
                {STEPS.map((step, i) => (
                  <li key={step.title} className="flex gap-4">
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-ink text-white" aria-hidden="true">
                      <step.icon className="h-5 w-5" />
                    </span>
                    <div>
                      <h3 className="text-[15px] font-bold text-ink">
                        <span className="mr-1.5 font-mono-utility text-muted">{i + 1}.</span>
                        {step.title}
                      </h3>
                      <p className="mt-1 text-[13px] leading-relaxed text-muted">{step.body}</p>
                    </div>
                  </li>
                ))}
              </ol>
              <div className="mt-8 space-y-3 rounded-xl border border-hairline bg-white p-4 shadow-card">
                <p className="flex items-center gap-2 text-[13px] font-semibold text-ink">
                  <ShieldCheck className="h-4 w-4 text-success-deep" aria-hidden="true" />
                  Vetted, insured professional chefs
                </p>
                <p className="flex items-center gap-2 text-[13px] font-semibold text-ink">
                  <UtensilsCrossed className="h-4 w-4 text-success-deep" aria-hidden="true" />
                  Menus built around your tastes and dietary needs
                </p>
                <p className="flex items-center gap-2 text-[13px] font-semibold text-ink">
                  <PhoneCall className="h-4 w-4 text-success-deep" aria-hidden="true" />
                  A personal quote — nothing to pay online
                </p>
              </div>
            </Reveal>
          </div>
          <div id="enquire">
            <Reveal>
              <h2 className="mb-4 text-[24px] font-extrabold leading-tight tracking-tight text-ink lg:text-[28px]">
                Get your bespoke quote
              </h2>
              <EnquiryForm />
            </Reveal>
          </div>
        </div>
      </section>
    </div>
  );
}
