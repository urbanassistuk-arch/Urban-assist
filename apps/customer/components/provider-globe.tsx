'use client';

// WebGL globe, split out so the section shell (headline/CTA, needed for LCP)
// never pays for cobe until the globe is actually near the viewport.
// Loaded via next/dynamic ssr:false from become-provider-section.tsx.

import * as React from 'react';
import createGlobe, { type COBEOptions } from 'cobe';
import { OPERATING_CITIES } from '@urban-assist/utils';
import { cn } from '@/lib/utils';

const CITY_MARKER_SIZES: Record<string, number> = {
  london: 0.11,
  portsmouth: 0.06,
  winchester: 0.05,
  fareham: 0.05,
};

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
    ...OPERATING_CITIES.map((city) => ({
      location: [city.lat, city.lng] as [number, number],
      size: CITY_MARKER_SIZES[city.slug] ?? 0.05,
    })),
    { location: [51.4543, -0.9781], size: 0.05 }, // Reading
    { location: [50.8225, -0.1372], size: 0.05 }, // Brighton
    { location: [51.752, -1.2577], size: 0.05 }, // Oxford
    { location: [52.2053, 0.1218], size: 0.05 }, // Cambridge
    { location: [51.2362, -0.5704], size: 0.04 }, // Guildford
  ],
};

export function ProviderGlobe({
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
    // Square sized off HEIGHT, not width. `absolute inset-0` + `aspect-square
    // w-full` over-constrained the box: it took the column's width, grew a
    // matching height past the column's own, and the panel's overflow-hidden
    // sheared the bottom off the sphere. Height-driven means it always fits.
    <div className={cn('aspect-square h-full max-w-full', className)}>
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

