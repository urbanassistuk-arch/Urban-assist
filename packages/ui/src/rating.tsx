'use client';
// Star rating display + interactive input with Hugeicons Animated micro-interactions.

import * as React from 'react';
import { StarIcon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { cn } from './cn';

export function RatingStars({
  value,
  size = 14,
  className,
  showValue = true,
}: {
  value: number;
  size?: number;
  className?: string;
  /** Set false when the surrounding layout already prints the numeral. */
  showValue?: boolean;
}) {
  return (
    <span
      role="img"
      className={cn('inline-flex items-center gap-0.5', className)}
      aria-label={`Rated ${value.toFixed(1)} of 5`}
    >
      {[1, 2, 3, 4, 5].map((n) => {
        const filled = n <= Math.round(value);
        return (
          <span
            key={n}
            className="inline-flex items-center justify-center transition-transform duration-base hover:scale-110"
          >
            <HugeiconsIcon
              icon={StarIcon}
              size={size}
              strokeWidth={filled ? 0 : 1.5}
              className={filled ? 'fill-accent text-accent' : 'text-hairline'}
            />
          </span>
        );
      })}
      {showValue && <span className="ml-1 font-mono-utility text-muted">{value.toFixed(1)}</span>}
    </span>
  );
}

export function RatingInput({
  value,
  onChange,
  size = 28,
}: {
  value: number;
  onChange: (v: number) => void;
  size?: number;
}) {
  const [hovered, setHovered] = React.useState<number | null>(null);
  const activeRating = hovered ?? value;

  return (
    <div className="flex items-center gap-1" onMouseLeave={() => setHovered(null)}>
      {[1, 2, 3, 4, 5].map((n) => {
        const filled = n <= activeRating;
        return (
          <button
            key={n}
            type="button"
            onClick={() => onChange(n)}
            onMouseEnter={() => setHovered(n)}
            className="tap p-1 transition-transform duration-fast ease-out-soft hover:scale-125 active:scale-95"
            aria-label={`${n} star${n > 1 ? 's' : ''}`}
          >
            <HugeiconsIcon
              icon={StarIcon}
              size={size}
              strokeWidth={filled ? 0 : 1.5}
              className={filled ? 'fill-accent text-accent' : 'text-muted/60 hover:text-muted'}
            />
          </button>
        );
      })}
    </div>
  );
}
