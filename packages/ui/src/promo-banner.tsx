'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowRight01Icon, Tag01Icon, Copy01Icon, Tick02Icon } from '@hugeicons/core-free-icons';
import { AnimatedIcon } from './animated-icon';
import { cn } from './cn';

export interface PromoBannerProps {
  /** Main promotional headline (e.g. "Save 15% on your first booking") */
  title: string;
  /** Supporting description or terms */
  description?: string;
  /** Active promo code string (e.g. "WELCOME15") */
  code?: string;
  /** Tag pill above the headline (default: "Limited offer") */
  badge?: string;
  /** Target link for the CTA (default: "/services") */
  href?: string;
  /** CTA button label (default: "Book now") */
  ctaLabel?: string;
  /** Solid fill background style adhering to DESIGN-customer.md §2.4 (brand marine, ember-tint, or ink) */
  variant?: 'brand' | 'ember-tint' | 'ink';
  /** Optional extra class name */
  className?: string;
}

/**
 * Standardized single promo banner component for Urban Assist.
 * Adheres to DESIGN-customer.md §7: max one promo band per page,
 * real promo_codes only, WCAG AA contrast compliance (no white on Ember-500).
 */
export function PromoBanner({
  title,
  description,
  code,
  badge = 'Limited offer',
  href = '/services',
  ctaLabel = 'Book now',
  variant = 'brand',
  className,
}: PromoBannerProps) {
  const [copied, setCopied] = React.useState(false);

  const handleCopyCode = (e: React.MouseEvent) => {
    if (!code) return;
    e.preventDefault();
    e.stopPropagation();
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // Variant styling configurations
  const variantStyles = {
    // Marine-600 with white text (9.0:1 contrast)
    brand: {
      container: 'bg-brand text-white',
      badge: 'bg-white/15 text-white',
      desc: 'text-white/90',
      codeBox: 'bg-white/20 text-white hover:bg-white/30',
      cta: 'bg-accent text-on-accent hover:bg-accent-hover',
    },
    // Ember-100 tint with Ink text (14.5:1 contrast)
    'ember-tint': {
      container: 'bg-[rgb(var(--accent)/0.12)] border border-[rgb(var(--accent)/0.25)] text-ink',
      badge: 'bg-accent/20 text-accent-deep',
      desc: 'text-muted',
      codeBox: 'bg-white text-ink border border-hairline hover:border-accent',
      cta: 'bg-accent text-on-accent hover:bg-accent-hover',
    },
    // Ink-900 surface with Neutral text (15.3:1 contrast)
    ink: {
      container: 'bg-ink text-white',
      badge: 'bg-white/15 text-amber',
      desc: 'text-footer-muted',
      codeBox: 'bg-white/10 text-white hover:bg-white/20',
      cta: 'bg-accent text-on-accent hover:bg-accent-hover',
    },
  }[variant];

  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-2xl p-5 sm:p-6 shadow-sm transition active:scale-[0.99]',
        variantStyles.container,
        className,
      )}
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 flex-1">
          {badge && (
            <span
              className={cn(
                'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-mono-utility text-[10px] font-bold uppercase tracking-wider',
                variantStyles.badge,
              )}
            >
              <AnimatedIcon icon={Tag01Icon} size={12} variant="tilt" aria-hidden="true" />
              {badge}
            </span>
          )}

          <h3 className="mt-1.5 text-[16px] font-extrabold leading-snug sm:text-[18px]">
            {title}
          </h3>

          {description && (
            <p className={cn('mt-1 text-[13px] leading-relaxed', variantStyles.desc)}>
              {description}
            </p>
          )}

          {code && (
            <div className="mt-2.5 flex items-center gap-2">
              <span className="text-[12px] font-semibold opacity-90">Use code:</span>
              <button
                type="button"
                onClick={handleCopyCode}
                title="Click to copy code"
                className={cn(
                  'tap group inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-mono-utility text-[12px] font-bold transition active:scale-95',
                  variantStyles.codeBox,
                )}
              >
                <span>{code}</span>
                {copied ? (
                  <AnimatedIcon icon={Tick02Icon} size={14} variant="pop" className="text-success" aria-hidden="true" />
                ) : (
                  <AnimatedIcon icon={Copy01Icon} size={14} variant="bounce" className="opacity-70" aria-hidden="true" />
                )}
              </button>
            </div>
          )}
        </div>

        <div className="shrink-0 pt-1 sm:pt-0">
          <Link
            href={href}
            className={cn(
              'tap group inline-flex items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-[13px] font-bold shadow-sm transition active:scale-[0.98]',
              variantStyles.cta,
            )}
          >
            <span>{ctaLabel}</span>
            <AnimatedIcon icon={ArrowRight01Icon} size={16} strokeWidth={2.25} variant="slide-right" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </div>
  );
}
