'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import createGlobe, { type COBEOptions } from 'cobe';
import { cn } from '@/lib/utils';

const DEFAULT_PROVIDER_URL = process.env.NEXT_PUBLIC_PROVIDER_APP_URL || 'http://localhost:3001';

export interface GlobeFeatureSectionProps {
  providerUrl?: string;
  className?: string;
  title?: string;
  subtitle?: string;
  ctaText?: string;
}

const GLOBE_CONFIG: COBEOptions = {
  width: 800,
  height: 800,
  devicePixelRatio: 2,
  phi: 0,
  theta: 0.3,
  // Light preset. The page is light everywhere else, so the dark panel was the
  // one section that inverted mid-scroll. Base and glow are pulled a few points
  // off pure white so the sphere still has an edge on a white card.
  dark: 0,
  diffuse: 0.4,
  mapSamples: 16000,
  mapBrightness: 1.2,
  baseColor: [0.94, 0.95, 0.96],
  markerColor: [255 / 255, 110 / 255, 66 / 255], // Urban Assist Accent Ember #FF6E42
  glowColor: [0.86, 0.89, 0.91],
  // Markers are the real service area only - London and the South East.
  // New York / Paris / Mumbai / Tokyo pins would tell a professional we
  // operate worldwide, which is a scale claim this business cannot make.
  markers: [
    { location: [51.5074, -0.1278], size: 0.11 }, // London
    { location: [51.4543, -0.9781], size: 0.05 }, // Reading
    { location: [50.8225, -0.1372], size: 0.05 }, // Brighton
    { location: [51.752, -1.2577], size: 0.05 }, // Oxford
    { location: [52.2053, 0.1218], size: 0.05 }, // Cambridge
    { location: [51.2362, -0.5704], size: 0.04 }, // Guildford
  ],
};

export function Globe({
  className,
  config = GLOBE_CONFIG,
}: {
  className?: string;
  config?: COBEOptions;
}) {
  const hostRef = React.useRef<HTMLDivElement>(null);
  const pointerInteracting = React.useRef<number | null>(null);
  const pointerInteractionMovement = React.useRef(0);
  const [r, setR] = React.useState(0);

  const phiRef = React.useRef(0);
  const widthRef = React.useRef(0);
  const rRef = React.useRef(0);
  rRef.current = r;

  // A canvas whose WebGL context is gone is not invisible: Chrome paints it as
  // a white slab with a broken-image glyph, and it overlapped the headline.
  // Context loss is routine (GPU reset, too many live contexts, a backgrounded
  // tab), so the dead canvas has to take itself out of the layout.
  const [dead, setDead] = React.useState(false);
  const [canvasGeneration, setCanvasGeneration] = React.useState(0);

  const updatePointerInteraction = (value: number | null) => {
    pointerInteracting.current = value;
    const canvas = hostRef.current?.querySelector('canvas');
    if (canvas) {
      canvas.style.cursor = value !== null ? 'grabbing' : 'grab';
    }
  };

  const updateMovement = (clientX: number) => {
    if (pointerInteracting.current !== null) {
      const delta = clientX - pointerInteracting.current;
      pointerInteractionMovement.current = delta;
      setR(delta / 200);
    }
  };

  React.useEffect(() => {
    // Effects are mounted, cleaned up, and mounted again in React Strict
    // Mode. Reset transient failure state for the new lifecycle so a stale
    // first pass cannot hide the second canvas.
    setDead(false);

    const host = hostRef.current;
    if (!host) return;

    // COBE reparents the canvas internally. Keep the canvas out of React's
    // ownership so React never tries to remove a node COBE has moved.
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    canvas.className = 'size-full opacity-0 transition-opacity duration-700 [contain:layout_paint_size] cursor-grab select-none touch-none';
    host.replaceChildren(canvas);

    // The globe spins forever, so it is exactly the kind of motion someone
    // with vestibular sensitivity turns off. Under reduced-motion it renders
    // once, still, and stays draggable - the content is never withheld.
    const reduceMotion =
      typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

    const onResize = () => {
      widthRef.current = canvas.offsetWidth;
    };

    window.addEventListener('resize', onResize);
    onResize();

    let animationFrameId: number;
    let globe: ReturnType<typeof createGlobe> | null = null;
    let disposed = false;

    const onContextLost = (e: Event) => {
      if (disposed) return;
      e.preventDefault();
      if (animationFrameId) cancelAnimationFrame(animationFrameId);
      // A lost WebGL context cannot be reused reliably. Re-run the effect with
      // a fresh imperative canvas.
      setDead(false);
      setCanvasGeneration((generation) => generation + 1);
    };
    canvas.addEventListener('webglcontextlost', onContextLost);

    // A phone was redrawing a 1232x1232 buffer at 16k samples every frame.
    // Halve the pixel ratio and the sample count on small screens: at this
    // size the difference is invisible, the battery cost is not.
    const small = typeof window !== 'undefined' && window.innerWidth < 768;
    const tuned: COBEOptions = small
      ? { ...config, devicePixelRatio: 1, mapSamples: 8000 }
      : config;

    try {
      globe = createGlobe(canvas, {
        ...tuned,
        width: (widthRef.current || 400) * 2,
        height: (widthRef.current || 400) * 2,
      });

      const animate = () => {
        if (pointerInteracting.current === null && !reduceMotion) {
          phiRef.current += 0.0035;
        }
        if (globe && widthRef.current > 0) {
          globe.update({
            phi: phiRef.current + rRef.current,
            width: widthRef.current * 2,
            height: widthRef.current * 2,
          });
        }
        animationFrameId = requestAnimationFrame(animate);
      };

      animationFrameId = requestAnimationFrame(animate);
    } catch {
      // No WebGL at all: same outcome as a lost context, nothing to show.
      if (!disposed) setDead(true);
    }

    const timer = setTimeout(() => {
      canvas.style.opacity = '1';
    }, 80);

    return () => {
      disposed = true;
      clearTimeout(timer);
      window.removeEventListener('resize', onResize);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      if (animationFrameId) cancelAnimationFrame(animationFrameId);
      try {
        // Teardown after a lost context is the common case here, and cobe has
        // no context left to release: a throw would turn the graceful path
        // into an unhandled error.
        globe?.destroy();
      } catch {
        /* already gone */
      }
      // COBE reparents the canvas into its own wrapper. The canvas may no
      // longer be a direct child of `host` by the time cleanup runs, so a
      // targeted removeChild can throw NotFoundError. The host contains no
      // React-owned children; clear its current imperative subtree instead.
      host.replaceChildren();
    };
  }, [canvasGeneration, config]);

  // Nothing to render and nothing to grab. The panel keeps its layout because
  // the height lives on the parent column, not here.
  if (dead) return null;

  return (
    <div className={cn('absolute inset-0 mx-auto aspect-square w-full max-w-[540px]', className)}>
      <div
        ref={hostRef}
        className="size-full"
        onPointerDown={(e) =>
          updatePointerInteraction(e.clientX - pointerInteractionMovement.current)
        }
        onPointerUp={() => updatePointerInteraction(null)}
        onPointerOut={() => updatePointerInteraction(null)}
        onMouseMove={(e) => updateMovement(e.clientX)}
        onTouchMove={(e) => e.touches[0] && updateMovement(e.touches[0].clientX)}
      />
    </div>
  );
}

