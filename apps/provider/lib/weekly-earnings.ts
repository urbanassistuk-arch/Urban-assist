export interface WeeklyEarning {
  date: string;
  day: string;
  amountPence: number;
  heightPercent: number;
}

interface CompletedBookingAmount {
  completed_at: string | null;
  price_pence: number | null;
}

// Days are London days, not the browser's. The job list beside this chart prints
// London dates (ukDate), so bucketing by the device clock put a Saturday-evening job
// under "Sun" for anyone whose phone is set ahead of UK time.
const LONDON = 'Europe/London';

/** YYYY-MM-DD of the London calendar day an instant falls on. */
export function londonDateKey(date: Date): string {
  return date.toLocaleDateString('en-CA', { timeZone: LONDON });
}

/** The instant a London calendar day starts. */
function londonMidnight(key: string): Date {
  const [y, m, d] = key.split('-').map(Number) as [number, number, number];
  const utcMidnight = Date.UTC(y, m - 1, d);
  // London reads 00 (GMT) or 01 (BST) at UTC midnight; clocks change at 01:00, never here.
  const hour = Number(
    new Intl.DateTimeFormat('en-GB', { timeZone: LONDON, hour: '2-digit', hourCycle: 'h23' }).format(
      new Date(utcMidnight),
    ),
  );
  return new Date(utcMidnight - hour * 3_600_000);
}

/** Key of the London day `offset` days from `key` (noon-UTC arithmetic dodges DST). */
function shiftKey(key: string, offset: number): string {
  const [y, m, d] = key.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + offset, 12)).toISOString().slice(0, 10);
}

/** The last 7 London days including today: [start, end). */
export function weeklyWindow(now = new Date()) {
  const today = londonDateKey(now);
  return { start: londonMidnight(shiftKey(today, -6)), end: londonMidnight(shiftKey(today, 1)) };
}

export function buildWeeklyEarnings(
  bookings: CompletedBookingAmount[],
  now = new Date(),
): WeeklyEarning[] {
  const today = londonDateKey(now);
  const amounts = new Map<string, number>();

  for (const booking of bookings) {
    if (!booking.completed_at) continue;
    const key = londonDateKey(new Date(booking.completed_at));
    amounts.set(key, (amounts.get(key) ?? 0) + (booking.price_pence ?? 0));
  }

  const series = Array.from({ length: 7 }, (_, index) => {
    const key = shiftKey(today, index - 6);
    return {
      date: key,
      day: new Date(`${key}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' }),
      amountPence: amounts.get(key) ?? 0,
      heightPercent: 0,
    };
  });
  const max = Math.max(...series.map((entry) => entry.amountPence));

  return series.map((entry) => ({
    ...entry,
    heightPercent: max === 0 ? 0 : Math.round((entry.amountPence / max) * 100),
  }));
}
