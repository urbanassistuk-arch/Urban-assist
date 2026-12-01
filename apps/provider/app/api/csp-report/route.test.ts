import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { _clearMemoryRateLimitsForTests } from '@urban-assist/integrations/redis';

const { POST } = await import('./route');

function post(headers: Record<string, string>, body: string) {
  return POST(
    new Request('http://local/api/csp-report', { method: 'POST', headers, body }) as any,
  );
}

describe('POST /api/csp-report (provider)', () => {
  let warn: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    _clearMemoryRateLimitsForTests();
    warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    warn.mockRestore();
  });

  it('accepts valid reports and rate-limits bursts with 429', async () => {
    const headers = { 'content-type': 'application/json', 'x-real-ip': '203.0.113.11' };
    for (let i = 0; i < 30; i++) {
      const res = await post(headers, '{}');
      expect(res.status).toBe(204);
    }
    warn.mockClear();

    const blocked = await post(headers, '{}');
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get('Retry-After'))).toBeGreaterThanOrEqual(1);
    expect(warn).not.toHaveBeenCalled();
  });

  it('ignores JSON null and array containing null with 204', async () => {
    const headers = { 'content-type': 'application/json', 'x-real-ip': '203.0.113.21' };
    const rNull = await post(headers, 'null');
    expect(rNull.status).toBe(204);
    const rArr = await post(headers, JSON.stringify([{ body: null }]));
    expect(rArr.status).toBe(204);
    expect(warn).not.toHaveBeenCalled();
  });
});
