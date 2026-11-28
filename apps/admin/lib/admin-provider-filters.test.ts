import { describe, expect, it } from 'vitest';
import {
  providerIdsCoveringCityPostcodes,
  providerIdsMatchingCityPatterns,
  readProviderFilters,
} from './admin-provider-filters';

describe('readProviderFilters', () => {
  it('parses kyc, category, training, postcode, and city', () => {
    expect(
      readProviderFilters({
        kyc: 'approved',
        category: 'cat-elec',
        training: 'incomplete',
        postcode: 'sw1 a',
        city: ' London ',
      }),
    ).toEqual({
      kyc: 'approved',
      categoryId: 'cat-elec',
      training: 'incomplete',
      postcode: 'SW1A',
      city: 'London',
    });
  });

  it('ignores invalid enum values', () => {
    expect(
      readProviderFilters({
        kyc: 'maybe',
        training: 'all',
        category: '',
        postcode: '  ',
        city: '  ',
      }),
    ).toEqual({
      kyc: null,
      categoryId: null,
      training: null,
      postcode: null,
      city: null,
    });
  });
});

describe('providerIdsCoveringCityPostcodes', () => {
  it('matches area patterns that prefix city postcodes', () => {
    const ids = providerIdsCoveringCityPostcodes(
      [
        { provider_id: 'p1', postcode_pattern: 'N1' },
        { provider_id: 'p2', postcode_pattern: 'SW9' },
        { provider_id: 'p3', postcode_pattern: 'E1' },
      ],
      ['N1 0PQ', 'SW9 6DE'],
    );
    expect(ids).toEqual(new Set(['p1', 'p2']));
  });

  it('respects UK district boundaries for Portsmouth, Fareham, and Winchester', () => {
    const areas = [
      { provider_id: 'portsmouth-1', postcode_pattern: 'PO1' },
      { provider_id: 'portsmouth-3', postcode_pattern: 'PO3' },
      { provider_id: 'fareham-14', postcode_pattern: 'PO14' },
      { provider_id: 'winchester-23', postcode_pattern: 'SO23' },
      { provider_id: 'legacy-700', postcode_pattern: '700' },
    ];
    expect(providerIdsCoveringCityPostcodes(areas, ['PO14 1AA'])).toEqual(new Set(['fareham-14']));
    expect(providerIdsCoveringCityPostcodes(areas, ['PO1 2AB'])).toEqual(new Set(['portsmouth-1']));
    expect(providerIdsCoveringCityPostcodes(areas, ['PO30 1AA'])).toEqual(new Set());
    expect(providerIdsCoveringCityPostcodes(areas, ['SO23 9BE'])).toEqual(new Set(['winchester-23']));
    expect(providerIdsCoveringCityPostcodes(areas, ['SO24 9AA'])).toEqual(new Set());
  });
});

describe('providerIdsMatchingCityPatterns', () => {
  const areas = [
    { provider_id: 'portsmouth-pro', postcode_pattern: 'PO1' },
    { provider_id: 'fareham-pro', postcode_pattern: 'PO14' },
    { provider_id: 'winchester-pro', postcode_pattern: 'SO23' },
    { provider_id: 'london-pro', postcode_pattern: 'SW1A1AA' },
    { provider_id: 'iow-pro', postcode_pattern: 'PO30' },
    { provider_id: 'legacy-pro', postcode_pattern: '700' },
  ];

  it('resolves Portsmouth, Fareham, Winchester, Hampshire, and London without cross-city bleed', () => {
    expect(providerIdsMatchingCityPatterns(areas, 'Portsmouth')).toEqual(new Set(['portsmouth-pro']));
    expect(providerIdsMatchingCityPatterns(areas, 'Fareham')).toEqual(new Set(['fareham-pro']));
    expect(providerIdsMatchingCityPatterns(areas, 'Winchester')).toEqual(new Set(['winchester-pro']));
    expect(providerIdsMatchingCityPatterns(areas, 'Hampshire')).toEqual(
      new Set(['portsmouth-pro', 'fareham-pro', 'winchester-pro']),
    );
    expect(providerIdsMatchingCityPatterns(areas, 'London')).toEqual(new Set(['london-pro']));
    expect(providerIdsMatchingCityPatterns(areas, 'Unknown')).toEqual(new Set());
  });
});
