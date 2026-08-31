import { describe, expect, it } from 'vitest';
import { parseCompletionReport } from './completion-report';

describe('parseCompletionReport', () => {
  // The bug this exists to prevent: the column holds a JSON *string*, so a
  // `typeof v === 'string' ? v : v?.notes` check dumped the raw JSON onto the
  // provider's invoice.
  it('reads notes out of the stored JSON string', () => {
    const stored = JSON.stringify({ notes: 'Fixed the leak', storage_path: 'proof/1.jpg' });

    expect(parseCompletionReport(stored)).toEqual({
      notes: 'Fixed the leak',
      storage_path: 'proof/1.jpg',
    });
  });

  it('defaults a missing storage_path to null', () => {
    expect(parseCompletionReport(JSON.stringify({ notes: 'Done' }))).toEqual({
      notes: 'Done',
      storage_path: null,
    });
  });

  it.each([
    ['not json at all', 'plain text note'],
    ['json without notes', JSON.stringify({ storage_path: 'a.jpg' })],
    ['notes of the wrong type', JSON.stringify({ notes: 42 })],
    ['a non-string value', { notes: 'already an object' }],
    ['null', null],
  ])('returns null for %s', (_label, value) => {
    expect(parseCompletionReport(value)).toBeNull();
  });
});
