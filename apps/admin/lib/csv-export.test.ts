import { describe, expect, it } from 'vitest';
import { csvCell, csvResponse, toCsv } from './csv-export';

describe('csv-export', () => {
  it('quotes, escapes and neutralises formula prefixes', () => {
    expect(csvCell('plain')).toBe('"plain"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('=HYPERLINK("http://x")')).toBe(`"'=HYPERLINK(""http://x"")"`);
    expect(csvCell('-5')).toBe(`"'-5"`);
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
