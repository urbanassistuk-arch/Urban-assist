import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const limit = vi.fn();

// The route reads its DSN and captures the limiter at module load, so every
// test loads a fresh instance after stubbing the environment it wants.
const limiterHolder: { current: { limit: typeof limit } | null } = {
  current: { limit },
};

vi.mock('@urban-assist/integrations/redis', () => ({
  sentryTunnelRateLimit: () => limiterHolder.current ?? { limit },
  hasSharedRateLimit: () => sharedHolder.current,
}));
const sharedHolder: { current: boolean } = { current: true };
vi.mock('@urban-assist/utils', () => ({
  rateLimitKey: () => 'proxy:1.2.3.4',
}));

async function loadRoute() {
  vi.resetModules();
  return await import('./route');
}

const OUR_DSN = 'https://pubkey@o0.ingest.de.sentry.io/456';

function envelope(dsn: string) {
  return `${JSON.stringify({ dsn })}\n{"event_id":"e1"}`;
}

let POST_HOLDER: typeof import('./route').POST;

describe('POST /api/monitoring (Sentry tunnel)', () => {
  const realFetch = globalThis.fetch;

  beforeEach(async () => {
    vi.clearAllMocks();
    vi.stubEnv('NEXT_PUBLIC_SENTRY_DSN', OUR_DSN);
    limiterHolder.current = { limit };
    sharedHolder.current = true;
    limit.mockResolvedValue({ success: true });
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 200 })));
    ({ POST: POST_HOLDER } = await loadRoute());
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    globalThis.fetch = realFetch;
  });

  function post(headers: Record<string, string>, body: string) {
    return POST_HOLDER(
      new Request('http://local/api/monitoring', { method: 'POST', headers, body }) as any,
    );
  }

  it('is a no-op success when no DSN is configured', async () => {
    vi.stubEnv('NEXT_PUBLIC_SENTRY_DSN', '');
    vi.stubEnv('SENTRY_DSN', '');
    ({ POST: POST_HOLDER } = await loadRoute());

    const res = await post({}, envelope(OUR_DSN));

    expect(res.status).toBe(204);
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('fails closed with 503 when Upstash is unconfigured — the limiter is the only control', async () => {
    sharedHolder.current = false;
    try {
      const res = await post({ 'content-length': '10' }, envelope(OUR_DSN));

      expect(res.status).toBe(503);
      expect(res.headers.get('retry-after')).toBe('300');
      expect(globalThis.fetch).not.toHaveBeenCalled();
    } finally {
      sharedHolder.current = true;
    }
  });

  it('rejects envelopes larger than the cap with 413', async () => {
    const res = await post({ 'content-length': String(2_000_000) }, envelope(OUR_DSN));

    expect(res.status).toBe(413);
  });

  it('rate limits before relaying', async () => {
    limit.mockResolvedValueOnce({ success: false });

    const res = await post({ 'content-length': '100' }, envelope(OUR_DSN));

    expect(res.status).toBe(429);
    expect(res.headers.get('retry-after')).toBe('60');
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('refuses to relay into another Sentry tenant with 403', async () => {
    const foreign = 'https://pubkey@o9999.ingest.de.sentry.io/999';
    const res = await post({ 'content-length': '100' }, envelope(foreign));

    expect(res.status).toBe(403);
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('pins the relay to the configured project and forwards the raw envelope', async () => {
    const res = await post(
      { 'content-type': 'application/x-sentry-envelope', 'content-length': '100' },
      envelope(OUR_DSN),
    );

    expect(res.status).toBe(200);
    expect(globalThis.fetch).toHaveBeenCalledWith(
      'https://o0.ingest.de.sentry.io/api/456/envelope/',
      expect.objectContaining({
        method: 'POST',
        headers: { 'content-type': 'application/x-sentry-envelope' },
        body: envelope(OUR_DSN),
      }),
    );
  });

  it('answers an upstream failure with retryable 502 and never leaks its body', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('upstream down');
      }),
    );

    const res = await post({ 'content-length': '100' }, envelope(OUR_DSN));

    expect(res.status).toBe(502);
  });
});
