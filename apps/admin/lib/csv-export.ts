import { NextResponse } from 'next/server';

// One CSV writer for every admin export (PR7). The injection guard matters:
// a value starting with = + @ - is a formula in Excel/Sheets, and exports
// carry customer-typed text (names, reasons). Prefixing a quote makes it text.
// Tab and CR too (OWASP, audit #18): spreadsheets trim a leading one and then read
// the `=` behind it as a formula.
export function csvCell(value: unknown): string {
  let text = value == null ? '' : String(value);
  if (/^[=+@\-\t\r]/.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}

export function toCsv(rows: unknown[][]): string {
  return rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
}

export function csvResponse(filename: string, rows: unknown[][]): NextResponse {
  return new NextResponse(toCsv(rows), {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="${filename}"`,
      'cache-control': 'no-store',
    },
  });
}

/** Exports are in-memory; this is the ceiling every export route applies. */
export const EXPORT_ROW_CAP = 10_000;

const PAGE = 1000;

/**
 * Reads up to `cap` rows in pages. PostgREST silently caps every response at its
 * max_rows (1000 by default), so a single `.limit(10_000)` returned at most 1000 rows
 * and the export — and its audit row_count — looked complete when it wasn't (audit #8).
 *
 * `page(from, to)` must build a FRESH query each call (builders are single-use) with a
 * total order (add an id tiebreaker) so pages neither skip nor repeat rows. Advances by
 * what actually came back and stops on an empty page, so it is correct for any
 * max_rows, even one below PAGE.
 */
export async function fetchAllRows<T = any>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: any }>,
  cap: number = EXPORT_ROW_CAP,
): Promise<T[]> {
  const rows: T[] = [];
  while (rows.length < cap) {
    const from = rows.length;
    const { data, error } = await page(from, Math.min(from + PAGE, cap) - 1);
    // PGRST103: offset past the last row (exact multiple of the page size).
    if (error) {
      if (error.code === 'PGRST103') break;
      throw error;
    }
    if (!data?.length) break;
    rows.push(...data);
  }
  return rows;
}
