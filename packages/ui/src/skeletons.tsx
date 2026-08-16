'use client';
import * as React from 'react';
import { cn } from './cn';

export interface SkeletonProps extends React.HTMLAttributes<HTMLDivElement> {
  shimmer?: boolean;
  rounded?: 'none' | 'sm' | 'md' | 'lg' | 'xl' | '2xl' | 'full';
}

const roundedMap = {
  none: 'rounded-none',
  sm: 'rounded-sm',
  md: 'rounded-md',
  lg: 'rounded-lg',
  xl: 'rounded-xl',
  '2xl': 'rounded-2xl',
  full: 'rounded-full',
};

/**
 * Base atomic Skeleton block with smooth shimmer wave or pulse animation.
 */
export function Skeleton({
  className,
  shimmer = true,
  rounded = 'lg',
  ...props
}: SkeletonProps) {
  return (
    <div
      className={cn(
        roundedMap[rounded] || 'rounded-lg',
        shimmer ? 'skeleton-shimmer' : 'animate-pulse bg-hairline/60',
        className,
      )}
      aria-hidden
      {...props}
    />
  );
}

/**
 * Skeleton for inline and paragraph text.
 */
export function SkeletonText({
  lines = 1,
  className,
  lastLineWidth = '60%',
}: {
  lines?: number;
  className?: string;
  lastLineWidth?: string;
}) {
  return (
    <div className={cn('space-y-2', className)} aria-hidden>
      {Array.from({ length: lines }).map((_, i) => (
        <Skeleton
          key={i}
          className="h-4 w-full"
          style={i === lines - 1 && lines > 1 ? { width: lastLineWidth } : undefined}
        />
      ))}
    </div>
  );
}

/**
 * Skeleton for circular or square avatars.
 */
export function SkeletonAvatar({
  size = 'md',
  shape = 'circle',
  className,
}: {
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  shape?: 'circle' | 'square';
  className?: string;
}) {
  const sizeClasses = {
    xs: 'h-6 w-6',
    sm: 'h-8 w-8',
    md: 'h-10 w-10',
    lg: 'h-12 w-12',
    xl: 'h-16 w-16',
  };

  return (
    <Skeleton
      rounded={shape === 'circle' ? 'full' : 'xl'}
      className={cn('shrink-0', sizeClasses[size], className)}
    />
  );
}

/**
 * Skeleton for interactive buttons.
 */
export function SkeletonButton({
  size = 'md',
  className,
}: {
  size?: 'sm' | 'md' | 'lg' | 'block';
  className?: string;
}) {
  const sizeClasses = {
    sm: 'h-8 w-20',
    md: 'h-10 w-28',
    lg: 'h-12 w-36',
    block: 'h-12 w-full',
  };

  return <Skeleton rounded="xl" className={cn(sizeClasses[size], className)} />;
}

/**
 * Generic container card skeleton.
 */
export function CardSkeleton({
  hasAvatar = false,
  lines = 3,
  className,
}: {
  hasAvatar?: boolean;
  lines?: number;
  className?: string;
}) {
  return (
    <div className={cn('card space-y-4 shadow-card', className)} role="status" aria-busy="true">
      <div className="flex items-center gap-3">
        {hasAvatar && <SkeletonAvatar size="md" />}
        <div className="min-w-0 flex-1 space-y-1.5">
          <Skeleton className="h-4 w-1/3" />
          <Skeleton className="h-3 w-1/4" />
        </div>
      </div>
      <SkeletonText lines={lines} />
    </div>
  );
}

/**
 * Service Card skeleton shaped specifically for catalog, browse, and landing page tiles.
 */
export function ServiceCardSkeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn('card space-y-3 shadow-card overflow-hidden', className)}
      role="status"
      aria-busy="true"
    >
      <Skeleton className="h-36 w-full rounded-xl" />
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <Skeleton className="h-3.5 w-20 rounded-full" />
          <Skeleton className="h-3.5 w-12 rounded-full" />
        </div>
        <Skeleton className="h-4.5 w-4/5" />
        <Skeleton className="h-3.5 w-2/3" />
      </div>
      <div className="flex items-center justify-between pt-2 border-t border-hairline/60">
        <Skeleton className="h-5 w-16" />
        <Skeleton className="h-8 w-20 rounded-lg" />
      </div>
    </div>
  );
}

/**
 * Booking Card skeleton shaped for customer & provider booking lists.
 */
export function BookingCardSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn('card space-y-3 shadow-card p-4', className)} role="status" aria-busy="true">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <SkeletonAvatar size="sm" shape="square" />
          <div className="space-y-1">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-3 w-20" />
          </div>
        </div>
        <Skeleton className="h-6 w-20 rounded-full" />
      </div>
      <div className="rounded-lg bg-bg/80 p-2.5 flex items-center justify-between">
        <Skeleton className="h-3.5 w-28" />
        <Skeleton className="h-4 w-16" />
      </div>
      <div className="flex gap-2 pt-1">
        <Skeleton className="h-9 flex-1 rounded-xl" />
        <Skeleton className="h-9 w-24 rounded-xl" />
      </div>
    </div>
  );
}

/**
 * List Item skeleton with icon/thumb, text details, and optional action pill.
 */
