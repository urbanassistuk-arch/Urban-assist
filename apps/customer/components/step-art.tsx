'use client';

import { useState } from 'react';
import { hasStepArt } from '../lib/media-manifest';

// Illustration slot for how-it-works steps. Drop `public/images/steps/step-N.webp`,
// add the index to media-manifest, and it appears; until then the tinted square
// (with the step number) stands — without probing for a file that is not there
// (three 404s per view of the how-it-works section, previously).
export function StepArt({ index, className }: { index: number; className?: string }) {
  const [failed, setFailed] = useState(false);
  if (!hasStepArt(index)) return null;
  // Mount probe: the 404 can fire before hydration, when React's onError is
  // not attached yet — a complete image with zero natural size means failed.
  const probe = (el: HTMLImageElement | null) => {
    if (el && el.complete && el.naturalWidth === 0) setFailed(true);
  };
  if (failed) return null;
  // eslint-disable-next-line @next/next/no-img-element
  return (
    <img
      src={`/images/steps/step-${index}.webp`}
      alt=""
      loading="lazy"
      ref={probe}
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
