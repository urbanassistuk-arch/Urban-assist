'use client';

import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';

import { cn, ArcticonIcon } from '@urban-assist/ui';

/* Tinted tile card, adapted from the 21st.dev gradient-card pattern.

   Reskinned to palette v2: the upstream variants (orange-100/amber, slate,
   purple/indigo, emerald/teal) are not this brand's colours, and purple in
   particular is the identity we explicitly do not use. Each variant below is
   a two-stop wash of ONE palette family, light enough that Ink body copy
   clears AA on every stop. */
const cardVariants = cva(
  'relative flex h-full w-full flex-col justify-between overflow-hidden rounded-2xl border border-hairline p-7 transition-shadow duration-base ease-out-soft hover:shadow-hero lg:p-8',
  {
    variants: {
      tone: {
        ember: 'bg-gradient-to-br from-accent/15 to-accent/5',
        marine: 'bg-gradient-to-br from-brand/12 to-brand/4',
        ink: 'bg-gradient-to-br from-surface-sunk to-white',
        sage: 'bg-gradient-to-br from-success/15 to-success/5',
      },
    },
    defaultVariants: { tone: 'ink' },
  },
);

export interface GradientCardProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof cardVariants> {
  badgeText: string;
  title: string;
  description: string;
  /** Arcticon glyph name, drawn large and faint as the card's watermark. */
  icon: string;
  /** Optional — omit for value props that have no destination. A card with a
      link to "#" is a dead end on a page whose job is trust. */
  ctaText?: string;
  ctaHref?: string;
}

const GradientCard = React.forwardRef<HTMLDivElement, GradientCardProps>(
  ({ className, tone, badgeText, title, description, icon, ctaText, ctaHref, ...props }, ref) => {
    const reduceMotion = useReducedMotion();

    return (
      <motion.div
        ref={ref}
        className="h-full"
        initial={false}
        whileHover={reduceMotion ? undefined : { y: -4 }}
        transition={{ type: 'spring', stiffness: 260, damping: 24 }}
      >
        <div className={cn(cardVariants({ tone }), 'group', className)} {...props}>
          {/* Watermark: the same flat Arcticon family the category tiles use, so
              the card belongs to this product. No external image host. */}
          <ArcticonIcon
            name={icon}
            aria-hidden
            className={cn(
              'pointer-events-none absolute -bottom-6 -right-6 h-40 w-40 text-ink/[0.07] transition-transform duration-base ease-out-soft',
              !reduceMotion && 'group-hover:scale-105',
            )}
          />

          <div className="relative flex h-full flex-col">
            <span className="mb-4 w-fit rounded-full bg-white/70 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.08em] text-ink backdrop-blur-sm">
              {badgeText}
            </span>

            <div className="flex-grow">
              <h3 className="mb-2 text-[20px] font-extrabold tracking-tight text-ink text-balance lg:text-[22px]">
                {title}
              </h3>
              <p className="max-w-[38ch] text-[14px] leading-relaxed text-muted text-pretty">
                {description}
              </p>
            </div>

            {ctaText && ctaHref && (
              <a
                href={ctaHref}
                className="mt-6 inline-flex w-fit items-center gap-2 text-[13px] font-bold text-accent-deep transition hover:text-accent-deep-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
              >
                {ctaText}
                <ArrowRight
                  className="h-4 w-4 transition-transform duration-fast group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </a>
            )}
          </div>
        </div>
      </motion.div>
    );
  },
);
GradientCard.displayName = 'GradientCard';

export { GradientCard, cardVariants };
