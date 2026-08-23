'use client';
/**
 * Dialog + BottomSheet, both built on the native <dialog> element.
 *
 * showModal() gives us the focus trap, Esc-to-close, inert background and the
 * top-layer stacking for free — every one of which the two hand-rolled overlays
 * this replaces got wrong. We only add: backdrop-click, body scroll lock, and
 * the sheet-vs-centred presentation.
 */
import * as React from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import { Cancel01Icon } from '@hugeicons/core-free-icons';
import { cn } from './cn';
import { project, rubberband, spring, type SpringHandle } from './spring';

export interface OverlayProps {
  open: boolean;
  onClose: () => void;
  /** Rendered as the heading and wired to aria-labelledby. */
  title?: React.ReactNode;
  description?: React.ReactNode;
  children: React.ReactNode;
  /** Pinned footer (actions). Carries the safe-area inset. */
  footer?: React.ReactNode;
  className?: string;
  /** Hide the ✕ — use for flows that must be resolved, not dismissed. */
  hideClose?: boolean;
  /** Esc / backdrop cannot dismiss. */
  dismissible?: boolean;
}

// Module-level count, not per-overlay save/restore: a confirm opened from inside
// a sheet used to capture 'hidden' as "previous" and restore it on close, leaving
// the page unscrollable. Lock on first open, release on last close.
let scrollLocks = 0;

function useDialog(open: boolean, onClose: () => void, dismissible: boolean) {
  const ref = React.useRef<HTMLDialogElement>(null);

  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    else if (!open && el.open) el.close();
  }, [open]);

  React.useEffect(() => {
    if (!open) return;
    if (++scrollLocks === 1) document.body.style.overflow = 'hidden';
    return () => {
      if (--scrollLocks === 0) document.body.style.overflow = '';
    };
  }, [open]);

  const onCancel = (e: React.SyntheticEvent<HTMLDialogElement>) => {
    e.preventDefault(); // let React own `open`, not the DOM
    if (dismissible) onClose();
  };

  const onBackdropClick = (e: React.MouseEvent<HTMLDialogElement>) => {
    if (dismissible && e.target === ref.current) onClose();
  };

  return { ref, onCancel, onBackdropClick };
}

/** Below this the sheet is a sheet; at `lg`+ it is a centred dialog and is not draggable. */
const SHEET_QUERY = '(max-width: 1023px)';
/** Fraction of the panel the gesture must be *projected* past to dismiss. */
const DISMISS_FRACTION = 0.4;
/** A downward flick this fast dismisses regardless of distance travelled. */
const DISMISS_VELOCITY = 700; // px/s

/**
 * Drag-to-dismiss for the mobile sheet.
 *
 * Four things make this feel like a real object rather than a slider:
 *   1:1 tracking      the panel stays glued to the finger, offset from where it
 *                     was actually grabbed.
 *   momentum          release is projected forward (project()) so a flick throws
 *                     the sheet; we choose the target the gesture was aiming at,
 *                     not the one it happened to be nearest.
 *   velocity handoff  the spring starts at the finger's exact release speed, so
 *                     there is no seam between dragging and animating.
 *   interruptibility  grabbing a sheet mid-flight stops the spring and resumes
 *                     from its live value — no jump, no waiting for it to finish.
 *
 * Transform is written straight to the node. Routing 1:1 drag through React
 * state would put a render between the finger and the pixels.
 */
