// Runs public/sw.js against an in-memory Cache API to pin the offline rules.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

const SOURCE = readFileSync(path.resolve(__dirname, '../public/sw.js'), 'utf8');
const ORIGIN = 'https://provider.urbanassist.co.uk';
const JOB = '/jobs/b0000000-0000-4000-8000-000000000001';

function html(body: string, opts: { redirectedTo?: string } = {}) {
  const res = new Response(body, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } });
  Object.defineProperty(res, 'type', { value: 'basic' });
  if (opts.redirectedTo) {
    Object.defineProperty(res, 'redirected', { value: true });
    Object.defineProperty(res, 'url', { value: ORIGIN + opts.redirectedTo });
  }
  return res;
}

function boot(fetchImpl: (req: any) => Promise<Response>) {
  const stores = new Map<string, Map<string, Response>>();
  const keyOf = (k: any) => (typeof k === 'string' ? k : new URL(k.url).pathname);
  const open = async (name: string) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const m = stores.get(name)!;
    return {
      match: async (k: any) => m.get(keyOf(k))?.clone(),
      put: async (k: any, v: Response) => void m.set(keyOf(k), v),
      add: async (k: string) => void m.set(k, html('offline page')),
      delete: async (k: any) => m.delete(keyOf(k)),
      keys: async () => [...m.keys()].map((k) => ({ url: ORIGIN + k })),
    };
  };
  const caches = {
    open,
    keys: async () => [...stores.keys()],
    delete: async (name: string) => stores.delete(name),
    match: async (k: any) => {
      for (const m of stores.values()) {
        const hit = m.get(keyOf(k));
        if (hit) return hit.clone();
      }
      return undefined;
    },
  };
  const listeners: Record<string, (e: any) => void> = {};
  const self = {
    location: { hostname: 'provider.urbanassist.co.uk', origin: ORIGIN },
    addEventListener: (type: string, fn: (e: any) => void) => (listeners[type] = fn),
    skipWaiting: () => {},
    clients: { claim: async () => {} },
  };
  new Function('self', 'caches', 'fetch', SOURCE)(self, caches, fetchImpl);

  const waits: Promise<unknown>[] = [];
  const dispatch = async (type: string, extra: Record<string, unknown>) => {
    let responded: Promise<Response> | undefined;
    listeners[type]({ ...extra, waitUntil: (p: Promise<unknown>) => waits.push(p), respondWith: (p: Promise<Response>) => (responded = p) });
    return responded;
  };
  const navigate = (pathname: string, clientId = 'c1') =>
    dispatch('fetch', {
      request: { method: 'GET', mode: 'navigate', url: ORIGIN + pathname },
      resultingClientId: clientId,
    }) as Promise<Response>;
  const settle = () => Promise.all(waits.splice(0));
  const cacheStatus = (clientId: string) =>
    new Promise<unknown>((resolve) => {
      listeners.message({ data: { type: 'cache-status' }, source: { id: clientId }, ports: [{ postMessage: resolve }], waitUntil: () => {} });
    });
  return { stores, navigate, settle, dispatch, cacheStatus, listeners };
}

afterEach(() => vi.useRealTimers());

describe('provider service worker', () => {
  it('saves a visited job page and serves it when the network is gone', async () => {
    const fetchImpl = vi.fn().mockResolvedValueOnce(html('<p>job v1</p>')).mockRejectedValue(new TypeError('offline'));
    const sw = boot(fetchImpl);
    expect(await (await sw.navigate(JOB))!.text()).toBe('<p>job v1</p>');
    await sw.settle();
    await new Promise((r) => setTimeout(r, 0)); // cache.put after stamp

    const offline = await sw.navigate(JOB, 'c2');
    expect(await offline!.text()).toBe('<p>job v1</p>');
    expect(await sw.cacheStatus('c2')).toMatchObject({ cachedAt: expect.any(Number) });
    expect(await sw.cacheStatus('c1')).toEqual({ cachedAt: null }); // fresh load
  });

  it('with no saved copy, waits for a slow network instead of timing out', async () => {
    vi.useFakeTimers();
    const sw = boot(() => new Promise((resolve) => setTimeout(() => resolve(html('slow but real')), 9000)));
    const pending = sw.navigate(JOB);
    await vi.advanceTimersByTimeAsync(9000);
    expect(await (await pending)!.text()).toBe('slow but real');
  });

  it('with a saved copy, shows it after 4s of a slow network', async () => {
    const sw = boot(vi.fn().mockResolvedValueOnce(html('saved')));
    await sw.navigate(JOB);
    await sw.settle();
    await new Promise((r) => setTimeout(r, 0));

    vi.useFakeTimers();
    const slow = boot(() => new Promise((resolve) => setTimeout(() => resolve(html('late')), 30_000)));
    // reuse the saved store
    for (const [k, v] of sw.stores) slow.stores.set(k, v);
    const pending = slow.navigate(JOB);
    await vi.advanceTimersByTimeAsync(4000);
    expect(await (await pending)!.text()).toBe('saved');
  });

  it('never saves a redirect, and a redirect to /login wipes saved pages', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(html('job'))
      .mockResolvedValueOnce(html('login form', { redirectedTo: '/login?redirect=/schedule' }));
    const sw = boot(fetchImpl);
    await sw.navigate(JOB);
    await sw.settle();
    await new Promise((r) => setTimeout(r, 0));
    expect(sw.stores.get('ua-provider-pages')?.size).toBe(1);

    await sw.navigate('/schedule');
    await sw.settle();
    expect(sw.stores.has('ua-provider-pages')).toBe(false);
  });

  it('does not save non-field pages; their network failure shows /offline', async () => {
    const sw = boot(vi.fn().mockRejectedValue(new TypeError('offline')));
    await sw.dispatch('install', {});
    await sw.settle();
    const res = await sw.navigate('/earnings');
    expect(await res!.text()).toBe('offline page');
  });

  it('ignores a saved copy older than 48h', async () => {
    const sw = boot(vi.fn().mockRejectedValue(new TypeError('offline')));
    await sw.dispatch('install', {});
    await sw.settle();
    const old = html('stale');
    const headers = new Headers(old.headers);
    headers.set('sw-cached-at', String(Date.now() - 49 * 3600_000));
    sw.stores.set('ua-provider-pages', new Map([[JOB, new Response('stale', { headers })]]));
    expect(await (await sw.navigate(JOB))!.text()).toBe('offline page');
  });

  it('purge-pages message deletes every saved page', async () => {
    const sw = boot(vi.fn());
    sw.stores.set('ua-provider-pages', new Map([[JOB, html('x')]]));
    const waits: Promise<unknown>[] = [];
    sw.listeners.message({ data: { type: 'purge-pages' }, waitUntil: (p: Promise<unknown>) => waits.push(p) });
    await Promise.all(waits);
    expect(sw.stores.has('ua-provider-pages')).toBe(false);
  });
});
