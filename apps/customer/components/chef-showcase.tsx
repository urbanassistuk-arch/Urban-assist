// Chef on Demand landing showcase (luxury-redesign plan, honest variant):
// occasion grid + obsidian sample-menu section. Pure server markup — the only
// motion is CSS scroll-snap. Menus are explicitly labelled as samples and use
// the real Kolkata cuisine list from lib/chef.ts, never fabricated proof.
import Link from 'next/link';
import { Cake, Heart, PartyPopper, UtensilsCrossed } from 'lucide-react';

const GOLD = '#C9A227';

const OCCASIONS = [
  {
    icon: PartyPopper,
    title: 'Dinner parties & celebrations',
    body: '6–18 guests · 3–5 courses, plated or family-style',
  },
  {
    icon: Cake,
    title: 'Birthdays & milestones',
    body: 'Party menus, kids’ favourites & festive spreads',
  },
  {
    icon: Heart,
    title: 'Intimate dinners & anniversaries',
    body: '2–4 guests · a slow, restaurant-style tasting at home',
  },
  {
    icon: UtensilsCrossed,
    title: 'Family feasts & gatherings',
    body: 'Big-table home cooking for 20+ — pujas, reunions, house parties',
  },
];

// Sample menus only — composed from the cuisines our chefs actually cook
// (lib/chef.ts Kolkata list). The real menu is fixed personally on the call.
const SAMPLE_MENUS = [
  {
    cuisine: 'Bengali',
    name: 'Bengali Feast',
    courses: ['Bhetki paturi', 'Kosha mangsho with luchi', 'Chingri malai curry', 'Mishti doi & pantua'],
  },
  {
    cuisine: 'Mughlai',
    name: 'Mughlai Banquet',
    courses: ['Shami kebab', 'Mutton biryani', 'Chicken chaap', 'Phirni'],
  },
  {
    cuisine: 'North Indian',
    name: 'North Indian Classics',
    courses: ['Paneer tikka', 'Dal makhani & butter naan', 'Murgh makhani', 'Gulab jamun'],
  },
  {
    cuisine: 'Continental',
    name: 'Continental Evening',
    courses: ['Roast pumpkin soup', 'Herb-grilled fish, sautéed vegetables', 'Chicken à la Kiev', 'Chocolate mousse'],
  },
  {
    cuisine: 'Chinese',
    name: 'Kolkata Chinese Night',
    courses: ['Golden fried prawns', 'Chilli chicken', 'Mixed hakka noodles', 'Darsaan'],
  },
];

export function ChefOccasionGrid() {
  return (
    <section aria-label="Occasions we cook for" className="mx-auto max-w-page px-6 pt-10">
      <h2 className="text-[24px] font-extrabold leading-tight tracking-tight text-ink">
        Cooked for your occasion
      </h2>
      <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {OCCASIONS.map(({ icon: Icon, title, body }) => (
          <li key={title}>
            {/* Real interaction, not just a hover costume: every occasion leads
                into the booking form. Hover border uses gold-600 per palette. */}
            <Link
              href="/services/chef-on-demand/book"
              className="flex items-start gap-3.5 rounded-2xl border border-[#C9A227]/40 bg-[#FDF8EA] p-4 transition hover:border-[#A8861C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A227] focus-visible:ring-offset-2 active:scale-[0.99]"
            >
              <span
                className="grid h-10 w-10 shrink-0 place-items-center rounded-full border-2 bg-white text-[#8A6D12]"
                style={{ borderColor: GOLD }}
                aria-hidden="true"
              >
                <Icon className="h-4.5 w-4.5" />
              </span>
              <div>
                <h3 className="text-[14px] font-bold text-ink">{title}</h3>
                <p className="mt-0.5 text-[12px] leading-relaxed text-[#8A6D12]">{body}</p>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function ChefSampleMenus() {
  return (
    <section
      aria-label="Sample menus"
      className="relative mt-10 overflow-hidden bg-[#092634] py-10 lg:py-14"
    >
      {/* Warm gold ambiance in the dark section — decoration only. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/2 h-96 w-[42rem] -translate-x-1/2 rounded-full bg-[radial-gradient(circle,rgba(201,162,39,0.18)_0%,rgba(9,38,52,0)_70%)]"
      />
      <div className="relative mx-auto max-w-page px-6">
        <h2 className="text-[24px] font-extrabold leading-tight tracking-tight text-[#FAF7F2]">
          What your chef might cook
        </h2>
        <p className="mt-1.5 max-w-lg text-[13px] leading-relaxed text-[#FDF3D7]">
          Illustrative sample menus — your exact menu and price are fixed
          personally on the free call.
        </p>
        <div className="scrollbar-none -mx-6 mt-6 flex snap-x snap-mandatory gap-4 overflow-x-auto px-6 pb-1">
          {SAMPLE_MENUS.map((menu) => (
            <article
              key={menu.name}
              className="w-64 shrink-0 snap-start rounded-2xl border border-[#C9A227]/50 bg-[#0D1A24] p-5 shadow-[inset_0_1px_0_rgba(201,162,39,0.15)]"
            >
              <p className="text-[11px] font-extrabold uppercase tracking-[0.08em] text-[#C9A227]">
                {menu.cuisine} · sample menu
              </p>
              <h3 className="mt-1 text-[16px] font-extrabold text-[#FAF7F2]">{menu.name}</h3>
              <ol className="mt-3 space-y-2">
                {menu.courses.map((course, i) => (
                  <li key={course} className="flex items-baseline gap-2.5 text-[12px] leading-snug text-[#FDF3D7]">
                    <span className="font-mono-utility text-[11px] font-bold text-[#C9A227]" aria-hidden="true">
                      {String(i + 1).padStart(2, '0')}
                    </span>
                    {course}
                  </li>
                ))}
              </ol>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
