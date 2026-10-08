import { describe, expect, it } from 'vitest';
import {
  applyBookingPreset,
  defaultBookingSort,
  listAdminBookings,
  londonDayBoundsUtc,
  readBookingFilters,
  readBookingPaging,
  todayLondonIso,
  withParams,
} from './admin-bookings';

const emptyBase = {
  unassigned: false,
  withPreference: false,
};

describe('applyBookingPreset', () => {
  it('expands needs_match and preference_pending', () => {
    expect(applyBookingPreset('needs_match', emptyBase).unassigned).toBe(true);
    expect(applyBookingPreset('preference_pending', emptyBase)).toMatchObject({
      unassigned: true,
      withPreference: true,
      preset: 'preference_pending',
    });
  });

  it('sets today window and disputed status', () => {
    expect(applyBookingPreset('today', emptyBase, '2026-08-03')).toMatchObject({
      from: '2026-08-03',
      to: '2026-08-03',
      preset: 'today',
    });
    expect(applyBookingPreset('disputed', emptyBase)).toMatchObject({
      status: 'disputed',
      preset: 'disputed',
    });
  });

  it('ignores unknown presets', () => {
    expect(applyBookingPreset('nope', emptyBase).preset).toBeNull();
  });
});

describe('readBookingFilters', () => {
  it('applies preset then lets explicit params override', () => {
    expect(readBookingFilters({ preset: 'needs_match' }, '2026-08-03')).toMatchObject({
      unassigned: true,
      preset: 'needs_match',
    });
    expect(
      readBookingFilters({ preset: 'today', from: '2026-01-01', to: '2026-01-02' }, '2026-08-03'),
    ).toMatchObject({
      from: '2026-01-01',
      to: '2026-01-02',
      preset: 'today',
    });
  });
});

describe('readBookingFilters dates', () => {
  it('drops malformed from/to instead of throwing downstream', () => {
    expect(readBookingFilters({ from: 'abc', to: 'not-a-date' })).toMatchObject({
      from: undefined,
      to: undefined,
    });
  });
});

