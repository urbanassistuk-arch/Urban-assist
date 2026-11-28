import { matchesPostcodePattern } from './postcode';

export interface OperatingCity {
  slug: string;
  name: string;
  region: string;
  /** UK postcode patterns (areas or districts) belonging to this city. */
  patterns: readonly string[];
  lat: number;
  lng: number;
}

export const OPERATING_CITIES: readonly OperatingCity[] = [
  {
    slug: 'london',
    name: 'London',
    region: 'London (inner postal areas)',
    patterns: ['E', 'EC', 'N', 'NW', 'SE', 'SW', 'W', 'WC'],
    lat: 51.5074,
    lng: -0.1278,
  },
  {
    slug: 'portsmouth',
    name: 'Portsmouth',
    region: 'Hampshire',
    patterns: ['PO1', 'PO2', 'PO3', 'PO4', 'PO5', 'PO6'],
    lat: 50.8198,
    lng: -1.088,
  },
  {
    slug: 'winchester',
    name: 'Winchester',
    region: 'Hampshire',
    patterns: ['SO21', 'SO22', 'SO23'],
    lat: 51.0632,
    lng: -1.308,
  },
  {
    slug: 'fareham',
    name: 'Fareham',
    region: 'Hampshire',
    patterns: ['PO14', 'PO15', 'PO16', 'PO17'],
    lat: 50.8548,
    lng: -1.1786,
  },
];

export function findOperatingCityByPostcode(
  postcode: string | null | undefined,
): OperatingCity | null {
  if (!postcode) return null;
  for (const city of OPERATING_CITIES) {
    if (city.patterns.some((pattern) => matchesPostcodePattern(postcode, pattern))) {
      return city;
    }
  }
  return null;
}

/** Case-insensitive match against city name or region (e.g. "Portsmouth", "Hampshire"). */
export function findOperatingCityByName(query: string | null | undefined): OperatingCity[] {
  const needle = (query ?? '').trim().toLowerCase();
  if (!needle) return [];
  return OPERATING_CITIES.filter(
    (city) =>
      city.name.toLowerCase().includes(needle) || city.region.toLowerCase().includes(needle),
  );
}

/** Human-readable active cities list, e.g. "London, Portsmouth, Winchester and Fareham". */
export function formatOperatingCityList(): string {
  const names = OPERATING_CITIES.map((city) => city.name);
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}
