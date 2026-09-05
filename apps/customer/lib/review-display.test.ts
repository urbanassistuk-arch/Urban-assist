import { describe, expect, it } from 'vitest';
import { reviewAuthorName, reviewBody } from './review-display';

describe('review display formatting', () => {
  it('removes structured trait tags from visible review copy', () => {
    expect(reviewBody('Great work. [Stood out: Professional, Punctual]')).toBe('Great work.');
  });

  it('replaces empty and dash-only attributions', () => {
    expect(reviewAuthorName('—')).toBe('Verified customer');
    expect(reviewAuthorName('  ')).toBe('Verified customer');
    expect(reviewAuthorName('Sam')).toBe('Sam');
  });

  it('masks every multi-word name to "First L."', () => {
    expect(reviewAuthorName('Test User')).toBe('Test U.');
    expect(reviewAuthorName('Aniket Kumar')).toBe('Aniket K.');
    expect(reviewAuthorName('  Mary Anne  smith ')).toBe('Mary S.');
  });
});
