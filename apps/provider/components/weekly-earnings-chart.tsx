'use client';

import * as React from 'react';
import { Card } from '@urban-assist/ui';
import { pence } from '@urban-assist/lib';

export interface EarningsDayData {
  date: string;
  day: string;
  amountPence: number;
  heightPercent: number;
}

export interface WeeklyEarningsChartProps {
  data: EarningsDayData[];
  title?: string;
  subtitle?: string;
  className?: string;
  variant?: 'compact' | 'full';
  maxPence?: number;
}

export function WeeklyEarningsChart({
  data,
  title = 'Weekly earnings',
  subtitle = 'Last 7 days',
  className = '',
  variant = 'compact',
  maxPence,
}: WeeklyEarningsChartProps) {
  const isFull = variant === 'full';
  const computedMax = maxPence ?? Math.max(...data.map((d) => d.amountPence), 10000);

  return (
    <Card className={`border-0 bg-surface-sunk shadow-none rounded-2xl ${isFull ? '!p-6' : 'p-4'} ${className}`}>
      <div className="mb-4 flex items-center justify-between">
        <h2 className="font-display text-xs font-bold uppercase tracking-wider text-ink">{title}</h2>
        {subtitle && <span className="text-xs text-muted">{subtitle}</span>}
      </div>

      <div className={isFull ? 'h-48' : 'h-32'}>
        <div className="flex h-full items-end gap-3 border-b border-hairline pb-2">
          {isFull && (
            <div className="flex h-full flex-col justify-between pr-2 font-mono-utility text-caption text-muted">
              <span>{pence(computedMax)}</span>
              <span>{pence(Math.round(computedMax / 2))}</span>
              <span>{pence(0)}</span>
            </div>
          )}

          <div className="flex h-full flex-1 items-end justify-between gap-1 sm:gap-2">
            {data.map((bar, index) => (
              <div
                key={bar.date || bar.day}
                className="group relative flex h-full min-w-0 flex-1 flex-col items-center justify-end"
              >
                {/* Tooltip positioned safely above the bar without clipping */}
                <div
                  role="tooltip"
                  className="pointer-events-none absolute -top-8 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-md bg-ink px-2 py-1 font-mono-utility text-caption font-medium text-bg opacity-0 shadow-sm transition-opacity duration-fast group-hover:opacity-100"
                >
                  {pence(bar.amountPence)}
                </div>

                <div
                  className="w-full max-w-7 rounded-t bg-accent transition-[height] duration-base ease-out-soft group-hover:bg-ink"
                  style={{
                    height: `${Math.max(bar.heightPercent, 2)}%`,
                    transitionDelay: `${index * 40}ms`,
                  }}
                />
              </div>
            ))}
          </div>
        </div>

        <div className={`flex justify-between pt-2 font-mono-utility text-caption text-muted ${isFull ? 'pl-10' : 'px-1'}`}>
          {data.map((bar) => (
            <span key={bar.date || bar.day} className="flex-1 text-center">
              {bar.day}
            </span>
          ))}
        </div>
      </div>
    </Card>
  );
}
