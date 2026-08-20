'use client';

import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { ArcticonIcon } from '@urban-assist/ui';
import { getCategoryIcon } from '../lib/services-data';

/** Top-level category slug → Arcticon. The mobile home grid renders these flat
    line icons on token tiles — the 3D render pack broke the design system at
    the first screen (critique P2); Arcticons are the sanctioned category tier. */
export const ARCTICON_BY_CATEGORY: Record<string, string> = {
  cleaning: 'broom',
  plumbing: 'pipe',
  electrical: 'plug',
  gardening: 'plant',
  'appliance-repair': 'gear',
  handyman: 'toolbox',
  carpentry: 'saw',
  painting: 'palette',
  heating: 'radiator',
  'pest-control': 'bug',
  locksmith: 'key',
  moving: 'truck',
  roofing: 'ladder',
};

// Subcategory slugs with no webp art yet that have a good Arcticons line-icon
// match (packages/ui/src/arcticons.tsx, CC BY-SA 4.0). Chain: webp art →
// Arcticon → fallbackNode → lucide. Extend per-slug as gaps appear.
const ARCTICON_BY_SUB: Record<string, string> = {
  // Cleaning
  'home-cleaning': 'cleaner',
  'kitchen-cleaning': 'sponge',
  'bathroom-cleaning': 'bathtub',
  'carpet-upholstery': 'couch',
  'window-cleaning': 'window',

  // Plumbing
  'plumbing-repairs': 'hammer-wrench',
  'plumbing-installations': 'faucet',
  'emergency-plumbing': 'droplet',

  // Electrical
  'electrical-repairs': 'screwdriver',
  'electrical-installations': 'plug',
  'electrical-testing': 'shield',

  // Handyman
  'furniture-assembly': 'chair',
  'wall-mounting': 'ladder',
  'general-handyman': 'toolbox',

  // Painting
  'interior-painting': 'palette',
  'exterior-painting': 'ladder',

  // Carpentry
  'carpentry-furniture': 'saw',
  'carpentry-doors': 'door',
  'carpentry-flooring': 'brick',

  // Gardening
  'garden-maintenance': 'plant',
  'landscaping': 'shovel',
  'trees': 'tree',

  // Pest Control
  'rats-mice': 'rat',
  'wasps': 'bee',
  'ants': 'ant',
  'cockroaches': 'cockroach',
  'bed-bugs': 'bed',
  'fleas': 'bug',
  'birds': 'bird',

  // Appliance Repair
  'appliance-repair': 'gear',
  'appliance-installation': 'plug',

  // Heating & Gas
  'boiler': 'fire',
  'heating-services': 'radiator',
  'gas-services': 'fire',

  // Air Conditioning
  'ac-installation': 'snowflake',
  'ac-repair': 'screwdriver',
  'ac-servicing': 'snowflake',
  'ac-gas-recharge': 'droplet',

  // Roofing
  'roof-repair': 'ladder',
  'roof-replacement': 'home',
  'chimney-gutter': 'pipe',

  // Locksmith
  'lockout-service': 'lock-open',
  'lock-replacement': 'lock',
  'door-repair-locksmith': 'door',
  'security-upgrade': 'shield',

  // Moving Services
  'house-move': 'truck',
  'packing-services': 'package',
  'man-van': 'truck',
};

// Subcategory icon slot with a drop-a-file convention:
// drop `public/images/services/subs/<sub-slug>.webp` and every slot shows the
// art automatically. Until the file exists the app renders the current lucide
// glyph — identical to today, never a broken image. The art is preloaded
// before swapping in (instead of a mount probe) so the fallback is the SSR
// default and a missing file can never flash.
interface SubcategoryIconProps {
  /** Kebab-case subcategory slug → `/images/services/subs/<slug>.webp`. */
  subSlug?: string;
  /** Glyph name rendered until the art exists (e.g. `subcategory.icon`). */
  fallbackIcon?: string;
  /** Custom fallback (e.g. the parent-category badge) — wins over fallbackIcon. */
  fallbackNode?: ReactNode;
  imgClassName?: string;
  iconClassName?: string;
  iconStyle?: CSSProperties;
}

export function SubcategoryIcon({
  subSlug,
  fallbackIcon,
  fallbackNode,
  imgClassName,
  iconClassName,
  iconStyle,
}: SubcategoryIconProps) {
  const [artUrl, setArtUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!subSlug) return;
    let alive = true;
    const src = `/images/services/subs/${subSlug}.webp`;
    const probe = new Image();
    probe.onload = () => {
      if (alive) setArtUrl(src);
    };
    probe.src = src;
    return () => {
      alive = false;
    };
  }, [subSlug]);

  if (artUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={artUrl} alt="" draggable={false} className={imgClassName} />
    );
  }

  // Specific line glyph beats the generic category photo: without it, a tile
  // with no art repeats the same category webp its neighbours already show.
  const arcticon = subSlug ? ARCTICON_BY_SUB[subSlug] : undefined;
  if (arcticon) {
    return (
      <ArcticonIcon
        name={arcticon}
        className={iconClassName ?? 'h-9 w-9 text-brand'}
        style={iconStyle}
      />
    );
  }
  if (fallbackNode) return <>{fallbackNode}</>;
  const Icon = getCategoryIcon(fallbackIcon ?? '');
  return <Icon className={iconClassName} style={iconStyle} />;
}
