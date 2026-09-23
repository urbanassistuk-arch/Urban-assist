'use client';
import * as React from 'react';
import Link from 'next/link';
import { cva, type VariantProps } from 'class-variance-authority';
import { HugeiconsIcon } from '@hugeicons/react';
import { Folder01Icon, Alert02Icon, Loading03Icon } from '@hugeicons/core-free-icons';
import { cn } from './cn';

export const buttonStyles = cva(
  // No min-h-* here: `.tap` carries the 48px floor (min-width+min-height) and any
  // min-h-* in the base would tie against it at equal specificity — Tailwind v4
  // emits min-h-* AFTER tap's min-height, so the smaller value silently won
  // (every Button rendered 44px). Deliberate per-call-site overrides via twMerge
  // keep working; do not reintroduce a height class into this base string.
  // Disabled is a designed state, not a faded one. `opacity-40` measured 1.61:1
  // for the primary label against its own fill, and simply raising the opacity
  // does not fix it — fading composites label and fill toward the same
  // background, so their contrast collapses together (60% only reaches 2.34).
  // An explicit muted-on-sunk pair measures 5.59:1 and looks the same on every
  // variant, which is what "disabled" should read as.
  //
  // `pointer-events-none` stays deliberately: it is what suppresses hover and
  // active. Every variant changes background on hover, so without it a disabled
  // primary brightens under the pointer and promises a click it will not
  // honour. That false affordance is worse than the not-allowed cursor it
  // costs, which pointer-events:none cannot show anyway.
  'tap inline-flex items-center justify-center gap-2 rounded-xl text-sm font-bold transition active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:border-transparent disabled:bg-surface-sunk disabled:text-muted disabled:shadow-none disabled:pointer-events-none',
  {
    variants: {
      variant: {
        primary: 'bg-accent text-on-accent hover:bg-accent-hover',
        secondary: 'border-[1.5px] border-brand bg-white text-brand hover:bg-brand hover:text-white',
        outline: 'border border-hairline bg-white text-ink hover:bg-bg',
        ghost: 'text-ink hover:bg-hairline/40',
        danger: 'bg-danger text-bg hover:brightness-110',
        success: 'bg-success text-bg hover:brightness-110',
        soft: 'bg-hairline/70 text-ink hover:bg-hairline',
      },
      size: {
        sm: 'px-3 py-2 text-xs',
        md: 'px-4 py-2.5',
        lg: 'px-5 py-3 text-base',
        block: 'w-full px-5 py-3 text-base',
      },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonStyles> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => (
    <button ref={ref} className={cn(buttonStyles({ variant, size }), className)} {...props} />
  ),
);
Button.displayName = 'Button';

// Link styled as a button: use this instead of nesting <Button> inside
// <Link> (invalid interactive-in-interactive HTML). Same variant/size props.
export interface LinkButtonProps
  extends Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, 'href'>,
    VariantProps<typeof buttonStyles> {
  href: string;
}

export const LinkButton = React.forwardRef<HTMLAnchorElement, LinkButtonProps>(
  ({ className, variant, size, href, ...props }, ref) => (
    <Link ref={ref} href={href} className={cn(buttonStyles({ variant, size }), className)} {...props} />
  ),
);
LinkButton.displayName = 'LinkButton';

// --- Switch ------------------------------------------------------------
export interface SwitchProps {
  checked: boolean;
  onCheckedChange: (next: boolean) => void;
  label: string;
  disabled?: boolean;
  pending?: boolean;
  className?: string;
}

export const Switch = React.forwardRef<HTMLButtonElement, SwitchProps>(
  (
    {
      checked,
      onCheckedChange,
      label,
      disabled = false,
      pending = false,
      className,
      ...props
    },
    ref,
  ) => {
    const displayChecked = pending ? !checked : checked;
    const isDisabled = disabled || pending;

    return (
      <button
        ref={ref}
        type="button"
        role="switch"
        aria-checked={displayChecked}
        aria-label={label}
        disabled={isDisabled}
        onClick={() => {
          if (!isDisabled) onCheckedChange(!checked);
        }}
        className={cn(
          'tap inline-flex items-center justify-center rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50 disabled:pointer-events-none',
          className,
        )}
        {...props}
      >
        <span
          className={cn(
            'relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-base ease-out-soft',
            displayChecked ? 'bg-accent' : 'bg-hairline',
            isDisabled && 'cursor-not-allowed',
          )}
        >
          <span className="sr-only">{label}</span>
          <span
            aria-hidden="true"
            className={cn(
              'pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow-sm ring-0 transition-transform duration-base ease-out-soft',
              displayChecked ? 'translate-x-5' : 'translate-x-0',
            )}
          />
        </span>
      </button>
    );
  },
);
Switch.displayName = 'Switch';

// --- Input -------------------------------------------------------------
export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, ...p }, ref) => (
  <input
    ref={ref}
    className={cn(
      'tap w-full rounded-xl border border-hairline bg-white px-3.5 py-2.5 text-base placeholder:text-muted',
      'disabled:cursor-not-allowed disabled:border-hairline disabled:bg-surface-sunk disabled:text-muted disabled:placeholder:text-muted/70',
      'focus:border-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/30',
      className,
    )}
    {...p}
  />
));
Input.displayName = 'Input';

