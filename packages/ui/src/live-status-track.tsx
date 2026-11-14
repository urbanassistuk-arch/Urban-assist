'use client';
// The single signature element of the product (§5).
// A thin amber line with a travelling dot through the booking lifecycle.
// Respects prefers-reduced-motion: no motion, just a static progress bar.

import * as React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Tick02Icon, Loading03Icon } from '@hugeicons/core-free-icons';
import { AnimatedIcon } from './animated-icon';
import { cn } from './cn';

export type TrackStage =
  | 'finding'
  | 'matched'
  | 'on_the_way'
  | 'arrived'
  | 'in_progress'
  | 'completed';

const ORDER: TrackStage[] = [
  'finding',
  'matched',
  'on_the_way',
  'arrived',
  'in_progress',
  'completed',
];

const LABELS: Record<TrackStage, string> = {
  finding: 'Finding',
  matched: 'Provider Matched',
  on_the_way: 'On the way',
  arrived: 'Arrived at Location',
  in_progress: 'Service in Progress',
  completed: 'Completed',
};

// Six long labels do not fit six columns on a phone ("Arrived at Location" ran into
// "Service in Progress"). Narrow screens get one word each.
const SHORT_LABELS: Record<TrackStage, string> = {
  finding: 'Finding',
  matched: 'Matched',
  on_the_way: 'En route',
  arrived: 'Arrived',
  in_progress: 'Working',
  completed: 'Done',
};

export function LiveStatusTrack({
  stage,
  className,
  orientation = 'horizontal',
}: {
  stage: TrackStage;
  className?: string;
  orientation?: 'horizontal' | 'vertical';
}) {
  const reduce = useReducedMotion();
  const idx = ORDER.indexOf(stage);
  const pct = (idx / (ORDER.length - 1)) * 100;

  if (orientation === 'vertical') {
    return (
      <div className={cn('select-none pl-2', className)} role="status" aria-label={`Status: ${LABELS[stage]}`}>
        <div className="relative border-l-2 border-hairline ml-2 space-y-8 py-4">
          {/* filled portion */}
          <div
            className="absolute top-0 bottom-0 left-[-2px] border-l-2 border-accent transition duration-700"
            style={{ height: `${pct}%` }}
          />
          {ORDER.map((s, i) => {
            // The final step has nothing after it: reaching it is done, not "in progress".
            const done = i < idx || (i === idx && idx === ORDER.length - 1);
            const active = i === idx && !done;
            return (
              <div key={s} className="relative flex items-center pl-6">
                <div
                  className={cn(
                    'absolute -left-2 top-1/2 -translate-y-1/2 flex h-4 w-4 items-center justify-center rounded-full border-2',
                    done
                      ? 'border-accent bg-accent text-ink'
                      : active
                      ? 'border-accent bg-bg'
                      : 'border-hairline bg-bg'
                  )}
                >
                  {done && <AnimatedIcon icon={Tick02Icon} size={10} variant="pop" />}
                </div>
                <div className={cn("text-sm transition-colors", i <= idx ? "font-bold text-ink" : "text-muted")}>
                  {LABELS[s]}
                  {active && s === 'finding' && <AnimatedIcon icon={Loading03Icon} size={12} variant="spin-slow" trigger="loop" className="ml-2 inline text-accent" />}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // Horizontal variant
  return (
    <div className={cn('select-none', className)} role="status" aria-label={`Status: ${LABELS[stage]}`}>
      <div className="relative h-1.5 rounded-full bg-hairline">
        {/* filled portion */}
        <div
          className="absolute inset-y-0 left-0 rounded-full bg-accent transition duration-700"
          style={{ width: `${pct}%` }}
        />
        {/* nodes */}
        {ORDER.map((s, i) => {
          const done = i < idx || (i === idx && idx === ORDER.length - 1);
          const active = i === idx && !done;
          return (
            <div
              key={s}
              className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2"
              style={{ left: `${(i / (ORDER.length - 1)) * 100}%` }}
            >
              <div
                className={cn(
                  'flex h-4 w-4 items-center justify-center rounded-full border-2',
                  done
                    ? 'border-accent bg-accent text-ink'
                    : active
                    ? 'border-accent bg-bg'
                    : 'border-hairline bg-bg',
                )}
              >
                {done && <AnimatedIcon icon={Tick02Icon} size={10} variant="pop" />}
              </div>
            </div>
          );
        })}
        {/* travelling dot */}
        {!reduce && idx < ORDER.length - 1 && (
          <motion.div
            aria-hidden
            className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2"
            style={{ left: `${pct}%` }}
            animate={{ x: [0, 6, 0] }}
            transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
          >
            <span className="block h-2 w-2 rounded-full bg-accent shadow-[0_0_0_4px_rgb(var(--accent)/0.25)]" />
          </motion.div>
        )}
      </div>
      <div className="mt-3 grid grid-cols-6 gap-1 text-caption text-muted">
        {ORDER.map((s, i) => (
          <span
            key={s}
            className={cn(
              'text-center font-mono-utility',
              i <= idx && 'text-ink',
            )}
          >
            <span className="sm:hidden">{SHORT_LABELS[s]}</span>
            <span className="hidden sm:inline">{LABELS[s]}</span>
          </span>
        ))}
      </div>
      {stage === 'finding' && (
        <div className="mt-3 flex items-center gap-2 text-xs text-muted">
          <AnimatedIcon icon={Loading03Icon} size={14} variant="spin-slow" trigger="loop" className="text-accent" />
          Finding the best local professional for you…
        </div>
      )}
    </div>
  );
}

/**
 * Map a `bookings.status` value to a `TrackStage` for display.
 */
export function statusToStage(status: string): TrackStage {
  switch (status) {
    case 'pending_match':
      return 'finding';
    case 'assigned':
      return 'matched';
    case 'on_the_way':
      return 'on_the_way';
    case 'arrived':
      return 'arrived';
    case 'in_progress':
      return 'in_progress';
    case 'completed':
      return 'completed';
    default:
      return 'finding';
  }
}
