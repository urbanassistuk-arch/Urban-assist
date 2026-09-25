import { describe, expect, it } from 'vitest';
import { marginPreview } from './chef-margin';

describe('marginPreview', () => {
  it('matches the saved-quote figure (£450 / £320 → £130, ~29%)', () => {
    expect(marginPreview('450.00', '320.00')).toEqual({
      kind: 'ok',
      payoutPence: 32000,
      marginPence: 13000,
      percent: 29,
    });
  });

  it('flags payout above quoted as negative', () => {
    expect(marginPreview('100', '200')).toMatchObject({ kind: 'negative', marginPence: -10000 });
  });

  it('is incomplete until both prices are valid', () => {
    expect(marginPreview('', '320')).toEqual({ kind: 'incomplete' });
    expect(marginPreview('450', '0')).toEqual({ kind: 'incomplete' });
    expect(marginPreview('abc', '320')).toEqual({ kind: 'incomplete' });
  });
});
