import { describe, expect, it } from 'vitest';
import { GET, HEAD } from './route';

describe('/api/health route handler', () => {
  it('HEAD /api/health returns 200 with no content and strict no-cache headers', async () => {
    const res = await HEAD();
    expect(res.status).toBe(200);
    expect(res.headers.get('content-length')).toBe('0');
    expect(res.headers.get('cache-control')).toBe('no-store, no-cache, must-revalidate, max-age=0');
    expect(res.headers.get('pragma')).toBe('no-cache');
    const body = await res.text();
    expect(body).toBe('');
  });

  it('GET /api/health returns 200 with JSON payload {"status":"ok"}', async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('application/json');
    expect(res.headers.get('cache-control')).toBe('no-store, no-cache, must-revalidate, max-age=0');
    expect(res.headers.get('pragma')).toBe('no-cache');
    const data = await res.json();
    expect(data).toEqual({ status: 'ok' });
  });
});
