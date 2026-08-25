import { haversineKm } from '@urban-assist/utils';
import type { HomepagePro } from './homepage-data';

export function sortProsByDistance(
  pros: HomepagePro[],
  location: { lat: number; lng: number } | null,
): HomepagePro[] {
  if (!location) return pros;

  return [...pros].sort((a, b) => {
    const distanceA = a.location
      ? haversineKm(location.lat, location.lng, a.location.lat, a.location.lng)
      : Number.POSITIVE_INFINITY;
    const distanceB = b.location
      ? haversineKm(location.lat, location.lng, b.location.lat, b.location.lng)
      : Number.POSITIVE_INFINITY;

    return distanceA - distanceB || b.ratingAvg - a.ratingAvg || b.ratingCount - a.ratingCount;
  });
}
