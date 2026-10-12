import { NextResponse } from 'next/server';

// One CSV writer for every admin export (PR7). The injection guard matters:
// a value starting with = + @ - is a formula in Excel/Sheets, and exports
// carry customer-typed text (names, reasons). Prefixing a quote makes it text.
export function csvCell(value: unknown): string {
  let text = value == null ? '' : String(value);
  if (/^[=+@-]/.test(text)) text = "'" + text;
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
