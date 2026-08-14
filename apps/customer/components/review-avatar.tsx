'use client';

import { useState } from 'react';

// Avatar circle with an initials fallback when no photo is set or the URL dies.
// Calm, tinted — no stock-photo energy until real avatars exist.
// Opaque on purpose. With a 10% tint the parent's ground bleeds through, so the
// identical chip measured 4.46:1 on a light card and 2.3:1 on the dark
// testimonial card — the -deep tokens are only AA-safe over light. These are the
// old accent/10 and success/10 tints flattened over white, which pins contrast at
// 6.1:1 and 5.0:1 wherever the avatar is placed.
const TINTS = [
  'bg-bg text-ink',
  'bg-[#FFF3EF] text-accent-deep',
  'bg-[#EEF5F9] text-success-deep',
];

function initials(name: string) {
  return name
    .split(/\s+/)
    .map((w) => w[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

export function ReviewAvatar({
  name,
  src,
  className = 'h-10 w-10 text-[12px]',
}: {
  name: string;
  src?: string | null;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  // Mount probe: a 404 can fire before hydration, when onError is unattached.
  const probe = (el: HTMLImageElement | null) => {
    if (el && el.complete && el.naturalWidth === 0) setFailed(true);
  };
  const showImg = src && !failed;
  const tint = TINTS[(name.charCodeAt(0) || 0) % TINTS.length];

  return (
    <span className={`relative inline-grid shrink-0 place-items-center overflow-hidden rounded-full ${tint} ${className}`}>
      {showImg ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt=""
          loading="lazy"
          ref={probe}
          onError={() => setFailed(true)}
          className="absolute inset-0 h-full w-full object-cover"
        />
      ) : (
        <span className="font-extrabold tracking-wide">{initials(name)}</span>
      )}
    </span>
  );
}
