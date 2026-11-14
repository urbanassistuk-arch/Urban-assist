import { describe, expect, it } from 'vitest';
import { isUuid, orSearchTerm, pageParams } from './validate';

describe('isUuid', () => {
  it('accepts canonical v4 UUIDs', () => {
    expect(isUuid('e1000000-0000-4000-8000-000000000001')).toBe(true);
  });

  it('rejects SQLi / path-traversal / empty input', () => {
    expect(isUuid("' OR 1=1 --")).toBe(false);
    expect(isUuid('../../etc/passwd')).toBe(false);
    expect(isUuid('')).toBe(false);
    expect(isUuid(null)).toBe(false);
    expect(isUuid(undefined)).toBe(false);
    expect(isUuid('not-a-uuid')).toBe(false);
  });
});

describe('orSearchTerm', () => {
  it('strips PostgREST or() metacharacters', () => {
    expect(orSearchTerm('a%b,c(d)e')).toBe('abcde');
    expect(orSearchTerm('plain query')).toBe('plain query');
  });

  it('caps length so a pasted blob cannot blow up the filter', () => {
    expect(orSearchTerm('x'.repeat(500)).length).toBe(100);
  });
});

describe('pageParams', () => {
  const sp = (q: string) => new URL(`http://x/?${q}`).searchParams;

  it('defaults to 50/0', () => {
    expect(pageParams(sp(''))).toEqual({ limit: 50, offset: 0 });
  });

  it('caps limit at maxLimit and floors at 1', () => {
    expect(pageParams(sp('limit=999999'))).toEqual({ limit: 100, offset: 0 });
    expect(pageParams(sp('limit=0'))).toEqual({ limit: 1, offset: 0 });
    expect(pageParams(sp('limit=abc'))).toEqual({ limit: 50, offset: 0 });
  });

  it('clamps negative offsets to 0', () => {
    expect(pageParams(sp('offset=-5'))).toEqual({ limit: 50, offset: 0 });
    expect(pageParams(sp('limit=10&offset=20'))).toEqual({ limit: 10, offset: 20 });
  });
});

describe('safeInternalPath', () => {
  it('keeps same-origin paths and rejects every off-origin shape', async () => {
    const { safeInternalPath } = await import('./validate');
    expect(safeInternalPath('/book/abc?x=1')).toBe('/book/abc?x=1');
    for (const bad of ['//evil.com', '/\\evil.com', '/\t/evil.com', '/\n/evil.com', 'https://evil.com', 'evil.com', '', null]) {
      expect(safeInternalPath(bad)).toBe('/');
    }
  });
});
