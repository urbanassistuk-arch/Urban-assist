import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { _clearMemoryRateLimitsForTests } from '@urban-assist/integrations/redis';

const { POST } = await import('./route');

function post(headers: Record<string, string>, body: string) {
  return POST(
    new Request('http://local/api/csp-report', { method: 'POST', headers, body }) as any,
  );
}

describe('POST /api/csp-report (public by design)', () => {
  let warn: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    _clearMemoryRateLimitsForTests();
    warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    warn.mockRestore();
  });

  it('stays unauthenticated: a report without any session or signature is accepted', async () => {
    const res = await post(
      { 'content-type': 'application/json' },
      JSON.stringify({
        'csp-report': {
          'effective-directive': 'script-src',
          'blocked-uri': 'https://evil.example/x.js',
          'document-uri': 'https://app.example/',
        },
      }),
    );

    expect(res.status).toBe(204);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('refuses oversized bodies before parsing them', async () => {
    const res = await post({ 'content-length': String(64 * 1024) }, '{}');

    expect(res.status).toBe(204);
    expect(warn).not.toHaveBeenCalled();
  });

  it('accepts the Reporting-API array shape and caps the entries walked', async () => {
    const reports = Array.from({ length: 40 }, (_, i) => ({
      type: 'csp-violation',
      body: { effectiveDirective: `d${i}`, blockedURL: `b${i}` },
    }));

    const res = await post({ 'content-type': 'application/json' }, JSON.stringify(reports));

    expect(res.status).toBe(204);
    expect(warn.mock.calls.length).toBeLessThanOrEqual(10);
  });

  it('never surfaces an error to the browser, even for garbage', async () => {
    const res = await post({}, 'not json at all');

    expect(res.status).toBe(204);
  });

  it('logs directive plus blocked host only — never the authenticated document URL', async () => {
    const res = await post(
      { 'content-type': 'application/json' },
      JSON.stringify({
        'csp-report': {
          'effective-directive': 'script-src',
          'blocked-uri': 'https://evil.example/x.js?token=secret',
          'document-uri': 'https://app.example/bookings/secret-id',
        },
      }),
    );

    expect(res.status).toBe(204);
    const logged = String(warn.mock.calls[0]?.[1] ?? '');
    expect(logged).toContain('evil.example');
    expect(logged).not.toContain('token=secret');
    expect(logged).not.toContain('secret-id');
    expect(logged).not.toContain('document');
  });

  it('rate limits bursts per trusted client IP and stops logging', async () => {
    const headers = { 'content-type': 'application/json', 'x-real-ip': '203.0.113.10' };
    for (let i = 0; i < 30; i++) {
      const okRes = await post(headers, '{}');
      expect(okRes.status).toBe(204);
    }
    warn.mockClear();

    const blocked = await post(headers, '{}');
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get('Retry-After'))).toBeGreaterThanOrEqual(1);
    expect(warn).not.toHaveBeenCalled();
  });

  it('ignores JSON null and array containing null with 204', async () => {
    const headers = { 'content-type': 'application/json', 'x-real-ip': '203.0.113.20' };
    const rNull = await post(headers, 'null');
    expect(rNull.status).toBe(204);
    const rArr = await post(headers, JSON.stringify([{ body: null }]));
    expect(rArr.status).toBe(204);
    expect(warn).not.toHaveBeenCalled();
  });
});
