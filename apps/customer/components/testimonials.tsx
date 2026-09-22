import type * as React from 'react';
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
    // role="img" is what makes the aria-label legal here: aria-label is
    // prohibited on a generic element, so without it the whole star row was
    // announced as five nameless icons.
    <div role="img" className="flex items-center gap-0.5" aria-label={`Rated ${rating} out of 5`}>
      {Array.from({ length: 5 }, (_, i) => {
        const filled = i < rating;
        return (
          <Star
            key={i}
            className={`${size} ${filled ? 'fill-amber text-amber' : 'fill-none text-hairline'}`}
            aria-hidden="true"
            strokeWidth={filled ? 0 : 1.5}
          />
        );
      })}
    </div>
  );
}

function ReviewCard({
  review,
  featured,
}: {
  review: HomepageReview;
  featured?: boolean;
}) {
  if (featured) {
    return (
      <figure className="w-[min(88vw,380px)] shrink-0 rounded-3xl bg-surface-sunk p-2 text-white shadow-card snap-start">
        <div className="rounded-2xl bg-ink p-8">
          <Stars rating={review.rating} size="h-4 w-4" />
          <blockquote className="mt-4 text-title-xs leading-relaxed">{review.comment}</blockquote>
          <figcaption className="mt-6 flex items-center gap-3">
            <ReviewAvatar name={review.authorName} src={review.avatarUrl} />
            <div>
              <span className="block text-body-sm font-bold text-white">{review.authorName}</span>
              <span className="text-meta text-footer-muted">{review.location}</span>
            </div>
          </figcaption>
        </div>
      </figure>
    );
  }

  return (
    <figure className="w-[min(80vw,320px)] shrink-0 rounded-2xl border border-hairline bg-bg p-6 snap-start">
      <Stars rating={review.rating} size="h-3.5 w-3.5" />
      <blockquote className="mt-3 line-clamp-4 text-body-sm leading-relaxed text-charcoal">
        {review.comment}
      </blockquote>
      <figcaption className="mt-4 flex items-center gap-2.5">
        <ReviewAvatar name={review.authorName} src={review.avatarUrl} className="h-8 w-8 text-caption" />
        <div>
          <span className="block text-body-sm font-bold text-ink">{review.authorName}</span>
          <span className="text-meta text-muted">{review.location}</span>
        </div>
      </figcaption>
    </figure>
  );
}

export function Testimonials({ reviews, reviewsAreReal }: TestimonialsProps) {
  if (reviews.length === 0) return null;

  const [featured, ...rest] = reviews;

  // Build two copies for the seamless marquee loop; aria-hidden on the dupe
  // so screen readers see each review once. On touch devices the marquee-track
  // utility disables the animation and falls back to manual snap-scroll, hiding
  // the duplicate set automatically via [aria-hidden='true'] { display: none }.
  const cards = (hidden: boolean) =>
    [
      <ReviewCard key={`${featured.id}-${hidden}`} review={featured} featured />,
      ...rest.map((r) => <ReviewCard key={`${r.id}-${hidden}`} review={r} />),
    ];

  return (
    <section className="bg-white py-12 lg:py-16 overflow-hidden">
      <Reveal>
        <div className="mx-auto max-w-page px-6">
          <h2 className="text-display-sm font-extrabold leading-tight tracking-tight text-ink lg:text-display">
            Trusted in real homes
          </h2>
          {/* Provable claim only: reviews are created exclusively by customers
              after a completed booking — never a volume boast (honest-V1). The
              visible claim is gated on reviewsAreReal, exactly like the JSON-LD:
              fabricated fallbacks must not be presented as genuine. */}
          <p className="mt-2 max-w-[42ch] text-body-sm leading-relaxed text-muted">
            {reviewsAreReal
              ? 'Every review here is from a completed booking.'
              : 'Reviews appear after completed bookings.'}
          </p>
        </div>
      </Reveal>

      {/* Marquee track: auto-scrolls on desktop (hover pauses), snap-scrolls on
          touch, collapses to static on reduced-motion — all handled by the
          marquee-track utility in globals.css. The --marquee-duration CSS var
          scales with the number of cards so wide lists don't blur past. */}
      <div
        className="mt-10 overflow-hidden"
        style={{ '--marquee-duration': `${Math.max(25, reviews.length * 8)}s` } as React.CSSProperties}
      >
        <div className="marquee-track scrollbar-none gap-5 px-6 lg:gap-6 lg:px-[max(1.5rem,calc((100vw-1440px)/2+1.5rem))]">
          {cards(false)}
          {/* Second copy for the seamless loop; hidden on touch (no loop there) */}
          <div aria-hidden="true" className="contents">
            {cards(true)}
          </div>
        </div>
      </div>
    </section>
  );
}
