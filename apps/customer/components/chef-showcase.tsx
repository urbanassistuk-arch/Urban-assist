// Chef on Demand landing showcase: occasion grid + dark sample-menu section.
// Standard app theme (ink / ember accent / hairline) — no gold. Pure server
// markup; the only motion is CSS scroll-snap. Menus are explicitly labelled
// as samples and use the real Kolkata cuisine list from lib/chef.ts, never
// fabricated proof.
import Link from 'next/link';
import { ArcticonIcon } from '@urban-assist/ui';

// icon = Arcticon domain line art (tier 2 of the icon system — Lucide is
// reserved for micro-chrome). occasion = event_type prefill for the book form
// (nearest value from the chef_bookings check constraint).
const OCCASIONS = [
  {
    icon: 'gift',
    occasion: 'dinner_party',
    img: '/images/services/chef/occasion-dinner-party.webp',
    title: 'Dinner parties & celebrations',
    body: '6–18 guests · 3–5 courses, plated or family-style',
  },
  {
    icon: 'star',
    occasion: 'birthday',
    img: '/images/services/chef/occasion-birthday.webp',
    title: 'Birthdays & milestones',
    body: 'Party menus, kids’ favourites & festive spreads',
  },
  {
    icon: 'heart',
    occasion: 'dinner_party',
    img: '/images/services/chef/occasion-anniversary.webp',
    title: 'Intimate dinners & anniversaries',
    body: '2–4 guests · a slow, restaurant-style tasting at home',
  },
  {
    icon: 'home',
    occasion: 'other',
    img: '/images/services/chef/occasion-feast.webp',
    title: 'Family feasts & gatherings',
    body: 'Big-table home cooking for 20+ — pujas, reunions, house parties',
  },
];

// cuisine value -> photo (drop-a-file convention; slug = kebab-case cuisine)
const cuisineImg = (cuisine: string) =>
  `/images/services/chef/cuisine-${cuisine.toLowerCase().replace(/\s+/g, '-')}.webp`;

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
        {OCCASIONS.map(({ icon, occasion, img, title, body }) => (
          <li key={title}>
            {/* Real interaction, not just a hover costume: every occasion leads
                into the booking form with its occasion pre-selected. */}
            <Link
              href={`/services/chef-on-demand/book?occasion=${occasion}`}
              className="group block overflow-hidden rounded-2xl border border-hairline bg-white shadow-card transition hover:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 active:scale-[0.99]"
            >
              <div className="relative h-36 overflow-hidden sm:h-40">
                <img
                  src={img}
                  alt=""
                  loading="lazy"
                  className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                />
              </div>
              <div className="flex items-start gap-3.5 p-4">
                <span
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-full border-2 border-hairline bg-bg text-accent-deep"
                  aria-hidden="true"
                >
                  <ArcticonIcon name={icon} className="h-5 w-5" />
                </span>
                <div>
                  <h3 className="text-[14px] font-bold text-ink">{title}</h3>
                  <p className="mt-0.5 text-[12px] leading-relaxed text-muted">{body}</p>
                </div>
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
      id="sample-menus"
      aria-label="Sample menus"
      className="relative mt-10 scroll-mt-4 overflow-hidden bg-ink py-10 lg:py-14"
    >
      {/* Warm ember ambiance in the dark section — decoration only. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/2 h-96 w-[42rem] -translate-x-1/2 rounded-full bg-[radial-gradient(circle,rgba(255,110,66,0.14)_0%,rgba(9,38,52,0)_70%)]"
      />
      <div className="relative mx-auto max-w-page px-6">
        <h2 className="text-[24px] font-extrabold leading-tight tracking-tight text-white">
          What your chef might cook
        </h2>
        <p className="mt-1.5 max-w-lg text-[13px] leading-relaxed text-white/70">
          Illustrative sample menus — your exact menu and price are fixed
          personally on the free call.
        </p>
        <div className="scrollbar-none -mx-6 mt-6 flex snap-x snap-mandatory gap-4 overflow-x-auto px-6 pb-1">
          {SAMPLE_MENUS.map((menu) => (
            <article
              key={menu.name}
              className="w-64 shrink-0 snap-start overflow-hidden rounded-2xl border border-white/10 bg-white/5 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
            >
              <div className="relative h-28">
                <img
                  src={cuisineImg(menu.cuisine)}
                  alt={`${menu.cuisine} dishes`}
                  loading="lazy"
                  className="absolute inset-0 h-full w-full object-cover"
                />
                {/* Blend the photo into the dark card */}
                <div
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-[rgb(9_38_52/0.9)] to-transparent"
                />
              </div>
              <div className="p-5 pt-3">
              <p className="text-[11px] font-extrabold uppercase tracking-[0.08em] text-accent">
                {menu.cuisine} · sample menu
              </p>
              <h3 className="mt-1 text-[16px] font-extrabold text-white">{menu.name}</h3>
              <ol className="mt-3 space-y-2">
                {menu.courses.map((course, i) => (
                  <li key={course} className="flex items-baseline gap-2.5 text-[12px] leading-snug text-white/80">
                    <span className="font-mono-utility text-[11px] font-bold text-accent" aria-hidden="true">
                      {String(i + 1).padStart(2, '0')}
                    </span>
                    {course}
                  </li>
                ))}
              </ol>
              <Link
                href={`/services/chef-on-demand/book?cuisine=${encodeURIComponent(menu.cuisine)}`}
                className="mt-4 inline-flex items-center gap-1 text-[12px] font-bold text-accent underline decoration-accent/40 underline-offset-4 transition hover:decoration-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                Request this menu style
              </Link>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
