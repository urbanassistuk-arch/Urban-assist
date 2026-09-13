'use client';

import { type CSSProperties, type ReactNode } from 'react';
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
export const ARCTICON_BY_SUB: Record<string, string> = {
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
  landscaping: 'shovel',
  trees: 'tree',

  // Pest Control
  'rats-mice': 'rat',
  wasps: 'bee',
  ants: 'ant',
  cockroaches: 'cockroach',
  'bed-bugs': 'bed',
  fleas: 'bug',
  birds: 'bird',

  // Appliance Repair
  'appliance-repair': 'gear',
  'appliance-installation': 'plug',

  // Heating & Gas
  boiler: 'fire',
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

const SHIPPED_SUB_ART = new Set([
  'ac-gas-recharge',
  'ac-installation',
  'ac-repair',
  'ac-servicing',
  'ants',
  'appliance-installation',
  'appliance-repair',
  'bathroom-cleaning',
  'bed-bugs',
  'birds',
  'boiler',
  'carpentry-doors',
  'carpentry-flooring',
  'carpentry-furniture',
  'carpet-upholstery',
  'chimney-gutter',
  'cockroaches',
  'door-repair-locksmith',
  'electrical-installations',
  'electrical-repairs',
  'electrical-testing',
  'emergency-plumbing',
  'exterior-painting',
  'fleas',
  'furniture-assembly',
  'garden-maintenance',
  'gas-services',
  'general-handyman',
  'heating-services',
  'home-cleaning',
  'house-move',
  'interior-painting',
  'kitchen-cleaning',
  'landscaping',
  'lock-replacement',
  'lockout-service',
  'man-van',
  'packing-services',
  'plumbing-installations',
  'plumbing-repairs',
  'rats-mice',
  'roof-repair',
  'roof-replacement',
  'security-upgrade',
  'trees',
  'wall-mounting',
  'wasps',
  'window-cleaning',
]);

// Service-level art. 146 services share only 48 subcategory photos, so a
// browse page renders the same cleaner-with-a-vacuum four cards in a row.
// Dropping `public/images/services/items/<service-slug>.webp` and adding the
// slug here gives that one service its own scene; everything without a file
// keeps falling back to its subcategory photo, so the set can land in batches.
const SHIPPED_SERVICE_ART = new Set<string>([
  'ac-ducted-install',
  'ac-multi-install',
  'ac-split-install',
  'additional-sockets',
  'basin-installation',
  'bathroom-deep-clean',
  'bed-assembly',
  'blocked-drain',
  'boiler-installation',
  'boiler-repair',
  'boiler-service',
  'burst-pipe',
  'cabinets',
  'carpet-cleaning',
  'cctv-installation',
  'ceiling-fan-installation',
  'chimney-repair',
  'circuit-fault',
  'conservatory-cleaning',
  'cooker-installation',
  'curtain-cleaning',
  'curtain-pole-installation',
  'custom-shelves',
  'cylinder-change',
  'deck-painting',
  'decking',
  'deep-cleaning',
  'deep-kitchen-cleaning',
  'dishwasher-install',
  'dishwasher-installation',
  'dishwasher-repair',
  'door-alignment',
  'door-frame-repair',
  'door-handle-repair',
  'door-hanging',
  'door-reinforcement',
  'door-repair',
  'electric-cooker-install',
  'electrical-inspection',
  'end-of-tenancy-cleaning',
  'ev-charger-installation',
  'exterior-house-painting',
  'external-windows',
  'extractor-hood-cleaning',
  'fence-painting',
  'fencing',
  'flashing-repair',
  'flat-roof',
  'fridge-cleaning',
  'fridge-freezer-repair',
  'full-roof-replacement',
  'furniture-transport',
  'fuse-box-repair',
  'garage-painting',
  'garden-clearance',
  'gas-leak-inspection',
  'gas-safety-certificate',
  'grass-cutting',
  'gutter-cleaning',
  'gutter-replacement',
  'hardwood-flooring',
  'hedge-trimming',
  'ikea-furniture-assembly',
  'integrated-appliances',
  'internal-windows',
  'laminate-flooring',
  'light-fitting-installation',
  'light-repair',
  'limescale-removal',
  'local-move',
  'lock-installation',
  'lock-replacement',
  'long-distance-move',
  'mattress-cleaning',
  'microwave-repair',
  'minor-repairs',
  'mirror-hanging',
  'mortice-lock-change',
  'mouse-treatment',
  'move-in-move-out-cleaning',
  'office-furniture-assembly',
  'oven-cleaning',
  'oven-repair',
  'overflow',
  'packing-service',
  'pat-testing',
  'patio-installation',
  'picture-hanging',
  'pipe-leak-repair',
  'radiator-bleeding',
  'radiator-installation',
  'rat-treatment',
  'regular-house-cleaning',
  'repointing',
  'roof-leak-repair',
  'room-painting',
  'rug-cleaning',
  'security-assessment',
  'shelf-installation',
  'shower-installation',
  'shower-repair',
  'single-item',
  'sink-repair',
  'skirting-boards',
  'smart-doorbell-installation',
  'smart-lock-install',
  'smoke-alarm-installation',
  'socket-repair',
  'sofa-cleaning',
  'spring-cleaning',
  'student-move',
  'stump-grinding',
  'tap-installation',
  'tap-repair',
  'thermostat-installation',
  'tile-grout-cleaning',
  'tile-replacement',
  'toilet-installation',
  'toilet-repair',
  'tree-pruning',
  'tree-removal',
  'tumble-dryer-repair',
  'turf-installation',
  'tv-mounting',
  'unpacking-service',
  'wallpaper-installation',
  'wallpaper-removal',
  'wardrobe-assembly',
  'wardrobes',
  'washing-machine-install',
  'washing-machine-installation',
  'washing-machine-repair',
  'water-leak',
  'weed-removal',
  'whole-house-painting',
  'window-locks',
]);

// Subcategory icon slot with a build-time manifest. When adding
// `public/images/services/subs/<sub-slug>.webp`, add its slug to
// SHIPPED_SUB_ART so SSR selects the photo on the first render. Unknown slugs
// keep the line-icon fallback and never request a broken image.
interface SubcategoryIconProps {
  /**
   * Kebab-case service slug → `/images/services/items/<slug>.webp`. Wins over
   * `subSlug` when that file has shipped: the specific scene beats the shared one.
   */
  serviceSlug?: string;
  /** Kebab-case subcategory slug → `/images/services/subs/<slug>.webp`. */
  subSlug?: string;
  /** Glyph name rendered until the art exists (e.g. `subcategory.icon`). */
  fallbackIcon?: string;
  /** Custom fallback (e.g. the parent-category badge) — wins over fallbackIcon. */
  fallbackNode?: ReactNode;
  imgClassName?: string;
  iconClassName?: string;
  iconStyle?: CSSProperties;
  /**
   * Load the art eagerly. Every other use of this component is a thumbnail in a
   * grid, so the default is lazy — but on the service detail page this art IS
   * the LCP element, and lazy-loading the LCP image defers the paint the page
   * is measured on.
   */
  eager?: boolean;
}

export function SubcategoryIcon({
  serviceSlug,
  subSlug,
  fallbackIcon,
  fallbackNode,
  imgClassName,
  iconClassName,
  iconStyle,
  eager = false,
}: SubcategoryIconProps) {
  // The shipped-art manifest is known at build time, so choose the visual on
  // the first render. A client-side Image probe would SSR the line icon and
  // swap to the photo after hydration, which creates a visible flash.
  // Chain: this service's own scene → its subcategory's photo → line icon.
  const artUrl =
    serviceSlug && SHIPPED_SERVICE_ART.has(serviceSlug)
      ? `/images/services/items/${serviceSlug}.webp`
      : subSlug && SHIPPED_SUB_ART.has(subSlug)
        ? `/images/services/subs/${subSlug}.webp`
        : null;

  if (artUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={artUrl}
        alt=""
        draggable={false}
        loading={eager ? 'eager' : 'lazy'}
        fetchPriority={eager ? 'high' : undefined}
        decoding="async"
        className={imgClassName}
      />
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
