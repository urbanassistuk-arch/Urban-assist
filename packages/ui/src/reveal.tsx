// Reveal — IntersectionObserver entrance. Deliberately NOT framer-motion:
// dropping framer's whileInView into an every-page wrapper adds ~30KB gz per
// route, so this stays CSS+IO and framer stays quarantined to LiveStatusTrack.
//
// Motion rule of the house:
//   CSS/Tailwind — state micro-interactions, entrances, draws, accordions
//                  (auto-covered by the prefers-reduced-motion blanket).
//   framer-motion — orchestrated/continuous/gesture only, MUST call
//                  useReducedMotion. JS media (video) checks matchMedia itself.
//
// SSR behaviour: the hidden state (`opacity-0 translate-y-3`) is applied only
// AFTER mount, so the server paints the visible state — no blank-section
// flash, no CLS, and the section is readable before hydration completes.
'use client';
import * as React from 'react';
import { cn } from './cn';

interface RevealProps {
  children: React.ReactNode;
  className?: string;
  /** Stagger index — delay = min(60ms × index, 300ms). */
  index?: number;
  /**
   * Element to render. Defaults to a div; pass `as="li"` inside an <ol>/<ul>.
   * A <div> between a list and its items breaks list semantics outright — the
   * items stop being counted and the list stops being announced as one.
   */
  as?: 'div' | 'li' | 'section' | 'article';
}

export function Reveal({ children, className, index = 0, as: Tag = 'div' }: RevealProps) {
  const ref = React.useRef<HTMLElement | null>(null);
  // 'shown' = revealed by a genuine intersection (animates). 'shown-instant' =
  // revealed by the failsafe backstop below (paints immediately, no
  // transition). The distinction is load-bearing for automated measurement:
  // the failsafe fires ~3s after mount, which is exactly when Lighthouse
  // snapshots a fast-loading page — a staggered transition in flight at that
  // moment paints text at partial opacity and fails the color-contrast audit
  // on content that is fully compliant at rest. Anything running without a
  // scroll (Lighthouse, crawls, screenshots) therefore only ever samples
  // opacity 0 (invisible, skipped by the audit) or 1 (compliant).
  const [phase, setPhase] = React.useState<'initial' | 'hidden' | 'shown' | 'shown-instant'>('initial');

  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;

    // Only content that is genuinely below the fold gets hidden. Anything
    // already on screen at mount stays painted and never animates — there is
    // nothing to "reveal" about a section the user is already looking at, and
    // hiding it first produces a flash on every load.
    //
    // The same check is what keeps full-page renderers honest. A fullPage
    // screenshot, a print, or a headless crawl expands the viewport to the
    // document height, so everything reads as on-screen and everything paints.
    // Previously every section below the first viewport went opacity-0 at
    // mount and waited on an IntersectionObserver callback that such a render
    // never scrolls to trigger, so the page captured with most of its content
    // blank.
    const belowFold = el.getBoundingClientRect().top > window.innerHeight;
    if (!belowFold || !('IntersectionObserver' in window)) {
      setPhase('shown');
      return;
    }

    // Enables the transition classes and marks the element hidden in the SAME
    // commit — the browser sees the transition property appear alongside the
    // hidden state, so nothing animates away.
    setPhase('hidden');

    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setPhase('shown');
          io.disconnect();
        }
      },
      { threshold: 0.1, rootMargin: '0px 0px -8% 0px' },
    );
    io.observe(el);

    // Backstop: if the observer never fires (a container that scrolls without
    // resizing, a tab restored from bfcache, a viewport the entry never
    // intersects), the content appears anyway rather than staying invisible.
    // Content visibility must not depend on an animation completing.
    // Instant, not animated: this fires on a timer that automated runs
    // (Lighthouse snapshots a fast page right around here) are guaranteed to
    // overlap — an animated failsafe is a mid-transition paint waiting to be
    // sampled (see the phase comment above). Genuine scroll reveals still go
    // through the 'shown' path and animate.
    const failsafe = window.setTimeout(() => setPhase('shown-instant'), 3000);

    return () => {
      io.disconnect();
      window.clearTimeout(failsafe);
    };
  }, []);

  const delay = Math.min(60 * index, 300);
  const shown = phase === 'shown' || phase === 'shown-instant';

  return (
    <Tag
      ref={ref as React.Ref<never>}
      style={phase === 'shown' ? { transitionDelay: `${delay}ms` } : undefined}
      className={cn(
        phase === 'shown' && 'transition-[opacity,transform] duration-base ease-out-soft',
        phase === 'hidden' && 'opacity-0 translate-y-3',
        shown && 'opacity-100 translate-y-0',
        className,
      )}
    >
      {children}
    </Tag>
  );
}
