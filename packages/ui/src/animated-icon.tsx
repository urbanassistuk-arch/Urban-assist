'use client';

import * as React from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import { cn } from './cn';

export type IconAnimationVariant =
  | 'bounce'
  | 'spin'
  | 'spin-slow'
  | 'wiggle'
  | 'bell-ring'
  | 'pulse'
  | 'slide-right'
  | 'slide-left'
  | 'slide-up'
  | 'tilt'
  | 'pop'
  | 'draw'
  | 'none';

export interface AnimatedIconProps extends React.HTMLAttributes<HTMLSpanElement> {
  icon: any;
  altIcon?: any;
  showAlt?: boolean;
  variant?: IconAnimationVariant;
  trigger?: 'hover' | 'active' | 'loop' | 'manual';
  active?: boolean;
  size?: number | string;
  color?: string;
  strokeWidth?: number;
  className?: string;
  iconClassName?: string;
  'aria-hidden'?: boolean | 'true' | 'false';
  'aria-label'?: string;
}

const VARIANT_HOVER_CLASSES: Record<IconAnimationVariant, string> = {
  bounce: 'transition-transform duration-base ease-out-soft group-hover:-translate-y-0.5 group-hover:scale-110 hover:-translate-y-0.5 hover:scale-110 active:scale-95',
  spin: 'transition-transform duration-base ease-out-soft group-hover:rotate-90 hover:rotate-90',
  'spin-slow': 'animate-spin',
  wiggle: 'transition-transform duration-fast ease-out-soft group-hover:rotate-12 hover:rotate-12',
  'bell-ring': 'origin-top group-hover:animate-bell-ring hover:animate-bell-ring',
  pulse: 'transition-transform duration-base ease-out-soft group-hover:scale-110 hover:scale-110',
  'slide-right': 'transition-transform duration-base ease-out-soft group-hover:translate-x-1 hover:translate-x-1',
  'slide-left': 'transition-transform duration-base ease-out-soft group-hover:-translate-x-1 hover:-translate-x-1',
  'slide-up': 'transition-transform duration-base ease-out-soft group-hover:-translate-y-1 hover:-translate-y-1',
  tilt: 'transition-transform duration-base ease-out-soft group-hover:-rotate-12 hover:-rotate-12',
  pop: 'transition-transform duration-fast ease-out-soft group-hover:scale-125 hover:scale-125 active:scale-90',
  draw: 'transition-transform duration-fast ease-out-soft group-hover:scale-110 hover:scale-110',
  none: '',
};

const VARIANT_ACTIVE_CLASSES: Record<IconAnimationVariant, string> = {
  bounce: 'scale-105 -translate-y-0.5',
  spin: 'rotate-90',
  'spin-slow': 'animate-spin',
  wiggle: 'rotate-6',
  'bell-ring': 'animate-bell-ring origin-top',
  pulse: 'scale-105',
  'slide-right': 'translate-x-0.5',
  'slide-left': '-translate-x-0.5',
  'slide-up': '-translate-y-0.5',
  tilt: '-rotate-6',
  pop: 'scale-110',
  draw: 'scale-110',
  none: '',
};

export const AnimatedIcon = React.forwardRef<HTMLSpanElement, AnimatedIconProps>(
  (
    {
      icon,
      altIcon,
      showAlt = false,
      variant = 'bounce',
      trigger = 'hover',
      active = false,
      size = 20,
      color = 'currentColor',
      strokeWidth = 2,
      className,
      iconClassName,
      'aria-hidden': ariaHidden = true,
      'aria-label': ariaLabel,
      ...props
    },
    ref,
  ) => {
    const isHoverTrigger = trigger === 'hover';
    const isActiveTrigger = trigger === 'active' || active;
    const isLoopTrigger = trigger === 'loop' || variant === 'spin-slow';

    return (
      <span
        ref={ref}
        aria-hidden={ariaHidden}
        aria-label={ariaLabel}
        className={cn(
          'inline-flex shrink-0 items-center justify-center select-none transform-gpu',
          isHoverTrigger && VARIANT_HOVER_CLASSES[variant],
          isActiveTrigger && VARIANT_ACTIVE_CLASSES[variant],
          isLoopTrigger && variant === 'spin-slow' && 'animate-spin',
          className,
        )}
        {...props}
      >
        <HugeiconsIcon
          icon={icon}
          altIcon={altIcon}
          showAlt={showAlt}
          size={size}
          color={color}
          strokeWidth={strokeWidth}
          className={iconClassName}
        />
      </span>
    );
  },
);

AnimatedIcon.displayName = 'AnimatedIcon';
