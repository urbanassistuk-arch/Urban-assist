import {
  findOperatingCityByName,
  matchesPostcodePattern,
  postcodePatternsOverlap,
} from '@urban-assist/utils';

export type AdminProviderListFilters = {
  kyc: 'pending' | 'approved' | 'rejected' | null;
  categoryId: string | null;
  /** incomplete = any offered gated category not passed; eligible = none incomplete (or eligible for selected category). */
  training: 'incomplete' | 'eligible' | null;
  /** Coverage postcode prefix (matches provider_service_areas.postcode_pattern). */
  postcode: string | null;
  /** City: own address city OR covers postcodes known in that city. */
  city: string | null;
};

function firstParam(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}

export function readProviderFilters(
  searchParams: Record<string, string | string[] | undefined>,
): AdminProviderListFilters {
  const kycRaw = firstParam(searchParams.kyc);
  const kyc =
    kycRaw === 'pending' || kycRaw === 'approved' || kycRaw === 'rejected' ? kycRaw : null;
  const categoryId = firstParam(searchParams.category) || null;
  const trainingRaw = firstParam(searchParams.training);
  const training =
    trainingRaw === 'incomplete' || trainingRaw === 'eligible' ? trainingRaw : null;
  const postcode =
    firstParam(searchParams.postcode)?.trim().toUpperCase().replace(/\s+/g, '') || null;
  const city = firstParam(searchParams.city)?.trim() || null;
  return { kyc, categoryId, training, postcode, city };
}

/** Providers whose area pattern covers any postcode known in the city. */
export function providerIdsCoveringCityPostcodes(
  areas: { provider_id: string; postcode_pattern: string }[],
  cityPostcodes: string[],
): Set<string> {
  const ids = new Set<string>();
  const validPostcodes = cityPostcodes.filter(Boolean);
  if (validPostcodes.length === 0) return ids;

  for (const area of areas) {
      if (validPostcodes.some((pc) => matchesPostcodePattern(pc, area.postcode_pattern))) {
        ids.add(area.provider_id);
      }
    }
    return ids;
  }

  /** Providers whose service areas overlap the configured postcode districts of a named city/region. */
  export function providerIdsMatchingCityPatterns(
    areas: { provider_id: string; postcode_pattern: string }[],
    city: string,
  ): Set<string> {
    const ids = new Set<string>();
    const cities = findOperatingCityByName(city);
    if (cities.length === 0) return ids;

    const cityPatterns = cities.flatMap((c) => c.patterns);
    for (const area of areas) {
      if (cityPatterns.some((pattern) => postcodePatternsOverlap(area.postcode_pattern, pattern))) {
        ids.add(area.provider_id);
      }
    }
    return ids;
  }
