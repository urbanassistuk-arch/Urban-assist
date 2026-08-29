'use client';
// Chef profile cards + customer review carousel for the Chef on Demand
// landing page (S2). Both sections read founder-supplied content from
// lib/chef-content.ts and render NOTHING while it is empty — Honest-V1:
// no fabricated chefs, ratings or reviews. Fill the content file and these
// appear with no code changes.
import * as React from 'react';
import { Star } from 'lucide-react';
import { CHEF_PROFILES, CHEF_REVIEWS } from '@/lib/chef-content';

function Stars({ rating, label }: { rating: number; label: string }) {
  return (
    <span
      className="inline-flex items-center gap-0.5 text-[#C9A227]"
      role="img"
      aria-label={label}
    >
      {Array.from({ length: 5 }, (_, i) => (
        <Star
          key={i}
          className={`h-3.5 w-3.5 ${i < Math.round(rating) ? 'fill-current' : 'fill-none opacity-30'}`}
          aria-hidden="true"
        />
      ))}
    </span>
  );
}

export function ChefProfileCards() {
  const [open, setOpen] = React.useState<number | null>(null);
  if (CHEF_PROFILES.length === 0) return null;
  const selected = open != null ? CHEF_PROFILES[open] : null;

  return (
    <section aria-label="Meet our chefs">
      <h2 className="text-[24px] font-extrabold leading-tight tracking-tight text-ink">
        Meet our chefs
      </h2>
      <div className="scrollbar-none -mx-6 mt-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-6 pb-1">
        {CHEF_PROFILES.map((chef, i) => (
          <button
            key={chef.name}
            type="button"
            aria-expanded={open === i}
            onClick={() => setOpen((cur) => (cur === i ? null : i))}
            className={`tap w-56 shrink-0 snap-start rounded-2xl border-2 bg-white p-4 text-left shadow-card transition active:scale-[0.99] ${
              open === i ? 'border-[#C9A227]' : 'border-hairline'
            }`}
          >
            <img
              src={chef.photo}
              alt={chef.name}
              loading="lazy"
              className="h-16 w-16 rounded-full border-2 border-[#C9A227] object-cover"
            />
            <p className="mt-2.5 text-[14px] font-bold text-ink">{chef.name}</p>
            <p className="mt-0.5 flex items-center gap-1.5 text-[12px] font-semibold text-[#8A6D12]">
              <Stars rating={chef.rating} label={`Rated ${chef.rating} out of 5`} />
              {chef.rating.toFixed(1)}
            </p>
            <p className="mt-1 text-[12px] text-muted">
              {chef.specialty} · {chef.partiesCooked} parties cooked
            </p>
          </button>
        ))}
      </div>
      {selected && (
        <div className="mt-3 space-y-2 rounded-2xl border border-[#C9A227]/50 bg-[#FDF8EA] p-4">
          <p className="text-[12px] font-extrabold text-[#8A6D12]">
            What customers say about {selected.name}
          </p>
          {selected.reviews.map((r) => (
            <blockquote key={r.author} className="text-[13px] leading-relaxed text-ink">
              &ldquo;{r.quote}&rdquo;
              <footer className="mt-0.5 text-[11px] font-semibold text-muted">— {r.author}</footer>
            </blockquote>
          ))}
        </div>
      )}
    </section>
  );
}

export function ChefReviewCarousel() {
  if (CHEF_REVIEWS.length === 0) return null;

  return (
    <section aria-label="Customer reviews">
      <h2 className="text-[24px] font-extrabold leading-tight tracking-tight text-ink">
        From real parties
      </h2>
      <div className="scrollbar-none -mx-6 mt-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-6 pb-1">
        {CHEF_REVIEWS.map((review) => (
          <figure
            key={review.author}
            className="w-72 shrink-0 snap-start overflow-hidden rounded-2xl border border-hairline bg-white shadow-card"
          >
            {review.photo && (
              <img
                src={review.photo}
                alt=""
                loading="lazy"
                className="h-36 w-full object-cover"
              />
            )}
            <figcaption className="p-4">
              <Stars rating={review.rating} label={`Rated ${review.rating} out of 5`} />
              <blockquote className="mt-2 text-[13px] leading-relaxed text-ink">
                &ldquo;{review.quote}&rdquo;
              </blockquote>
              <p className="mt-2 text-[11px] font-semibold text-muted">— {review.author}</p>
            </figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}