function useSheetDrag(enabled: boolean, open: boolean, onClose: () => void) {
  const panelRef = React.useRef<HTMLDivElement>(null);
  const animation = React.useRef<SpringHandle | null>(null);
  const drag = React.useRef<{
    pointerId: number;
    startY: number;
    startOffset: number;
    history: { y: number; t: number }[];
  } | null>(null);

  const setY = (y: number) => {
    const el = panelRef.current;
    if (el) el.style.transform = y === 0 ? '' : `translate3d(0, ${y}px, 0)`;
  };

  const currentY = () => {
    const el = panelRef.current;
    if (!el) return 0;
    // The *presentation* value, not the logical one — this is what makes an
    // interrupted animation resume from where the eye last saw it.
    const m = new DOMMatrixReadOnly(getComputedStyle(el).transform);
    return m.m42 || 0;
  };

  // A fresh open must not inherit the transform the last dismissal ended on.
  React.useEffect(() => {
    if (open) {
      animation.current?.stop();
      animation.current = null;
      setY(0);
    }
  }, [open]);

  React.useEffect(
    () => () => {
      animation.current?.stop();
    },
    [],
  );

  if (!enabled) return { panelRef, dragHandlers: {} as React.HTMLAttributes<HTMLElement> };

  const onPointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if (e.button !== 0) return;
    // Let the close button be a button.
    if ((e.target as HTMLElement).closest('button,a,input,select,textarea')) return;
    if (!window.matchMedia(SHEET_QUERY).matches) return;

    const live = animation.current?.stop();
    animation.current = null;

    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = {
      pointerId: e.pointerId,
      startY: e.clientY,
      startOffset: live?.value ?? currentY(),
      history: [{ y: e.clientY, t: performance.now() }],
    };
  };

  const onPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.pointerId) return;
    const height = panelRef.current?.offsetHeight ?? 1;
    const raw = d.startOffset + (e.clientY - d.startY);
    // Up is a boundary, not a direction of travel: resist instead of hard-stopping.
    setY(raw < 0 ? -rubberband(-raw, height) : raw);

    d.history.push({ y: e.clientY, t: performance.now() });
    if (d.history.length > 6) d.history.shift();
  };

  const endDrag = (e: React.PointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.pointerId) return;
    drag.current = null;

    const height = panelRef.current?.offsetHeight ?? 1;
    const y = currentY();

    // Velocity over the recent history, not the last event: a single frame at
    // the end of a gesture is noise, and a pause before release should read as
    // a deliberate stop rather than inheriting speed from 200ms ago.
    const now = performance.now();
    const recent = d.history.filter((p) => now - p.t < 120);
    const first = recent[0] ?? d.history[0];
    const span = now - (first?.t ?? now);
    const velocity = span > 0 ? ((e.clientY - (first?.y ?? e.clientY)) / span) * 1000 : 0;

    const projected = y + project(velocity);
    const dismiss = velocity > DISMISS_VELOCITY || projected > height * DISMISS_FRACTION;

    animation.current = spring({
      from: y,
      to: dismiss ? height : 0,
      velocity,
      // Bounce is earned by the momentum the user supplied. Snapping back to
      // rest carries none, so it settles clean.
      damping: dismiss ? 0.85 : 1,
      response: 0.3,
      onFrame: setY,
      onRest: () => {
        animation.current = null;
        if (dismiss) onClose();
      },
    });
  };

  return {
    panelRef,
    dragHandlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: endDrag,
      onPointerCancel: endDrag,
      style: { touchAction: 'none' },
    } as React.HTMLAttributes<HTMLElement>,
  };
}

function Shell({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  className,
  hideClose,
  dismissible = true,
  sheet,
}: OverlayProps & { sheet: boolean }) {
  const { ref, onCancel, onBackdropClick } = useDialog(open, onClose, dismissible);
  const titleId = React.useId();
  // A sheet that cannot be dismissed must not be draggable — offering the
  // gesture and then refusing it is worse than not offering it.
  const { panelRef, dragHandlers } = useSheetDrag(sheet && dismissible, open, onClose);

  return (
    <dialog
      ref={ref}
      onCancel={onCancel}
      onClick={onBackdropClick}
      aria-labelledby={title ? titleId : undefined}
      className={cn(
        'backdrop:bg-ink/40 backdrop:backdrop-blur-[2px] open:animate-fade-in',
        // reset UA styles
        'm-0 max-h-none max-w-none border-0 bg-transparent p-0 text-charcoal',
        sheet
          ? 'fixed inset-x-0 bottom-0 top-auto w-full lg:inset-0 lg:m-auto lg:h-fit lg:w-[28rem]'
          : 'fixed inset-0 m-auto h-fit w-[min(28rem,calc(100vw-2rem))]',
      )}
    >
      <div
        ref={panelRef}
        className={cn(
          'flex max-h-[85dvh] flex-col overflow-hidden bg-white shadow-hero',
          sheet
            ? 'rounded-t-2xl animate-sheet-up lg:rounded-2xl lg:animate-fade-in'
            : 'rounded-2xl animate-fade-in',
          className,
        )}
      >
        {/* Grabber + header are the drag zone. The scrollable body is not: a
            sheet you cannot scroll without dismissing is worse than one you
            cannot drag at all. */}
        <div {...(sheet ? dragHandlers : {})}>
          {sheet && (
            <div className="flex cursor-grab justify-center pt-2.5 active:cursor-grabbing lg:hidden" aria-hidden>
              <span className="h-1 w-10 rounded-full bg-hairline" />
            </div>
          )}
          {(title || !hideClose) && (
            <div className="flex items-start justify-between gap-3 px-5 pb-3 pt-4">
              <div className="min-w-0">
                {title && (
                  <h2 id={titleId} className="font-display text-lg font-bold text-ink">
                    {title}
                  </h2>
                )}
                {description && <p className="mt-1 text-sm text-muted">{description}</p>}
              </div>
              {!hideClose && (
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close"
                  className="tap -mr-2 -mt-2 grid shrink-0 place-items-center rounded-xl text-muted transition duration-fast hover:bg-hairline/40 hover:text-ink"
                >
                  <HugeiconsIcon
                    icon={Cancel01Icon}
                    size={20}
                    strokeWidth={2}
                    className="transition-transform duration-fast hover:rotate-90"
                  />
                </button>
              )}
            </div>
          )}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5">{children}</div>
        {footer && (
          <div className="safe-pb border-t border-hairline bg-white px-5 pt-3 lg:pb-3">
            {footer}
          </div>
        )}
      </div>
    </dialog>
  );
}

