import { describe, expect, it } from 'vitest';
import { overDebtCap } from './matching-engine';

describe('overDebtCap', () => {
  const balances = [
    { provider_id: 'under', owed_pence: 9_999 },
    { provider_id: 'at', owed_pence: 10_000 },
    { provider_id: 'over', owed_pence: '10001' }, // bigint arrives as a string from some drivers
    { provider_id: 'credit', owed_pence: -500 },
  ];

  it('blocks only providers owing MORE than the cap', () => {
    expect([...overDebtCap(10_000, balances)]).toEqual(['over']);
  });

  it('is off while the cap is 0 or unset', () => {
    expect(overDebtCap(0, balances).size).toBe(0);
    expect(overDebtCap(Number.NaN, balances).size).toBe(0);
  });
});