export function ListItemSkeleton({
  variant = 'list',
  className,
}: {
  variant?: 'list' | 'thread';
  className?: string;
}) {
  return (
    <div
      className={cn('card flex items-center gap-4 shadow-card p-4', className)}
      role="status"
      aria-busy="true"
    >
      <SkeletonAvatar size={variant === 'thread' ? 'md' : 'lg'} shape={variant === 'thread' ? 'circle' : 'square'} />
      <div className="min-w-0 flex-1 space-y-2">
        <Skeleton className="h-4 w-2/5" />
        <Skeleton className="h-3.5 w-3/4" />
      </div>
      {variant === 'list' && <Skeleton className="h-6 w-16 shrink-0 rounded-full" />}
    </div>
  );
}

/**
 * Form skeleton with labeled inputs and action button.
 */
export function FormSkeleton({
  fields = 3,
  className,
}: {
  fields?: number;
  className?: string;
}) {
  return (
    <div className={cn('card space-y-5 shadow-card p-5', className)} role="status" aria-busy="true">
      {Array.from({ length: fields }).map((_, i) => (
        <div key={i} className="space-y-2">
          <Skeleton className="h-3.5 w-24" />
          <Skeleton className="h-10 w-full rounded-xl" />
        </div>
      ))}
      <SkeletonButton size="block" className="mt-4" />
    </div>
  );
}

/**
 * Detail / Hero view skeleton.
 */
export function DetailSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn('space-y-5', className)} role="status" aria-busy="true">
      <Skeleton className="h-48 w-full rounded-2xl" />
      <div className="space-y-3">
        <div className="flex justify-between items-start gap-4">
          <div className="space-y-2 flex-1">
            <Skeleton className="h-6 w-1/2" />
            <Skeleton className="h-4 w-1/3" />
          </div>
          <Skeleton className="h-7 w-20 rounded-full" />
        </div>
        <SkeletonText lines={4} />
      </div>
      <div className="card grid grid-cols-2 gap-4 shadow-card p-4">
        <div className="space-y-1">
          <Skeleton className="h-3 w-16" />
          <Skeleton className="h-5 w-24" />
        </div>
        <div className="space-y-1">
          <Skeleton className="h-3 w-16" />
          <Skeleton className="h-5 w-24" />
        </div>
      </div>
    </div>
  );
}

/**
 * Profile & Account page skeleton.
 */
export function ProfileSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn('space-y-6', className)} role="status" aria-busy="true">
      <div className="card flex items-center gap-4 shadow-card p-5">
        <SkeletonAvatar size="xl" />
        <div className="space-y-2 flex-1">
          <Skeleton className="h-5 w-36" />
          <Skeleton className="h-3.5 w-48" />
          <Skeleton className="h-3 w-28" />
        </div>
      </div>
      <div className="card space-y-3 shadow-card p-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="flex items-center justify-between py-2 border-b border-hairline/40 last:border-0">
            <div className="flex items-center gap-3">
              <Skeleton className="h-5 w-5 rounded-md" />
              <Skeleton className="h-4 w-32" />
            </div>
            <Skeleton className="h-4 w-4 rounded-full" />
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Table / Data grid skeleton.
 */
export function TableSkeleton({
  rows = 5,
  cols = 4,
  className,
}: {
  rows?: number;
  cols?: number;
  className?: string;
}) {
  return (
    <div className={cn('card overflow-hidden shadow-card p-0', className)} role="status" aria-busy="true">
      <div className="bg-bg/80 px-4 py-3 border-b border-hairline flex gap-4">
        {Array.from({ length: cols }).map((_, i) => (
          <Skeleton key={i} className="h-4 flex-1" />
        ))}
      </div>
      <div className="divide-y divide-hairline">
        {Array.from({ length: rows }).map((_, r) => (
          <div key={r} className="px-4 py-3 flex gap-4 items-center">
            {Array.from({ length: cols }).map((_, c) => (
              <Skeleton key={c} className="h-4 flex-1" style={{ maxWidth: c === 0 ? '40%' : undefined }} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Route-level comprehensive placeholder with header and content variants.
 */
export function PageSkeleton({
  rows = 4,
  variant = 'list',
  withHeader = true,
  className,
}: {
  rows?: number;
  variant?: 'list' | 'thread' | 'tile' | 'detail' | 'cards' | 'form' | 'profile' | 'table';
  withHeader?: boolean;
  className?: string;
}) {
  const items = Array.from({ length: rows }, (_, i) => i);

  return (
    <div className={cn('space-y-4', className)} role="status" aria-busy="true">
      <span className="sr-only">Loading…</span>
      {withHeader && (
        <div className="space-y-2 mb-6">
          <Skeleton className="h-7 w-44" />
          <Skeleton className="h-4 w-64" />
        </div>
      )}

      {variant === 'detail' ? (
        <DetailSkeleton />
      ) : variant === 'form' ? (
        <FormSkeleton fields={rows} />
      ) : variant === 'profile' ? (
        <ProfileSkeleton />
      ) : variant === 'table' ? (
        <TableSkeleton rows={rows} />
      ) : variant === 'cards' ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((i) => (
            <ServiceCardSkeleton key={i} />
          ))}
        </div>
      ) : variant === 'tile' ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {items.map((i) => (
            <div key={i} className="card space-y-3 shadow-card">
              <Skeleton className="h-28 w-full rounded-xl" />
              <Skeleton className="h-4 w-3/5" />
              <Skeleton className="h-4 w-2/5" />
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((i) => (
            <ListItemSkeleton key={i} variant={variant === 'thread' ? 'thread' : 'list'} />
          ))}
        </div>
      )}
    </div>
  );
}
