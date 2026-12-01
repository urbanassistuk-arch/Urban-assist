import { describe, expect, it } from 'vitest';
import { safeJsonLd } from './json-ld';

describe('safeJsonLd', () => {
  it('escapes <, >, &, U+2028, and U+2029 so script tags cannot break out', () => {
    const payload = {
      '@type': 'Review',
      reviewBody: 'Great</script><script>alert(1)</script><!-- & \u2028\u2029',
    };

    const serialized = safeJsonLd(payload);

    expect(serialized).not.toContain('<');
    expect(serialized).not.toContain('>');
    expect(serialized).not.toContain('&');
    expect(serialized).not.toContain('\u2028');
    expect(serialized).not.toContain('\u2029');
    expect(serialized).toContain('\\u003c/script\\u003e');
    expect(serialized).toContain('\\u0026');
    expect(serialized).toContain('\\u2028\\u2029');
    expect(JSON.parse(serialized)).toEqual(payload);
  });

  it('serialises undefined safely as null', () => {
    expect(safeJsonLd(undefined)).toBe('null');
  });
});