describe('todayLondonIso', () => {
  it('returns YYYY-MM-DD', () => {
    expect(todayLondonIso(new Date('2026-08-03T12:00:00Z'))).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe('defaultBookingSort', () => {
  it.each([
    ['needs_match', 'scheduled_at', 'asc'],
    ['preference_pending', 'scheduled_at', 'asc'],
    ['today', 'scheduled_at', 'asc'],
    ['disputed', 'created_at', 'desc'],
    [null, 'created_at', 'desc'],
  ] as const)('preset %s sorts by %s %s', (preset, sort, dir) => {
    expect(defaultBookingSort(preset)).toEqual({ sort, dir });
  });
});

describe('readBookingPaging', () => {
  it('returns defaults when input is empty', () => {
    expect(readBookingPaging({}, null)).toEqual({
      page: 1,
      pageSize: 50,
      sort: 'created_at',
      dir: 'desc',
    });
  });

  it.each(['0', '-3'])('clamps page=%s to 1', (page) => {
    expect(readBookingPaging({ page }, null).page).toBe(1);
  });

  it('maps non-numeric page to 1', () => {
    expect(readBookingPaging({ page: 'abc' }, null).page).toBe(1);
  });

  it('rejects limit=33 to default 50 and keeps valid sizes', () => {
    expect(readBookingPaging({ limit: '33' }, null).pageSize).toBe(50);
    expect(readBookingPaging({ limit: '25' }, null).pageSize).toBe(25);
    expect(readBookingPaging({ limit: '100' }, null).pageSize).toBe(100);
  });

  it('rejects sort=password to preset default', () => {
    expect(readBookingPaging({ sort: 'password' }, null).sort).toBe('created_at');
  });

  it('rejects dir=sideways to preset default', () => {
    expect(readBookingPaging({ dir: 'sideways' }, null).dir).toBe('desc');
  });

  it.each([
    ['needs_match', 'scheduled_at', 'asc'],
    ['preference_pending', 'scheduled_at', 'asc'],
    ['today', 'scheduled_at', 'asc'],
    ['disputed', 'created_at', 'desc'],
    [null, 'created_at', 'desc'],
  ] as const)('uses preset %s default sort %s %s', (preset, sort, dir) => {
    expect(readBookingPaging({}, preset)).toMatchObject({ sort, dir });
  });

  it('lets explicit sort override the preset default', () => {
    expect(
      readBookingPaging({ sort: 'total_pence' }, 'needs_match'),
    ).toMatchObject({ sort: 'total_pence', dir: 'asc' });
    expect(
      readBookingPaging({ sort: 'created_at', dir: 'desc' }, 'today'),
    ).toMatchObject({ sort: 'created_at', dir: 'desc' });
  });
});

describe('londonDayBoundsUtc', () => {
  it('maps BST day 2026-07-15 to 23:00Z boundaries', () => {
    expect(londonDayBoundsUtc('2026-07-15')).toEqual({
      start: '2026-07-14T23:00:00.000Z',
      end: '2026-07-15T23:00:00.000Z',
    });
  });

  it('maps GMT day 2026-01-15 to midnightZ boundaries', () => {
    expect(londonDayBoundsUtc('2026-01-15')).toEqual({
      start: '2026-01-15T00:00:00.000Z',
      end: '2026-01-16T00:00:00.000Z',
    });
  });

  it('gives the BST->GMT switch day 2026-10-25 a 25-hour span', () => {
    const { start, end } = londonDayBoundsUtc('2026-10-25');
    expect(start).toBe('2026-10-24T23:00:00.000Z');
    expect(Date.parse(end) - Date.parse(start)).toBe(90_000_000);
  });
});

describe('withParams', () => {
  it('copies existing params unchanged with empty overrides', () => {
    expect(withParams({ status: 'assigned', page: '3' }, {})).toBe(
      '?status=assigned&page=3',
    );
  });

  it('overrides page while preserving filters', () => {
    expect(withParams({ status: 'assigned', page: '3' }, { page: 4 })).toBe(
      '?status=assigned&page=4',
    );
  });

  it('deletes key when override is undefined', () => {
    expect(withParams({ status: 'assigned', page: '3' }, { page: undefined })).toBe(
      '?status=assigned',
    );
  });

  it('uses first value for array params', () => {
    expect(withParams({ status: ['assigned', 'cancelled'] }, {})).toBe(
      '?status=assigned',
    );
  });
});

describe('listAdminBookings out-of-range', () => {
  it('clamps out-of-range page on PGRST103 and re-runs', async () => {
    const script = [
      { data: null, error: { code: 'PGRST103' }, count: null },
      { data: null, error: null, count: 40 },
      { data: [{ id: 'x' }], error: null, count: 40 },
    ];
    let lastRange: [number, number] | undefined;
    const stub: any = {
      from: () => stub, select: () => stub, order: () => stub,
      range: (f: number, t: number) => { lastRange = [f, t]; return stub; },
      in: () => stub, is: () => stub, eq: () => stub, gte: () => stub,
      lt: () => stub, ilike: () => stub, not: () => stub,
      then: (res: any, rej: any) => Promise.resolve(script.shift()).then(res, rej),
    };
    const res = await listAdminBookings(stub, emptyBase as any, {
      page: 999, pageSize: 50, sort: 'created_at', dir: 'desc',
    });
    expect(res.page).toBe(1);
    expect(res.pageCount).toBe(1);
    expect(lastRange).toEqual([0, 49]);
  });

  it('rejects on non-PGRST103 error', async () => {
    const stub: any = {
      from: () => stub, select: () => stub, order: () => stub, range: () => stub,
      in: () => stub, is: () => stub, eq: () => stub, gte: () => stub,
      lt: () => stub, ilike: () => stub, not: () => stub,
      then: (res: any, rej: any) =>
        Promise.resolve({ data: null, error: { code: 'XX000' } }).then(res, rej),
    };
    await expect(
      listAdminBookings(stub, emptyBase as any, {
        page: 999, pageSize: 50, sort: 'created_at', dir: 'desc',
      }),
    ).rejects.toEqual({ code: 'XX000' });
  });
});