/** Centred modal. Confirmations and short decisions only. */
export function Dialog(props: OverlayProps) {
  return <Shell {...props} sheet={false} />;
}

/** Bottom sheet under `lg`, centred dialog at `lg`+. Pickers, filters, breakdowns. */
export function BottomSheet(props: OverlayProps) {
  return <Shell {...props} sheet />;
}

export interface ConfirmOptions {
  title: string;
  description?: string;
  /** Defaults to "Confirm". */
  confirmLabel?: string;
  cancelLabel?: string;
  /** Destructive actions get the danger button. */
  destructive?: boolean;
}

/**
 * Promise-based confirmation, so `window.confirm` can go.
 *
 * Native confirm is unstyleable, blocks the whole tab, and reads the raw origin
 * to the user — for "delete your account permanently" that is the worst possible
 * presentation of the most serious action in the app.
 *
 *   const [confirm, confirmDialog] = useConfirm();
 *   if (!(await confirm({ title: 'Delete your account?' }))) return;
 *   …
 *   return (<>{confirmDialog}…</>);
 */
export function useConfirm() {
  const [opts, setOpts] = React.useState<ConfirmOptions | null>(null);
  const resolve = React.useRef<((ok: boolean) => void) | null>(null);

  const settle = React.useCallback((ok: boolean) => {
    resolve.current?.(ok);
    resolve.current = null;
    setOpts(null);
  }, []);

  const confirm = React.useCallback(
    (o: ConfirmOptions) =>
      new Promise<boolean>((res) => {
        resolve.current = res;
        setOpts(o);
      }),
    [],
  );

  const element = (
    <Dialog
      open={opts !== null}
      onClose={() => settle(false)}
      title={opts?.title}
      description={opts?.description}
      footer={
        <div className="flex gap-2">
          <ButtonLike onClick={() => settle(false)} variant="outline">
            {opts?.cancelLabel ?? 'Cancel'}
          </ButtonLike>
          <ButtonLike
            onClick={() => settle(true)}
            variant={opts?.destructive ? 'danger' : 'primary'}
          >
            {opts?.confirmLabel ?? 'Confirm'}
          </ButtonLike>
        </div>
      }
    >
      {null}
    </Dialog>
  );

  return [confirm, element] as const;
}

// Local button so overlay.tsx does not import primitives.tsx (which imports cn
// from here-adjacent modules); same visual vocabulary, no cycle.
function ButtonLike({
  children,
  onClick,
  variant,
}: {
  children: React.ReactNode;
  onClick: () => void;
  variant: 'outline' | 'primary' | 'danger';
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'tap flex-1 rounded-xl px-4 py-2.5 text-sm font-medium transition duration-fast',
        variant === 'outline' && 'border border-hairline bg-white text-ink hover:bg-bg',
        variant === 'primary' && 'bg-accent text-on-accent hover:bg-accent-hover',
        variant === 'danger' && 'bg-danger text-bg hover:brightness-110',
      )}
    >
      {children}
    </button>
  );
}