// --- Textarea ----------------------------------------------------------
export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...p }, ref) => (
  <textarea
    ref={ref}
    className={cn(
      'w-full rounded-xl border border-hairline bg-white px-3.5 py-2.5 text-base placeholder:text-muted focus:border-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/30',
      'disabled:cursor-not-allowed disabled:border-hairline disabled:bg-surface-sunk disabled:text-muted disabled:placeholder:text-muted/70',
      className,
    )}
    {...p}
  />
));
Textarea.displayName = 'Textarea';

// --- Select ------------------------------------------------------------
export const Select = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement>
>(({ className, ...p }, ref) => (
  <select
    ref={ref}
    className={cn(
      'tap w-full rounded-xl border border-hairline bg-white px-3.5 py-2.5 text-sm text-ink',
      'disabled:cursor-not-allowed disabled:border-hairline disabled:bg-surface-sunk disabled:text-muted disabled:placeholder:text-muted/70',
      'focus:border-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/30',
      className,
    )}
    {...p}
  />
));
Select.displayName = 'Select';

// --- Label / Field -----------------------------------------------------
export function Label({
  children,
  htmlFor,
  className,
}: {
  children: React.ReactNode;
  htmlFor?: string;
  className?: string;
}) {
  return (
    <label htmlFor={htmlFor} className={cn('text-xs font-medium text-muted', className)}>
      {children}
    </label>
  );
}

