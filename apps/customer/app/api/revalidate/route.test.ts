import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const revalidateTag = vi.fn();
vi.mock('next/cache', () => ({ revalidateTag: (...a: unknown[]) => revalidateTag(...a) }));
vi.mock('server-only', () => ({}));

const { POST } = await import('./route');

const post = (body: unknown, auth?: string) =>
  POST(
    new Request('http://local/api/revalidate', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(auth ? { authorization: auth } : {}) },
      body: JSON.stringify(body),
    }),
  );

describe('POST /api/revalidate', () => {
  const original = process.env.REVALIDATE_SECRET;
  beforeEach(() => {
    revalidateTag.mockReset();
    process.env.REVALIDATE_SECRET = 's3cret';
  });
  afterEach(() => {
    process.env.REVALIDATE_SECRET = original;
  });

  it('503s when the secret is not configured, and revalidates nothing', async () => {
    delete process.env.REVALIDATE_SECRET;
    expect((await post({ tags: ['catalog-tree'] }, 'Bearer anything')).status).toBe(503);
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it('401s without the bearer', async () => {
    expect((await post({ tags: ['catalog-tree'] })).status).toBe(401);
    expect((await post({ tags: ['catalog-tree'] }, 'Bearer wrong')).status).toBe(401);
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it('400s on unknown or empty tags', async () => {
    expect((await post({ tags: ['users'] }, 'Bearer s3cret')).status).toBe(400);
    expect((await post({ tags: [] }, 'Bearer s3cret')).status).toBe(400);
    expect((await post('nope', 'Bearer s3cret')).status).toBe(400);
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it('400s with invalid_json on malformed JSON', async () => {
    const res = await POST(
      new Request('http://local/api/revalidate', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: 'Bearer s3cret' },
        body: '{bad',
      }),
    );
    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({ error: 'invalid_json' });
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it('revalidates each known tag once', async () => {
    const res = await post({ tags: ['catalog-tree', 'homepage-data', 'catalog-tree'] }, 'Bearer s3cret');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, revalidated: ['catalog-tree', 'homepage-data'] });
    expect(revalidateTag).toHaveBeenCalledTimes(2);
    expect(revalidateTag).toHaveBeenCalledWith('catalog-tree', 'max');
  });
});
