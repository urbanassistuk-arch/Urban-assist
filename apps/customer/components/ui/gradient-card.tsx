'use client';

import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';

import { cn } from '@/lib/utils';

// 21st.dev gradient-card, kept as designed: saturated two-stop wash, colored
// badge dot, decorative graphic bleeding off the corner, lift on hover.
const cardVariants = cva(
  'relative flex flex-col justify-between h-full w-full overflow-hidden rounded-2xl p-8 shadow-sm transition-shadow duration-300 hover:shadow-lg',
  {
    variants: {
      gradient: {
        orange: 'bg-gradient-to-br from-orange-100 to-amber-200/50',
        gray: 'bg-gradient-to-br from-slate-100 to-slate-200/50',
        purple: 'bg-gradient-to-br from-purple-100 to-indigo-200/50',
        green: 'bg-gradient-to-br from-emerald-100 to-teal-200/50',
      },
    },
    defaultVariants: {
      gradient: 'gray',
    },
  },
);

export interface GradientCardProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof cardVariants> {
  badgeText: string;
  /** Hex colour for the badge dot, e.g. "#FF5733" */
  badgeColor: string;
  title: string;
  description: string;
  ctaText: string;
  ctaHref: string;
  imageUrl: string;
}

const GradientCard = React.forwardRef<HTMLDivElement, GradientCardProps>(
  (
    {
      className,
      gradient,
      badgeText,
      badgeColor,
      title,
      description,
      ctaText,
      ctaHref,
      imageUrl,
      ...props
    },
    ref,
  ) => {
    // Motion is opt-out, not removed: the lift and the graphic's drift are the
    // character of this card, but they collapse to static when the OS asks.
    const reduceMotion = useReducedMotion();

    const cardAnimation = {
      rest: { scale: 1, y: 0 },
      hover: reduceMotion ? { scale: 1, y: 0 } : { scale: 1.03, y: -4 },
    };

    const imageAnimation = {
      rest: { scale: 1, rotate: 0 },
      hover: reduceMotion ? { scale: 1, rotate: 0 } : { scale: 1.1, rotate: 3 },
    };

    return (
      <motion.div
        variants={cardAnimation}
        initial="rest"
        whileHover="hover"
        animate="rest"
        className="h-full"
        ref={ref}
      >
        <div className={cn(cardVariants({ gradient }), className)} {...props}>
          {/* Decorative graphic, bleeding off the bottom-right corner */}
          <motion.img
            src={imageUrl}
            alt=""
            aria-hidden="true"
            loading="lazy"
            variants={imageAnimation}
            transition={{ type: 'spring', stiffness: 400, damping: 15 }}
            className="pointer-events-none absolute -bottom-1/4 -right-1/4 w-3/4 select-none object-contain opacity-80"
          />

          <div className="relative z-10 flex h-full flex-col">
            {/* Badge */}
            <div className="mb-4 inline-flex w-fit items-center gap-2 rounded-full bg-white/70 px-3 py-1 text-[13px] font-semibold text-ink backdrop-blur-sm">
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: badgeColor }}
              />
              {badgeText}
            </div>

            {/* Title and description. text-foreground/text-muted-foreground are
                not tokens in this project — using the real ink/muted pair keeps
                the intended look and actually resolves. */}
            <div className="flex-grow">
              <h3 className="mb-2 text-2xl font-bold tracking-tight text-ink text-balance">
                {title}
              </h3>
              <p className="max-w-xs text-[14px] leading-relaxed text-muted text-pretty">
                {description}
              </p>
            </div>

            <a
              href={ctaHref}
              className="group mt-6 inline-flex w-fit items-center gap-2 text-sm font-semibold text-ink transition hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
            >
              {ctaText}
              <ArrowRight
                className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1"
                aria-hidden="true"
              />
            </a>
          </div>
        </div>
      </motion.div>
    );
  },
);
GradientCard.displayName = 'GradientCard';

export { GradientCard, cardVariants };
