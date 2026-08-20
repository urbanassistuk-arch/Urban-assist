import type { HomepageReview } from '../lib/homepage-data';
import { ReviewAvatar } from './review-avatar';
import { Reveal } from '@urban-assist/ui';
import { Star } from 'lucide-react';

interface TestimonialsProps {
  reviews: HomepageReview[];
  reviewsAreReal: boolean;
}

function Stars({ rating, size }: { rating: number; size: string }) {
  return (
    <div className="flex items-center gap-0.5" aria-label={`Rated ${rating} out of 5`}>
      {Array.from({ length: 5 }, (_, i) => (
        <Star
          key={i}
          className={`${size} fill-amber text-amber`}
          aria-hidden="true"
          strokeWidth={i < rating ? 0 : 1.5}
        />
      ))}
    </div>
  );
}

export function Testimonials({ reviews, reviewsAreReal }: TestimonialsProps) {
  if (reviews.length === 0) return null;

  const [featured, ...rest] = reviews;
  // With a single review the 3fr/2fr split leaves a dead right column — let the
  // featured quote own the row at a readable measure instead.
  const hasSide = rest.length > 0;

  return (
    <section className="bg-white py-16 lg:py-24">
      <div className="mx-auto max-w-page px-6">
        <p className="font-mono-utility text-[11px] font-semibold uppercase tracking-[0.14em] text-accent-deep">
          Reviews
        </p>
        <h2 className="mt-3 text-[30px] font-extrabold leading-tight tracking-tight text-ink lg:text-[36px]">
          Trusted in real homes
        </h2>
        {/* Provable claim only: reviews are created exclusively by customers
            after a completed booking — never a volume boast (honest-V1). The
            visible claim is gated on reviewsAreReal, exactly like the JSON-LD:
            fabricated fallbacks must not be presented as genuine. */}
        <p className="mt-2 max-w-[42ch] text-[14px] leading-relaxed text-muted">
          {reviewsAreReal
            ? 'Every review here is from a completed booking.'
            : 'Reviews appear after completed bookings.'}
        </p>

        <div className={`mt-10 grid gap-10 ${hasSide ? 'lg:grid-cols-[3fr_2fr]' : ''}`}>
          <Reveal>
            <figure
              className={`rounded-3xl bg-surface-sunk p-2 text-white shadow-card ${hasSide ? '' : 'max-w-2xl'}`}
            >
              <div className="rounded-2xl bg-ink p-8">
                <Stars rating={featured.rating} size="h-4 w-4" />
              <blockquote className="mt-4 text-[17px] leading-relaxed">
                {featured.comment}
              </blockquote>
              <figcaption className="mt-6 flex items-center gap-3">
                <ReviewAvatar name={featured.authorName} src={featured.avatarUrl} />
                <div>
                  <span className="block text-[14px] font-bold text-white">
                    {featured.authorName}
                  </span>
                  <span className="text-[12px] text-footer-muted">{featured.location}</span>
                </div>
              </figcaption>
              </div>
            </figure>
          </Reveal>

          {hasSide && (
          <div className="divide-y divide-hairline">
            {rest.slice(0, 2).map((r, i) => (
              <Reveal key={r.id} index={i}>
                <figure className="py-5 first:pt-0">
                  <Stars rating={r.rating} size="h-3.5 w-3.5" />
                  <blockquote className="mt-2 line-clamp-3 text-[13px] leading-relaxed text-charcoal">
                    {r.comment}
                  </blockquote>
                  <figcaption className="mt-3 flex items-center gap-2.5">
                    <ReviewAvatar name={r.authorName} src={r.avatarUrl} className="h-7 w-7 text-[10px]" />
                    <span className="text-[12px] font-bold text-ink">{r.authorName}</span>
                    <span className="text-[12px] text-muted">{r.location}</span>
                  </figcaption>
                </figure>
              </Reveal>
            ))}
          </div>
          )}
        </div>
      </div>
    </section>
  );
}
