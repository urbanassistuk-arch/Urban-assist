import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { ServiceImage } from '@urban-assist/ui';
import { grossPence, pence } from '@urban-assist/lib';
import type { HomepageService } from '../lib/homepage-data';

/** Returning-customer rail: the services you already had done, one tap from
    the booking flow. Renders above everything else because a returner's job
    is "the same again on Thursday", not "browse the catalogue".

    Links straight to /book/[serviceId] like the other three Book-again
    affordances (bookings list, booking detail, rating prompt) — same label,
    same destination, so the action means one thing across the app.

    Server component: the rail is a CSS scroll-snap row, no client JS. */
export function BookAgain({ services }: { services: HomepageService[] }) {
  if (services.length === 0) return null;

  return (
    <section className="bg-white py-6 lg:py-10" aria-labelledby="book-again-title">
      <div className="mx-auto max-w-page px-4 lg:px-6">
        <div className="mb-3 flex items-center justify-between gap-4">
          <h2
            id="book-again-title"
            className="text-[22px] font-extrabold leading-tight tracking-[-0.02em] text-ink lg:text-[26px]"
          >
            Book again
          </h2>
          <Link
            href="/bookings"
            className="tap shrink-0 rounded-lg border border-hairline bg-white px-3 py-1.5 text-[12px] font-bold text-ink transition hover:border-accent active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
          >
            All bookings
          </Link>
        </div>

        <ul className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 scrollbar-none lg:mx-0 lg:grid lg:grid-cols-3 lg:px-0 xl:grid-cols-4">
          {/* Card width: wide enough that a real service title fits at 390px;
              the 85% stop leaves the next card peeking as the swipe cue. */}
          {services.map((s) => (
            <li key={s.id} className="w-[min(85%,340px)] shrink-0 snap-start lg:w-auto">
              <Link
                href={`/book/${s.id}`}
                className="group flex h-full items-center gap-3 rounded-2xl border border-hairline bg-white p-2.5 transition hover:border-accent hover:shadow-card active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
              >
                <span className="relative block h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-bg [&_img]:transition-transform [&_img]:duration-base [&_img]:ease-out-soft group-hover:[&_img]:scale-110">
                  <ServiceImage slug={s.categorySlug} caption="" variant="card" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-bold leading-5 text-ink">
                    {s.title}
                  </span>
                  <span className="mt-0.5 flex items-center gap-1.5">
                    <span className="font-mono-utility text-[13px] font-extrabold text-ink">
                      {pence(grossPence(s.pricePence))}
                    </span>
                    <span className="truncate text-[11px] text-muted">{s.categoryName}</span>
                  </span>
                </span>
                <ArrowRight
                  className="h-4 w-4 shrink-0 text-accent-deep transition-transform duration-fast group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
