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
  const refs = React.useRef<(HTMLButtonElement | null)[]>([]);

  // Radio-group semantics with a roving tabindex: one Tab stop, arrows move
  // between stars, Space/Enter selects. Nothing is chosen yet → the first star
  // is the tab stop.
  const tabStop = value > 0 ? value : 1;

  const onKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, n: number) => {
    let next: number | null = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') next = n === 5 ? 1 : n + 1;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') next = n === 1 ? 5 : n - 1;
    else if (e.key === 'Home') next = 1;
    else if (e.key === 'End') next = 5;
    else if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      onChange(n);
      return;
    }
    if (next === null) return;
    e.preventDefault();
    onChange(next);
    refs.current[next - 1]?.focus();
  };

  return (
    <div
      role="radiogroup"
      aria-label="Rating"
      className="flex items-center gap-1"
      onMouseLeave={() => setHovered(null)}
    >
      {[1, 2, 3, 4, 5].map((n) => {
        const filled = n <= activeRating;
        return (
          <button
            key={n}
            ref={(el) => {
              refs.current[n - 1] = el;
            }}
            type="button"
            role="radio"
            aria-checked={value === n}
            tabIndex={n === tabStop ? 0 : -1}
            onClick={() => onChange(n)}
            onKeyDown={(e) => onKeyDown(e, n)}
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
