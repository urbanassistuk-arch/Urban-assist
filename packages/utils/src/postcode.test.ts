import { describe, expect, it } from 'vitest';
import fixtures from './postcode-fixtures.json';
import {
  extractUkOutcode,
  isValidPostcodePattern,
  matchesPostcodePattern,
  normalizePostcode,
  postcodePatternsOverlap,
} from './postcode';
import {
  findOperatingCityByName,
  findOperatingCityByPostcode,
  formatOperatingCityList,
  OPERATING_CITIES,
} from './operating-areas';

describe('postcode matcher shared fixtures', () => {
  for (const { postcode, pattern, expected } of fixtures) {
    it(`matchesPostcodePattern(${JSON.stringify(postcode)}, ${JSON.stringify(pattern)}) === ${expected}`, () => {
      expect(matchesPostcodePattern(postcode, pattern)).toBe(expected);
    });
  }
});

describe('normalizePostcode and extractUkOutcode', () => {
  it('normalises whitespace and case', () => {
    expect(normalizePostcode('  po1 2ab ')).toBe('PO12AB');
    expect(normalizePostcode(null)).toBe('');
  });

  it('extracts outcodes from full postcodes and bare outcodes only', () => {
    expect(extractUkOutcode('PO1 2AB')).toBe('PO1');
    expect(extractUkOutcode('PO14 1AA')).toBe('PO14');
    expect(extractUkOutcode('SW1A 1AA')).toBe('SW1A');
    expect(extractUkOutcode('SO23')).toBe('SO23');
    expect(extractUkOutcode('SW')).toBeNull();
    expect(extractUkOutcode('700001')).toBeNull();
    expect(extractUkOutcode('SW1A1')).toBeNull();
  });
});

describe('isValidPostcodePattern', () => {
  it('accepts valid 2–8 char UK area, district, sub-district, and full patterns', () => {
    for (const valid of ['SW', 'PO', 'SO', 'PO1', 'PO14', 'SO21', 'SW1A', 'EC1A', 'SW1A 1AA', 'PO1 2AB']) {
      expect(isValidPostcodePattern(valid), valid).toBe(true);
    }
  });

  it('rejects 1-letter areas, non-UK strings, and sector fragments', () => {
    for (const invalid of ['', 'E', 'N', 'W', '700', '700001', 'SW1A1', 'PO1A1', 'INVALID', null]) {
      expect(isValidPostcodePattern(invalid), String(invalid)).toBe(false);
    }
  });
});

describe('postcodePatternsOverlap', () => {
  it('detects overlapping areas, districts, and full postcodes without bleed', () => {
    expect(postcodePatternsOverlap('SW', 'SW')).toBe(true);
    expect(postcodePatternsOverlap('PO', 'PO1')).toBe(true);
    expect(postcodePatternsOverlap('PO1', 'PO')).toBe(true);
    expect(postcodePatternsOverlap('PO', 'PO14')).toBe(true);
    expect(postcodePatternsOverlap('SW1', 'SW1A')).toBe(true);
    expect(postcodePatternsOverlap('SW1', 'SW1A 1AA')).toBe(true);
    expect(postcodePatternsOverlap('E', 'E1')).toBe(true);

    expect(postcodePatternsOverlap('PO1', 'PO14')).toBe(false);
    expect(postcodePatternsOverlap('PO3', 'PO30')).toBe(false);
    expect(postcodePatternsOverlap('SW1', 'SW10')).toBe(false);
    expect(postcodePatternsOverlap('E', 'EC1A')).toBe(false);
    expect(postcodePatternsOverlap('700', '700')).toBe(false);
    expect(postcodePatternsOverlap('SW1A1', 'SW1A1')).toBe(false);
  });
});

describe('operating areas registry', () => {
  it('resolves Portsmouth, Winchester, Fareham, and inner London postcodes', () => {
    expect(findOperatingCityByPostcode('PO1 2AB')?.slug).toBe('portsmouth');
    expect(findOperatingCityByPostcode('PO6 1AA')?.slug).toBe('portsmouth');
    expect(findOperatingCityByPostcode('SO21 1AA')?.slug).toBe('winchester');
    expect(findOperatingCityByPostcode('SO23 9BE')?.slug).toBe('winchester');
    expect(findOperatingCityByPostcode('PO14 1AA')?.slug).toBe('fareham');
    expect(findOperatingCityByPostcode('PO17 5AA')?.slug).toBe('fareham');
    expect(findOperatingCityByPostcode('EC1A 1BB')?.slug).toBe('london');
    expect(findOperatingCityByPostcode('N1 0PQ')?.slug).toBe('london');
  });

  it('returns null for Isle of Wight, neighbouring towns, and outer London boroughs', () => {
    expect(findOperatingCityByPostcode('PO30 1AA')).toBeNull();
    expect(findOperatingCityByPostcode('PO7 7AA')).toBeNull();
    expect(findOperatingCityByPostcode('SO24 9AA')).toBeNull();
    expect(findOperatingCityByPostcode('SO31 6AA')).toBeNull();
    expect(findOperatingCityByPostcode('CR0 1AA')).toBeNull();
    expect(findOperatingCityByPostcode('700001')).toBeNull();
  });

  it('finds operating cities by name or region', () => {
    expect(findOperatingCityByName('Portsmouth').map((c) => c.slug)).toEqual(['portsmouth']);
    expect(findOperatingCityByName('winchester').map((c) => c.slug)).toEqual(['winchester']);
    expect(findOperatingCityByName('Fareham').map((c) => c.slug)).toEqual(['fareham']);
    expect(findOperatingCityByName('Hampshire').map((c) => c.slug)).toEqual([
      'portsmouth',
      'winchester',
      'fareham',
    ]);
    expect(OPERATING_CITIES).toHaveLength(4);
    expect(formatOperatingCityList()).toBe('London, Portsmouth, Winchester and Fareham');
  });
});
