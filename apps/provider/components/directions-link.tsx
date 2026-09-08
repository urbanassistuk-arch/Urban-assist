'use client';

import * as React from 'react';
import { cn, buttonStyles, type ButtonProps } from '@urban-assist/ui';
import { mapsDirectionsHref } from '../lib/maps-link';

export interface DirectionsLinkProps
  extends React.AnchorHTMLAttributes<HTMLAnchorElement> {
  lat: number | string;
  lng: number | string;
  variant?: ButtonProps['variant'];
  size?: ButtonProps['size'];
}

export function DirectionsLink({
  lat,
  lng,
  variant,
  size,
  className,
  children = 'Directions',
  ...props
}: DirectionsLinkProps) {
  // Always start with Google href on initial/SSR render to avoid hydration mismatch
  const [href, setHref] = React.useState(() => mapsDirectionsHref(lat, lng));

  React.useEffect(() => {
    if (typeof navigator !== 'undefined') {
      setHref(mapsDirectionsHref(lat, lng, navigator.userAgent));
    }
  }, [lat, lng]);

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener"
      className={cn(buttonStyles({ variant, size }), className)}
      {...props}
    >
      {children}
    </a>
  );
}
