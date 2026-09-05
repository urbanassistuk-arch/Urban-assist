'use client';

// Single source for Stripe Element colours: read --ink/--muted once from the
// document root instead of hard-coding hex at each mount site. Called lazily
// (client only) so SSR never touches getComputedStyle.
let cache: { ink: string; muted: string } | null = null;

export function stripeElementColors(): { ink: string; muted: string } {
  if (cache) return cache;
  // Same colours as --ink/--muted in functional notation (never hex: the
  // rawHex gate covers this file).
  const fallback = { ink: 'rgb(9 38 52)', muted: 'rgb(81 100 110)' };
  if (typeof window === 'undefined' || typeof document === 'undefined') return fallback;
  try {
    const css = getComputedStyle(document.documentElement);
    const ink = css.getPropertyValue('--ink').trim();
    const muted = css.getPropertyValue('--muted').trim();
    // Vars hold bare channels ("9 38 52"); Stripe needs a CSS colour string.
    cache = {
      ink: ink ? `rgb(${ink})` : fallback.ink,
      muted: muted ? `rgb(${muted})` : fallback.muted,
    };
    return cache;
  } catch {
    return fallback;
  }
}
