import { describe, expect, it, vi } from 'vitest';
import { arrivalConfidence, getBestPosition, toEvidence, type BestFix } from './geolocation';

const NOW = 1_800_000_000_000;
const coords = (accuracy: number, ageMs = 0) => ({
  latitude: 51.5,
  longitude: -0.12,
  accuracy,
  timestamp: NOW - ageMs,
});

describe('getBestPosition', () => {
  it('prefers the more accurate of the quick and precise fixes', async () => {
    const locate = vi.fn().mockResolvedValueOnce(coords(900, 120_000)).mockResolvedValueOnce(coords(12));
    const fix = await getBestPosition({ locate, now: () => NOW });
    expect(fix).toMatchObject({ accuracy: 12, source: 'gps' });
    // quick: low accuracy + 5 min cache; precise: high accuracy within budget
    expect(locate.mock.calls[0][0]).toMatchObject({ enableHighAccuracy: false, maximumAge: 300_000 });
    expect(locate.mock.calls[1][0]).toMatchObject({ enableHighAccuracy: true });
  });

  it('falls back to the cached fix when the precise one times out', async () => {
    const locate = vi.fn().mockResolvedValueOnce(coords(400, 120_000)).mockResolvedValueOnce(null);
    expect(await getBestPosition({ locate, now: () => NOW })).toMatchObject({ accuracy: 400, source: 'cached' });
  });

  it('returns null (never throws) with no fix at all', async () => {
    const locate = vi.fn().mockRejectedValue(new Error('denied'));
    expect(await getBestPosition({ locate, now: () => NOW })).toBeNull();
  });
});

describe('arrivalConfidence — GPS never blocks', () => {
  const door = { lat: 51.5, lng: -0.12 };
  const fix = (accuracy: number, lat = 51.5): BestFix => ({ lat, lng: -0.12, accuracy, timestamp: NOW, source: 'gps' });

  it('accurate fix at the door: high, not outside', () => {
    expect(arrivalConfidence(fix(10), door)).toMatchObject({ confidence: 'high', outside: false });
  });
  it('no fix: none, not outside (arrive)', () => {
    expect(arrivalConfidence(null, door)).toEqual({ confidence: 'none', outside: false, distance: null });
  });
  it('fix too poor to judge: low, not outside (arrive)', () => {
    expect(arrivalConfidence(fix(800, 51.6), door)).toMatchObject({ confidence: 'low', outside: false });
  });
  it('no address pin: low, not outside', () => {
    expect(arrivalConfidence(fix(10), null)).toMatchObject({ confidence: 'low', outside: false });
  });
  it('accurate fix ~1.1km away: outside (warning + override)', () => {
    const r = arrivalConfidence(fix(10, 51.51), door);
    expect(r.outside).toBe(true);
    expect(r.distance).toBeGreaterThan(1000);
  });
});

describe('toEvidence', () => {
  it('serialises a fix', () => {
    const e = toEvidence({ lat: 1, lng: 2, accuracy: 12.6, timestamp: NOW, source: 'cached' }, 'manual');
    expect(e).toEqual({ lat: 1, lng: 2, accuracy: 13, recorded_at: new Date(NOW).toISOString(), source: 'cached', confidence: 'manual' });
  });
  it('a missing fix is all-null with its confidence', () => {
    expect(toEvidence(null, 'none')).toEqual({ lat: null, lng: null, accuracy: null, recorded_at: null, source: null, confidence: 'none' });
  });
});
