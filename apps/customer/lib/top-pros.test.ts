import { describe, expect, it } from 'vitest';
import { sortProsByDistance } from './top-pros';
import type { HomepagePro } from './homepage-data';

const pro = (id: string, lat?: number, ratingAvg = 4, ratingCount = 1): HomepagePro => ({
  id,
  name: id,
  ratingAvg,
  ratingCount,
  dbsChecked: false,
  ...(lat === undefined ? {} : { location: { lat, lng: 0 } }),
});

describe('sortProsByDistance', () => {
  it('returns the input unchanged without a customer location', () => {
    const pros = [pro('a', 51.51), pro('b', 51.52)];

    expect(sortProsByDistance(pros, null)).toBe(pros);
  });

  it('puts the nearest pros first', () => {
    const pros = [pro('far', 52), pro('near', 51.501), pro('mid', 51.7)];

    expect(sortProsByDistance(pros, { lat: 51.5, lng: 0 }).map((item) => item.id)).toEqual([
      'near',
      'mid',
      'far',
    ]);
  });

  it('uses rating average, then rating count, for equal distances', () => {
    const pros = [pro('count', 51.5, 4, 20), pro('avg', 51.5, 4.5, 1), pro('low', 51.5, 4, 2)];

    expect(sortProsByDistance(pros, { lat: 51.5, lng: 0 }).map((item) => item.id)).toEqual([
      'avg',
      'count',
      'low',
    ]);
  });

  it('puts pros without a location last', () => {
    const pros = [pro('unknown'), pro('located', 51.5)];

    expect(sortProsByDistance(pros, { lat: 51.5, lng: 0 }).map((item) => item.id)).toEqual([
      'located',
      'unknown',
    ]);
  });

  it('does not mutate the input array', () => {
    const pros = [pro('far', 52), pro('near', 51.5)];
    const before = [...pros];

    const sorted = sortProsByDistance(pros, { lat: 51.5, lng: 0 });

    expect(sorted).not.toBe(pros);
    expect(pros).toEqual(before);
  });
});