/** Recruitment band. Headline, CTA, globe. Nothing else: the paragraph, the
    eyebrow pill and the feature chips all competed with the CTA for the same
    glance, and the headline already says the thing. */
export function BecomeProviderSection({
  providerUrl = DEFAULT_PROVIDER_URL,
  className,
  title = 'Earn on your own schedule',
  subtitle = 'Join Urban Assist as a pro',
  ctaText = 'Join as a pro',
}: GlobeFeatureSectionProps) {
  return (
    <section className="bg-bg px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
      <div
        className={cn(
          'relative mx-auto w-full max-w-page overflow-hidden rounded-3xl border border-hairline bg-white px-6 py-10 shadow-card sm:px-10 sm:py-12 lg:px-12 lg:py-14',
          className,
        )}
      >
        {/* No glow blobs. They were carrying the dark panel; on white a 384px
            tinted blur covers half a phone-width card and reads as a render
            artifact with a visible edge, not as atmosphere. */}
        <div className="relative z-10 flex flex-col-reverse items-center justify-between gap-8 lg:flex-row lg:gap-10">
          {/* z-10 over the globe: the canvas is square and bleeds out of its
              column, so without this it can cover the end of the headline. */}
          <div className="relative z-10 w-full max-w-md text-left">
            <h2 className="text-balance text-[26px] font-extrabold leading-[1.1] tracking-tight text-ink sm:text-[34px]">
              {title}
              {/* accent-deep, not accent: Ember on white measures 2.8:1 and is
                  banned as text. C84518 is the AA-safe step of the same hue. */}
              <span className="block text-accent-deep">{subtitle}</span>
            </h2>

            <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-3">
              <Link
                href={`${providerUrl}/register`}
                target="_blank"
                rel="noopener noreferrer"
                className="tap inline-flex items-center gap-2 rounded-full bg-accent px-6 py-3 text-sm font-bold text-on-accent shadow-card transition-all duration-base ease-out-soft hover:bg-accent-hover active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                <span>{ctaText}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>

              <Link
                href="/about"
                className="inline-flex min-h-11 items-center px-1 text-[13px] font-semibold text-muted underline-offset-4 transition-colors hover:text-ink hover:underline"
              >
                Partner standards
              </Link>
            </div>
          </div>

          {/* empty:hidden collapses the column when Globe bails on a lost
              WebGL context, instead of leaving a hole in the panel. */}
          {/* The canvas is a square sized off this column's WIDTH, so the width
              cap - not the height - is what stops it swallowing the phone
              panel and bleeding over the eyebrow chip. */}
          <div className="relative flex h-[200px] w-full max-w-[240px] items-center justify-center empty:hidden sm:h-[260px] sm:max-w-[320px] lg:h-[300px] lg:max-w-[380px]">
            <Globe className="scale-105 sm:scale-110" />
          </div>
        </div>
      </div>
    </section>
  );
}

export default BecomeProviderSection;
