// Service worker for the Urban Assist provider app (web + Capacitor APK).
//
// Rules:
//   • Static, content-hashed assets → cache-first. Kept across deploys for
//     STATIC_MAX_AGE so a saved page from the previous build can still hydrate.
//   • Field pages (home, a job, schedule, an offer) → network-first. When the
//     network fails, or is slower than PAGE_TIMEOUT_MS and a saved copy exists,
//     the last copy this signed-in provider loaded is served instead. This is
//     what lets a provider in a basement reopen the job they were working on.
//   • Everything else (RSC payloads, /api, other pages) → network only.
//
// Privacy: saved pages carry customer names, addresses and phone numbers.
//   • only the field routes above are saved, and only clean 200 HTML (never a
//     redirect — e.g. to /login — and never an error page);
//   • a copy older than PAGE_MAX_AGE is neither served nor kept;
//   • the whole page cache is wiped on sign-out (postMessage 'purge-pages')
//     and whenever a navigation lands on /login (session gone).
//
// Dev is excluded: `next dev` serves chunks at stable, non-hashed URLs, so
// cache-first would pin a stale client bundle.
const DEV = ['localhost', '127.0.0.1', '[::1]'].includes(self.location.hostname);
const VERSION = 'v5';
const STATIC_CACHE = 'ua-provider-static'; // stable name: hashed URLs never collide
const PAGE_CACHE = 'ua-provider-pages';
const SHELL_CACHE = `ua-provider-shell-${VERSION}`;
const STATIC_PREFIXES = ['/_next/static/', '/images/', '/icon-', '/urban-assist.svg'];
const OFFLINE_URL = '/offline';
const PAGE_TIMEOUT_MS = 4000;
const PAGE_MAX_AGE = 48 * 60 * 60 * 1000;
const STATIC_MAX_AGE = 7 * 24 * 60 * 60 * 1000;
const CACHED_AT = 'sw-cached-at';
const FIELD_ROUTES = [/^\/$/, /^\/jobs\/[0-9a-f-]{36}$/i, /^\/schedule$/, /^\/offers\/[0-9a-f-]{36}$/i];

// clientId -> epoch ms of the saved copy that client was served (for the banner).
const servedFromCache = new Map();

self.addEventListener('install', (event) => {
  self.skipWaiting();
  if (!DEV) {
    event.waitUntil(caches.open(SHELL_CACHE).then((c) => c.add(OFFLINE_URL).catch(() => {})));
  }
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keep = new Set([STATIC_CACHE, PAGE_CACHE, SHELL_CACHE]);
      // Older SW versions used 'urban-assist-provider-v*' and older shells.
      await Promise.all(
        (await caches.keys()).filter((k) => !keep.has(k)).map((k) => caches.delete(k)),
      );
      await prune(STATIC_CACHE, STATIC_MAX_AGE);
      await prune(PAGE_CACHE, PAGE_MAX_AGE);
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'purge-pages') {
    event.waitUntil(caches.delete(PAGE_CACHE));
  } else if (data.type === 'cache-status' && event.ports && event.ports[0]) {
    const id = event.source && event.source.id;
    event.ports[0].postMessage({ cachedAt: (id && servedFromCache.get(id)) || null });
  }
});

function stamp(res) {
  const headers = new Headers(res.headers);
  headers.set(CACHED_AT, String(Date.now()));
  return res.blob().then(
    (body) => new Response(body, { status: res.status, statusText: res.statusText, headers }),
  );
}

function ageOf(res) {
  const at = Number(res.headers.get(CACHED_AT));
  return Number.isFinite(at) && at > 0 ? Date.now() - at : Infinity;
}

async function prune(cacheName, maxAge) {
  const cache = await caches.open(cacheName);
  for (const req of await cache.keys()) {
    const res = await cache.match(req);
    if (!res || ageOf(res) > maxAge) await cache.delete(req);
  }
}

function isStatic(url) {
  return STATIC_PREFIXES.some((p) => url.pathname.startsWith(p));
}

function isFieldPage(url) {
  return FIELD_ROUTES.some((re) => re.test(url.pathname));
}

/** Only clean, same-origin, final 200 HTML is worth saving. */
function isSaveable(res) {
  return (
    res.ok &&
    res.status === 200 &&
    !res.redirected &&
    res.type === 'basic' &&
    (res.headers.get('content-type') || '').includes('text/html')
  );
}

async function savedPage(url) {
  const cache = await caches.open(PAGE_CACHE);
  const res = await cache.match(url.pathname);
  if (!res) return null;
  if (ageOf(res) > PAGE_MAX_AGE) {
    await cache.delete(url.pathname);
    return null;
  }
  return res;
}

async function offlinePage() {
  return (await caches.match(OFFLINE_URL)) || Response.error();
}

async function handleNavigation(event, url) {
  const network = fetch(event.request).then(async (res) => {
    // Landing on /login means the session is gone: nothing saved for the
    // previous session may be shown again.
    if (res.redirected && new URL(res.url).pathname.startsWith('/login')) {
      await caches.delete(PAGE_CACHE);
    } else if (isFieldPage(url) && isSaveable(res)) {
      const cache = await caches.open(PAGE_CACHE);
      await cache.put(url.pathname, await stamp(res.clone()));
    }
    return res;
  });

  if (!isFieldPage(url)) {
    return network.catch(offlinePage);
  }

  const saved = await savedPage(url);
  const serveSaved = () => {
    servedFromCache.set(event.resultingClientId || event.clientId, Number(saved.headers.get(CACHED_AT)));
    return saved.clone();
  };

  if (!saved) {
    // No copy: wait for the network however slow it is — timing out to the
    // offline page would only hide a page that is still on its way.
    return network.catch(offlinePage);
  }

  // A copy exists: give the network PAGE_TIMEOUT_MS, then show the copy. The
  // request keeps running and refreshes the copy for next time.
  event.waitUntil(network.catch(() => {}));
  const timeout = new Promise((resolve) => setTimeout(() => resolve('timeout'), PAGE_TIMEOUT_MS));
  try {
    const winner = await Promise.race([network, timeout]);
    return winner === 'timeout' ? serveSaved() : winner;
  } catch {
    return serveSaved();
  }
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (DEV || url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    event.respondWith(handleNavigation(event, url));
    return;
  }

  if (!isStatic(url)) return; // RSC, /api, everything else: straight to network

  event.respondWith(
    caches.match(req).then(
      (cached) =>
        cached ||
        fetch(req).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(STATIC_CACHE).then(async (c) => c.put(req, await stamp(copy)));
          }
          return res;
        }),
    ),
  );
});
