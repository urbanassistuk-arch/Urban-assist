import { describe, expect, it } from 'vitest';
import { grossPence, VAT_RATE } from './constants';

describe('grossPence', () => {
  it('adds VAT to a net catalogue price', () => {
    expect(grossPence(3_000)).toBe(3_600);
  });

  it('rounds to whole pence rather than leaking a fraction into a price string', () => {
    // 2999 * 1.2 = 3598.8
    expect(grossPence(2_999)).toBe(3_599);
    expect(Number.isInteger(grossPence(1_337))).toBe(true);
  });

  it('tracks VAT_RATE rather than a hardcoded 1.2', () => {
    expect(grossPence(10_000)).toBe(Math.round(10_000 * (1 + VAT_RATE)));
  });

  it('leaves zero alone', () => {
    expect(grossPence(0)).toBe(0);
  });
});
