import { describe, expect, it } from 'vitest';
import { buildWeeklyEarnings, weeklyWindow } from './weekly-earnings';

describe('weekly earnings are bucketed by London day', () => {
  // Saturday 14 Nov 2026 18:44 in London. A device on India time already reads Sunday.
  const completed = '2026-11-14T18:44:52.483Z';
  const now = new Date('2026-11-14T18:50:00Z');

  it('puts a Saturday-evening London job under Sat, last bar = today', () => {
    const series = buildWeeklyEarnings([{ completed_at: completed, price_pence: 3000 }], now);
    expect(series.map((d) => d.day)).toEqual(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']);
    expect(series.at(-1)).toMatchObject({ date: '2026-11-14', day: 'Sat', amountPence: 3000, heightPercent: 100 });
  });

  it('window is 7 London days ending at tomorrow midnight, BST included', () => {
    expect(weeklyWindow(now)).toEqual({
      start: new Date('2026-11-08T00:00:00Z'),
      end: new Date('2026-11-15T00:00:00Z'),
    });
    // 1 July: London is UTC+1, so its midnight is 23:00 UTC the day before.
    expect(weeklyWindow(new Date('2026-07-01T10:00:00Z')).end).toEqual(new Date('2026-07-01T23:00:00Z'));
  });
});
