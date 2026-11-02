import { describe, expect, it } from 'vitest';
import * as route from './route';

describe('/api/health route handler', () => {
  it('GET returns 200 {"status":"ok"} with strict no-cache headers', async () => {
    const res = await route.GET();
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('application/json');
    expect(res.headers.get('cache-control')).toBe('no-store, no-cache, must-revalidate, max-age=0');
    expect(res.headers.get('pragma')).toBe('no-cache');
    expect(await res.json()).toEqual({ status: 'ok' });
  });

  it('declares no explicit HEAD handler (route-surface spec forbids it)', () => {
    expect('HEAD' in route).toBe(false);
  });
});
