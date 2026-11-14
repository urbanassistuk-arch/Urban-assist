import { describe, expect, it } from 'vitest';
import { csvCell, csvResponse, fetchAllRows, toCsv } from './csv-export';

describe('csv-export', () => {
  it('quotes, escapes and neutralises formula prefixes', () => {
    expect(csvCell('plain')).toBe('"plain"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('=HYPERLINK("http://x")')).toBe(`"'=HYPERLINK(""http://x"")"`);
    expect(csvCell('-5')).toBe(`"'-5"`);
    expect(csvCell('\t=1+1')).toBe(`"'\t=1+1"`);
    expect(csvCell('\r=1+1')).toBe(`"'\r=1+1"`);
    expect(csvCell(null)).toBe('""');
    expect(csvCell(12)).toBe('"12"');
  });

  it('joins rows with CRLF', () => {
    expect(toCsv([['a', 'b'], [1, null]])).toBe('"a","b"\r\n"1",""');
  });

  it('builds an attachment response that is never cached', async () => {
    const res = csvResponse('x.csv', [['h'], ['v']]);
    expect(res.headers.get('content-type')).toContain('text/csv');
    expect(res.headers.get('content-disposition')).toBe('attachment; filename="x.csv"');
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.text()).toBe('"h"\r\n"v"');
  });
});

describe('fetchAllRows (audit #8: PostgREST max_rows silently capped exports)', () => {
  // A fake table of n rows served through a server that caps each response at maxRows.
  const server = (n: number, maxRows: number) => async (from: number, to: number) => {
    if (from >= n && n > 0) return { data: null, error: { code: 'PGRST103' } };
    const end = Math.min(to + 1, n, from + maxRows);
    return { data: Array.from({ length: Math.max(end - from, 0) }, (_, i) => from + i), error: null };
  };

  it('reads past a 1000-row server cap, in order, without gaps or repeats', async () => {
    const rows = await fetchAllRows(server(2500, 1000));
    expect(rows).toHaveLength(2500);
    expect(rows).toEqual(Array.from({ length: 2500 }, (_, i) => i));
  });

  it('works when the server cap is below the page size', async () => {
    expect(await fetchAllRows(server(1234, 300))).toHaveLength(1234);
  });

  it('stops at the cap, and on an exact page multiple (PGRST103)', async () => {
    expect(await fetchAllRows(server(5000, 1000), 1500)).toHaveLength(1500);
    expect(await fetchAllRows(server(2000, 1000))).toHaveLength(2000);
    expect(await fetchAllRows(server(0, 1000))).toEqual([]);
  });

  it('rethrows real errors', async () => {
    await expect(fetchAllRows(async () => ({ data: null, error: { code: '42501', message: 'denied' } }))).rejects.toMatchObject({ code: '42501' });
  });
});
