'use client';
import * as React from 'react';
// @ts-ignore
import logoData from '../assets/urban-assist.webp';

interface LogoProps {
  className?: string;
  /** @deprecated No longer needed — new logo renders correctly on all backgrounds */
  inverted?: boolean;
  /**
   * Accessible name. Pass `""` when the mark sits beside the visible wordmark
   * or inside a link that already carries `aria-label` — otherwise screen
   * readers hear "Urban Assist Urban Assist" (Lighthouse `image-redundant-alt`).
   */
  alt?: string;
}

export function Logo({ className = 'h-9 w-9', alt = 'Urban Assist' }: LogoProps) {
  const src = typeof logoData === 'string' ? logoData : logoData.src;

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      className={`${className} rounded-xl object-contain`}
    />
  );
}
