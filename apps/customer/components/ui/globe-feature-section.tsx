'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowRight, Sparkles, ShieldCheck, TrendingUp } from 'lucide-react';
import createGlobe, { type COBEOptions } from 'cobe';
import { cn } from '@/lib/utils';

const DEFAULT_PROVIDER_URL =
  process.env.NEXT_PUBLIC_PROVIDER_APP_URL || 'http://localhost:3001';

export interface GlobeFeatureSectionProps {
  providerUrl?: string;
  className?: string;
  title?: string;
  subtitle?: string;
  description?: string;
  ctaText?: string;
}

const GLOBE_CONFIG: COBEOptions = {
  width: 800,
  height: 800,
  devicePixelRatio: 2,
  phi: 0,
  theta: 0.3,
  dark: 1,
  diffuse: 1.2,
  mapSamples: 16000,
  mapBrightness: 6,
  baseColor: [0.2, 0.28, 0.35],
  markerColor: [255 / 255, 110 / 255, 66 / 255], // Urban Assist Accent Ember #FF6E42
  glowColor: [0.1, 0.3, 0.45],
  // Markers are the real service area only — London and the South East.
  // New York / Paris / Mumbai / Tokyo pins would tell a professional we
  // operate worldwide, which is a scale claim this business cannot make.
  markers: [
    { location: [51.5074, -0.1278], size: 0.11 },  // London
    { location: [51.4543, -0.9781], size: 0.05 },  // Reading
    { location: [50.8225, -0.1372], size: 0.05 },  // Brighton
    { location: [51.752, -1.2577], size: 0.05 },   // Oxford
    { location: [52.2053, 0.1218], size: 0.05 },   // Cambridge
    { location: [51.2362, -0.5704], size: 0.04 },  // Guildford
  ],
};