export function Field({
  label,
  hint,
  error,
  htmlFor,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  htmlFor?: string;
  children: React.ReactNode;
}) {
  // Associate the label with the control it describes. Every Field in the
  // product rendered a visible label that assistive tech could not connect
  // to its input; when the child is a single element we give it a generated
  // id (unless it brought its own) and point the label at it.
  const autoId = React.useId();
  const child = React.isValidElement(children)
    ? (children as React.ReactElement<{
        id?: string;
        'aria-describedby'?: string;
        'aria-invalid'?: boolean;
      }>)
    : null;
  const controlId = htmlFor ?? child?.props.id ?? (child ? autoId : undefined);
  const hintId = hint && controlId ? `${controlId}-hint` : undefined;
  const errorId = error && controlId ? `${controlId}-error` : undefined;
  const describedBy = [child?.props['aria-describedby'], errorId ?? hintId]
    .filter(Boolean)
    .join(' ') || undefined;
  const content = child
    ? React.cloneElement(child, {
        id: child.props.id ?? controlId,
        'aria-describedby': describedBy,
        'aria-invalid': error ? true : child.props['aria-invalid'],
      })
    : children;
  return (
    <div className="space-y-1.5">
      <Label htmlFor={controlId}>{label}</Label>
      {content}
      {hint && !error && <p id={hintId} className="text-xs text-muted">{hint}</p>}
      {/* role="alert" so the message is spoken when it appears. aria-describedby
          alone only reads it if focus returns to the control, which it does not
          after a failed submit. */}
      {error && (
        <p id={errorId} role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

// --- Card --------------------------------------------------------------
export function Card({ className, ...p }: React.HTMLAttributes<HTMLDivElement>) {
  // Default padding + elevation so bare <Card> never renders content flush to
  // its border. cn() = tailwind-merge, so any p-*/shadow-* a caller passes wins.
  return <div className={cn('card p-5 shadow-card', className)} {...p} />;
}

// --- Badge -------------------------------------------------------------
const badgeStyles = cva(
  'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-caption font-medium',
  {
    variants: {
      tone: {
        // -deep text variants: accent/success/amber pass AA only as fills or
        // large bold text, and badge text is 11px. success goes one step past
        // that to -deeper: -deep clears 4.5:1 on white and --bg but only
        // manages 4.34 on the sage tint this badge actually sits on.
        accent: 'bg-accent/15 text-accent-deep-hover',
        success: 'bg-success/15 text-success-deeper',
        danger: 'bg-danger/15 text-[color:rgb(var(--danger))]',
        muted: 'bg-hairline/60 text-muted',
        ink: 'bg-ink text-bg',
        /** Solid Ember fill, Ink text (house contrast rule) — editorial
            "Premium" / "Browse" chips on art tiles. */
        'accent-solid': 'bg-accent text-on-accent',
        /** Amber — in-progress / on-the-way (DESIGN §8). -deeper, not -deep:
            amber-deep measures 4.44:1 on the amber tint over --bg (16px badge). */
        warning: 'bg-[rgb(var(--amber)/0.18)] text-amber-deeper',
      },
    },
    defaultVariants: { tone: 'muted' },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeStyles> {}

export function Badge({ className, tone, ...p }: BadgeProps) {
  return <span className={cn(badgeStyles({ tone }), className)} {...p} />;
}

// --- EmptyState --------------------------------------------------------
/**
 * The spot illustrations shipped in the CUSTOMER app's `/images/empty/`.
 *
 * This union is the manifest: tsc rejects a name that was never drawn, so
 * there is no runtime `Set` to keep in sync. Deliberately opt-in with **no
 * default** — provider and admin render EmptyState too and have no
 * `images/empty/` folder, so a default would 404 on every empty list they show.
 */
export type EmptyArt =
  | 'no-bookings'
  | 'no-cart'
  | 'no-messages'
  | 'no-notifications'
  | 'no-results'
  | 'no-reviews'
  | 'not-found';

export function EmptyState({
  title,
  description,
  action,
  icon,
  art,
  illustration,
  as: TitleTag = 'h3',
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
  icon?: React.ReactNode;
  /** Customer-app spot illustration. Replaces the icon tile entirely. */
  art?: EmptyArt;
  /**
   * Custom large illustration (e.g. a local Koboyo SVG). Rendered in place
   * of `art` at the same scale — decorative, so the title carries the meaning.
   * Takes precedence over `art` when both are passed.
   */
  illustration?: React.ReactNode;
  /**
   * Heading level for the title. Defaults to h3, which is right when the page
   * already has an h1. On a page whose only content IS the empty state, pass
   * `as="h1"` — otherwise the page ships with no h1 at all.
   */
  as?: 'h1' | 'h2' | 'h3';
}) {
  return (
    <div className="card flex flex-col items-center justify-center gap-5 py-12 text-center border border-hairline bg-white rounded-xl shadow-card">
      {illustration ? (
        /* Local illustration asset (e.g. Koboyo SVG in the provider app).
           Same frame role as `art`: decorative, title carries the meaning. */
        <span aria-hidden="true" className="flex justify-center text-brand">
          {illustration}
        </span>
      ) : art ? (
        /* The illustration is the frame — no tile, no border, no pulse behind
           it. A 640×640 drawing squeezed into the 96px icon tile reads as a
           thumbnail of itself. Decorative: the title carries the meaning, so
           alt is empty rather than a second announcement of it.
           Plain <img>, not next/image, for the same reason service-image.tsx
           gives — it keeps the drop-a-file convention working. */
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`/images/empty/${art}.webp`}
          alt=""
          width={160}
          height={160}
          loading="lazy"
          className="h-40 w-40 select-none"
        />
      ) : (
        /* Floating Box Illustration */
        <div className="relative flex h-24 w-24 items-center justify-center rounded-2xl bg-amber/10 border border-amber/25 transition-transform duration-base hover:-translate-y-1">
          {icon ? (
            icon
          ) : (
            <HugeiconsIcon
              icon={Folder01Icon}
              size={48}
              strokeWidth={1.5}
              className="text-amber-deep transition-transform duration-base group-hover:scale-110"
            />
          )}
          <span className="absolute bottom-1.5 h-1.5 w-12 rounded-full bg-ink/5 blur-[2px] animate-pulse" />
        </div>
      )}
      <div className="space-y-1">
        <TitleTag className="font-display text-lg font-bold text-ink">{title}</TitleTag>
        {description && <p className="max-w-sm text-sm text-muted">{description}</p>}
      </div>
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

// --- Spinner -----------------------------------------------------------
/** Inline busy indicator for buttons and short waits. Content areas get Skeleton. */
export function Spinner({ className, label }: { className?: string; label?: string }) {
  return (
    <>
      <HugeiconsIcon
        icon={Loading03Icon}
        size={16}
        strokeWidth={2}
        className={cn('animate-spin', className)}
        aria-hidden
      />
      {label && <span className="sr-only">{label}</span>}
    </>
  );
}

// --- ErrorState --------------------------------------------------------
/**
 * "We could not load this" — deliberately *not* EmptyState. An empty list and a
 * failed fetch are different facts and must never look the same.
 */
export function ErrorState({
  title = 'Could not load this',
  description = 'Something went wrong on our side. Your data is safe.',
  onRetry,
  retryHref,
  art = false,
  as: TitleTag = 'h3',
}: {
  title?: string;
  description?: string;
  onRetry?: () => void;
  retryHref?: string;
  /**
   * Render the customer app's `/images/empty/error.webp` instead of the danger
   * glyph. Opt-in and off by default for the same reason as EmptyState's `art`:
   * admin renders ErrorState and has no `images/empty/` folder.
   */
  art?: boolean;
  /**
   * Heading level for the title. Defaults to h3, mirroring EmptyState.
   */
  as?: 'h1' | 'h2' | 'h3';
}) {
  return (
    <div
      role="alert"
      className="card flex flex-col items-center gap-4 border border-danger/30 bg-white py-10 text-center shadow-card"
    >
      {art ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src="/images/empty/error.webp"
          alt=""
          width={160}
          height={160}
          loading="lazy"
          className="h-40 w-40 select-none"
        />
      ) : (
        <span className="grid h-12 w-12 place-items-center rounded-full bg-danger/10 text-danger transition-transform duration-fast hover:rotate-12">
          <HugeiconsIcon
            icon={Alert02Icon}
            size={26}
            strokeWidth={2}
            className="text-danger"
          />
        </span>
      )}
      <div className="space-y-1">
        <TitleTag className="font-display text-lg font-bold text-ink">{title}</TitleTag>
        <p className="mx-auto max-w-sm text-sm text-muted">{description}</p>
      </div>
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry}>
          Try again
        </Button>
      )}
      {!onRetry && retryHref && (
        <a
          href={retryHref}
          className="tap inline-flex items-center rounded-xl border border-hairline px-4 py-2 text-sm font-medium text-ink hover:bg-bg"
        >
          Try again
        </a>
      )}
    </div>
  );
}

// Skeletons live in ./skeletons and are re-exported by the barrel (index.ts).
// Do NOT `export *` from here: a `use client` module's export map is read
// statically by Next's RSC loader, and a star re-export makes it give up — every
// named export of this file then resolves to undefined inside Server Components.

