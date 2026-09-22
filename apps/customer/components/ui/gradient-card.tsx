'use client';

import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { ArrowRight } from 'lucide-react';

import { cn } from '@/lib/utils'; // shadcn/ui utility for merging classes

// Define variants for the card's overall style using cva
const cardVariants = cva(
  'relative flex flex-col justify-between h-full w-full overflow-hidden rounded-2xl shadow-sm transition-shadow duration-300 hover:shadow-lg border border-black/5',
  {
    variants: {
      gradient: {
        orange: 'bg-gradient-to-br from-orange-100 to-amber-200/50',
        gray: 'bg-gradient-to-br from-slate-100 to-slate-200/50',
        purple: 'bg-gradient-to-br from-purple-100 to-indigo-200/50',
        green: 'bg-gradient-to-br from-emerald-100 to-teal-200/50',
      },
      // `compact` is what makes four of these fit one row: at 1024px each
      // card is ~220px wide, and the default 32px padding plus a 24px title
      // leaves no room for the promise itself.
      size: {
        default: 'p-8',
        compact: 'p-6',
      },
    },
    defaultVariants: {
      gradient: 'gray',
      size: 'default',
    },
  },
);

// Badge dot tones resolve to the shared CSS vars — no hex in code.
const BADGE_TONE_VAR = {
  amber: 'var(--amber)',
  muted: 'var(--muted)',
  brand: 'var(--brand)',
  success: 'var(--success)',
} as const;

export type GradientCardBadgeTone = keyof typeof BADGE_TONE_VAR;

// Define the props interface for type safety and reusability
export interface GradientCardProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof cardVariants> {
  badgeText: string;
  badgeTone: GradientCardBadgeTone;
  title: string;
  description: string;
  ctaText?: string;
  ctaHref?: string;
  imageUrl: string;
}

const GradientCard = React.forwardRef<HTMLDivElement, GradientCardProps>(
  (
    {
      className,
      gradient,
      size,
      badgeText,
      badgeTone,
      title,
      description,
      ctaText,
      ctaHref,
      imageUrl,
      ...props
    },
    ref,
  ) => {
    const compact = size === 'compact';
    // `foreground` / `background` are not tokens in this project, so the
    // upstream text-foreground classes rendered as inherited colour with no
    // opacity step. Ink + muted are the real tokens and measure AA on every
    // gradient stop here.

    // K2: pure CSS hover (was framer-motion). The global reduced-motion clamp
    // covers this; no JS motion runtime ships for one gradient card.
    return (
      <div
        className="h-full transition-transform duration-base ease-out-soft hover:-translate-y-1 hover:scale-[1.03]"
        ref={ref}
      >
        <div className={cn(cardVariants({ gradient, size }), 'group', className)} {...props}>
          {/* Decorative background image with animation */}
          {imageUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={imageUrl}
              alt=""
              aria-hidden="true"
              loading="lazy"
              className={cn(
                'absolute pointer-events-none object-contain select-none transition-transform duration-base ease-out-soft group-hover:rotate-3 group-hover:scale-110',
                // Fixed size, not a fraction: at 1440 a half-width blob grew
                // to 160px and sat on top of the description.
                compact
                  ? '-right-5 -bottom-5 w-[104px] opacity-70'
                  : '-right-1/4 -bottom-1/4 w-3/4 opacity-80',
              )}
            />
          )}

          {/* Card Content */}
          <div className="z-10 flex flex-col h-full">
            {/* Badge */}
            <div
              className={cn(
                'inline-flex items-center gap-2 rounded-full bg-white/70 font-medium text-ink backdrop-blur-sm w-fit shadow-xs',
                compact ? 'mb-3 px-2.5 py-0.5 text-meta' : 'mb-4 px-3 py-1 text-body-sm',
              )}
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: `rgb(${BADGE_TONE_VAR[badgeTone]})` }}
              />
              {badgeText}
            </div>

            {/* Title and Description */}
            <div className="flex-grow">
              <h3
                className={cn(
                  'font-bold text-ink tracking-tight',
                  compact ? 'mb-1.5 text-title-xs leading-snug' : 'mb-2 text-2xl',
                )}
              >
                {title}
              </h3>
              <p
                className={cn(
                  'text-muted',
                  compact
                    ? 'text-meta leading-[1.45] max-w-[86%]'
                    : 'text-body-sm leading-relaxed max-w-xs',
                )}
              >
                {description}
              </p>
            </div>

            {/* Call to Action Link */}
            {ctaText && ctaHref && (
              <a
                href={ctaHref}
                className={cn(
                  // Vertical padding + a compensating negative bottom margin
                  // buy a 44px touch target without moving the visual baseline
                  // or growing the card — the bare text row measured 20px.
                  'group inline-flex min-h-12 items-center gap-2 py-4 -mb-4 font-semibold text-ink hover:opacity-80 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 rounded',
                  compact ? 'mt-1 text-body-sm' : 'mt-3 text-body-sm',
                )}
              >
                {ctaText}
                <ArrowRight
                  className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1"
                  aria-hidden="true"
                />
              </a>
            )}
          </div>
        </div>
      </div>
    );
  },
);
GradientCard.displayName = 'GradientCard';

export { GradientCard, cardVariants };