export function Globe({
  className,
  config = GLOBE_CONFIG,
}: {
  className?: string;
  config?: COBEOptions;
}) {
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const pointerInteracting = React.useRef<number | null>(null);
  const pointerInteractionMovement = React.useRef(0);
  const [r, setR] = React.useState(0);

  const phiRef = React.useRef(0);
  const widthRef = React.useRef(0);
  const rRef = React.useRef(0);
  rRef.current = r;

  const updatePointerInteraction = (value: number | null) => {
    pointerInteracting.current = value;
    if (canvasRef.current) {
      canvasRef.current.style.cursor = value !== null ? 'grabbing' : 'grab';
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
    // The globe spins forever, so it is exactly the kind of motion someone
    // with vestibular sensitivity turns off. Under reduced-motion it renders
    // once, still, and stays draggable — the content is never withheld.
    const reduceMotion =
      typeof matchMedia !== 'undefined' &&
      matchMedia('(prefers-reduced-motion: reduce)').matches;

    const onResize = () => {
      if (canvasRef.current) {
        widthRef.current = canvasRef.current.offsetWidth;
      }
    };

    window.addEventListener('resize', onResize);
    onResize();

    if (!canvasRef.current) return;

    let animationFrameId: number;
    let globe: ReturnType<typeof createGlobe> | null = null;

    // A phone was redrawing a 1232x1232 buffer at 16k samples every frame.
    // Halve the pixel ratio and the sample count on small screens: at this
    // size the difference is invisible, the battery cost is not.
    const small = typeof window !== 'undefined' && window.innerWidth < 768;
    const tuned: COBEOptions = small
      ? { ...config, devicePixelRatio: 1, mapSamples: 8000 }
      : config;

    try {
      globe = createGlobe(canvasRef.current, {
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
      // Fallback gracefully if WebGL is unavailable
    }

    const timer = setTimeout(() => {
      if (canvasRef.current) canvasRef.current.style.opacity = '1';
    }, 80);

    return () => {
      clearTimeout(timer);
      window.removeEventListener('resize', onResize);
      if (animationFrameId) cancelAnimationFrame(animationFrameId);
      if (globe) globe.destroy();
    };
  }, [config]);

  return (
    <div
      className={cn(
        'absolute inset-0 mx-auto aspect-square w-full max-w-[540px]',
        className,
      )}
    >
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="size-full opacity-0 transition-opacity duration-700 [contain:layout_paint_size] cursor-grab select-none touch-none"
        onPointerDown={(e) =>
          updatePointerInteraction(
            e.clientX - pointerInteractionMovement.current,
          )
        }
        onPointerUp={() => updatePointerInteraction(null)}
        onPointerOut={() => updatePointerInteraction(null)}
        onMouseMove={(e) => updateMovement(e.clientX)}
        onTouchMove={(e) =>
          e.touches[0] && updateMovement(e.touches[0].clientX)
        }
      />
    </div>
  );
}

export function BecomeProviderSection({
  providerUrl = DEFAULT_PROVIDER_URL,
  className,
  title = 'Grow your business with Urban Assist',
  subtitle = 'Join verified professionals earning on their own schedule.',
  // "Thousands of customers" is the same unbacked scale claim we cut from the
  // reviews section. Instant payouts stay: requestInstantPayout is a real
  // feature in the provider earnings page.
  description = 'Take jobs across London and the South East, see the full job details upfront, manage your own schedule, and get paid with secure instant payouts.',
  ctaText = 'Join as a Partner',
}: GlobeFeatureSectionProps) {
  return (
    <section className="bg-bg py-12 lg:py-18 px-4 sm:px-6 lg:px-8">
      <div
        className={cn(
          'relative w-full max-w-7xl mx-auto overflow-hidden rounded-3xl bg-gradient-to-br from-[#061b25] via-[#092634] to-[#041118] text-white border border-white/10 shadow-2xl px-6 py-12 sm:px-10 sm:py-16 lg:px-14 lg:py-20',
          className,
        )}
      >
        {/* Glow Effects */}
        <div
          aria-hidden="true"
          className="absolute -top-32 -left-32 h-96 w-96 rounded-full bg-accent/20 blur-3xl pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="absolute -bottom-32 right-1/4 h-96 w-96 rounded-full bg-[#004E72]/40 blur-3xl pointer-events-none"
        />

        <div className="relative z-10 flex flex-col-reverse items-center justify-between gap-10 lg:flex-row">
          {/* Content side */}
          <div className="w-full max-w-xl text-left">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 text-xs font-semibold text-accent backdrop-blur-md mb-4 border border-white/15">
              <Sparkles className="h-3.5 w-3.5" />
              <span>For Service Professionals</span>
            </div>

            <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white leading-tight">
              {title}{' '}
              {/* Solid Ember, not a gradient fill: a gradient runs the text
                  through stops of different luminance, so part of the line is
                  always the least readable part. 5.4:1 on this panel. */}
              <span className="block text-accent">{subtitle}</span>
            </h2>

            <p className="mt-4 text-base sm:text-lg text-slate-300 leading-relaxed font-normal">
              {description}
            </p>

            <div className="mt-6 flex flex-col sm:flex-row sm:items-center gap-4 text-xs text-slate-300">
              <div className="flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-accent" />
                <span>Verified Client Requests</span>
              </div>
              <div className="flex items-center gap-1.5">
                <TrendingUp className="h-4 w-4 text-accent" />
                <span>Weekly &amp; Instant Payouts</span>
              </div>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link
                href={providerUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="tap inline-flex items-center gap-2 rounded-full bg-accent px-6 py-3.5 text-sm font-bold text-on-accent shadow-lg shadow-accent/30 transition-all duration-200 hover:bg-accent-hover hover:scale-[1.02] active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                <span>{ctaText}</span>
                <ArrowRight className="h-4 w-4" />
              </Link>

              <Link
                href="/about"
                className="text-sm font-semibold text-slate-300 hover:text-white transition-colors underline-offset-4 hover:underline"
              >
                Learn our partner standards →
              </Link>
            </div>
          </div>

          {/* Interactive Globe */}
          <div className="relative h-[260px] sm:h-[320px] lg:h-[380px] w-full max-w-[480px] flex items-center justify-center">
            <Globe className="scale-110 sm:scale-125 lg:scale-140" />
          </div>
        </div>
      </div>
    </section>
  );
}

// Default export alias for compatibility with the user's snippet
export default BecomeProviderSection;
