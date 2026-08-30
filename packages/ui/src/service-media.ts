const ICON_SLUGS = new Set([
  'air-conditioning',
  'appliance-repair',
  'carpentry',
  'cleaning',
  'electrical',
  'electrical-repair',
  'gardening',
  'handyman',
  'heating-gas',
  'home-cleaning-big',
  'locksmith',
  'moving-services',
  'painting',
  'pest-control',
  'plumbing',
  'plumbing-solution',
  'roofing',
]);

const CARD_SLUGS = new Set([
  'air-conditioning',
  'all-services',
  'appliance-repair',
  'carpentry',
  // chef-on-demand: card art only — the base webp is a photo, not a square
  // icon, and no icon slot renders chef.
  'chef-on-demand',
  'cleaning',
  'electrical',
  'electrical-repair',
  'gardening',
  'handyman',
  'heating-gas',
  'home-cleaning-big',
  'locksmith',
  'moving-services',
  'painting',
  'pest-control',
  'plumbing',
  'plumbing-solution',
  'roofing',
]);

const BANNER_SLUGS = new Set<string>([
  'air-conditioning',
  'appliance-repair',
  'carpentry',
  'chef-on-demand',
  'cleaning',
  'electrical',
  'gardening',
  'handyman',
  'heating-gas',
  'locksmith',
  'moving-services',
  'painting',
  'pest-control',
  'plumbing',
  'roofing',
]);

export const hasServiceIcon = (slug: string) => ICON_SLUGS.has(slug);
export const hasServiceCard = (slug: string) => CARD_SLUGS.has(slug);
export const hasServiceBanner = (slug: string) => BANNER_SLUGS.has(slug);

