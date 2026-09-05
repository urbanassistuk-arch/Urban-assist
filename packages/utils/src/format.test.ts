import { describe, expect, it } from 'vitest';
import {
  londonWallTimeToUtc,
  utcToLondonWallTime,
  londonDateKey,
  durationLabel,
  formatRating,
} from './index';

describe('London wall-clock ↔ UTC', () => {
  it('maps BST (summer) wall time one hour back to UTC', () => {
    expect(londonWallTimeToUtc('2026-08-10T10:00').toISOString()).toBe('2026-08-10T09:00:00.000Z');
  });

  it('maps GMT (winter) wall time straight through', () => {
    expect(londonWallTimeToUtc('2026-01-10T10:00').toISOString()).toBe('2026-01-10T10:00:00.000Z');
  });

  it('handles the spring-forward morning (clocks jump 01:00 → 02:00)', () => {
    // 2026-03-29 is the last Sunday in March.
    expect(londonWallTimeToUtc('2026-03-29T08:00').toISOString()).toBe('2026-03-29T07:00:00.000Z');
    expect(londonWallTimeToUtc('2026-03-29T00:30').toISOString()).toBe('2026-03-29T00:30:00.000Z');
  });

  it('round-trips', () => {
    for (const wall of ['2026-08-10T18:00', '2026-01-02T08:00', '2026-10-25T12:00']) {
      expect(utcToLondonWallTime(londonWallTimeToUtc(wall))).toBe(wall);
    }
  });

  it('reads the London calendar day, not the device one', () => {
    // 23:30 UTC on 9 Aug is already 10 Aug in London (BST).
    expect(londonDateKey(new Date('2026-08-09T23:30:00Z'))).toBe('2026-08-10');
  });

  // The two DST edge hours. No booking slot lands on them (SLOT_HOURS start at
  // 08:00), but the resolution is deliberate and this pins it.
  it('maps the nonexistent spring-forward hour onto BST (01:30 → 02:30 BST)', () => {
    // Clocks jump 01:00 GMT → 02:00 BST on 29 Mar 2026; 01:30 wall never happens.
    expect(londonWallTimeToUtc('2026-03-29T01:30').toISOString()).toBe('2026-03-29T01:30:00.000Z');
  });

  it('resolves the ambiguous fall-back hour to the later, GMT occurrence', () => {
    // 01:30 happens twice on 25 Oct 2026 (BST then GMT); we take GMT.
    expect(londonWallTimeToUtc('2026-10-25T01:30').toISOString()).toBe('2026-10-25T01:30:00.000Z');
  });
});

describe('durationLabel', () => {
  it('renders the offer TTL in the unit that reads naturally', () => {
    expect(durationLabel(600)).toBe('10 minutes');
    expect(durationLabel(60)).toBe('1 minute');
    expect(durationLabel(90)).toBe('90 seconds');
  });
});

describe('formatRating', () => {
  it('renders one decimal everywhere', () => {
    expect(formatRating(4.8)).toBe('4.8');
    expect(formatRating(4.85)).toBe('4.8');
    expect(formatRating(5)).toBe('5.0');
  });
});
