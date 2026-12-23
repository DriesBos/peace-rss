/*
 * Komorebi service worker: the app opens from this device, also on a bad
 * connection. Plain file, no build step. See docs/ARCHITECTURE.md.
 *
 * - /_next/static/* (JS, CSS, fonts; names carry a content hash): served
 *   from the cache, fetched once.
 * - Pages: network first. If the server doesn't answer within a few
 *   seconds, or there is no connection, the last copy of the page is shown.
 * - Everything else (API, sign-in, images, other sites) is left alone.
 *   Reader data is kept by the app itself (src/lib/deviceCache.ts).
 *
 * Deploys need nothing here: a page always comes from the network when it
 * can, and it names the new hashed files. Bump VERSION only when this
 * file's caching rules change; old caches are then dropped.
 * To switch the worker off, replace this file with one that calls
 * self.registration.unregister() on activate.
 */
const VERSION = 'v1';
const STATIC_CACHE = `komorebi-static-${VERSION}`;
const PAGES_CACHE = `komorebi-pages-${VERSION}`;
const KEEP = [STATIC_CACHE, PAGES_CACHE];
/** Files kept in the static cache; the oldest go first. */
const STATIC_MAX = 300;
/** How long a page may wait for the server before the saved copy shows. */
const PAGE_TIMEOUT_MS = 3000;

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names
          .filter((name) => name.startsWith('komorebi-') && !KEEP.includes(name))
          .map((name) => caches.delete(name)),
      );
      await self.clients.claim();
    })(),
  );
});

async function trimStatic(cache) {
  const keys = await cache.keys();
  const extra = keys.length - STATIC_MAX;
  for (let i = 0; i < extra; i += 1) await cache.delete(keys[i]);
}

async function staticFile(event) {
  const cache = await caches.open(STATIC_CACHE);
  const cached = await cache.match(event.request);
  if (cached) return cached;
  const response = await fetch(event.request);
  if (response.ok && response.type === 'basic') {
    const copy = response.clone();
    event.waitUntil(
      cache
        .put(event.request, copy)
        .then(() => trimStatic(cache))
        .catch(() => {}),
    );
  }
  return response;
}

function isSavablePage(response, url) {
  return (
    response.ok &&
    !response.redirected &&
    response.type === 'basic' &&
    // Only the plain address is saved (not ?entry=, ?feed=), and it then
    // stands in for any query: the app reads the query itself.
    url.search === '' &&
    (response.headers.get('content-type') || '').includes('text/html')
  );
}

async function page(event) {
  const url = new URL(event.request.url);
  const cache = await caches.open(PAGES_CACHE);
  const cached = await cache.match(url.pathname);

  const network = fetch(event.request).then((response) => {
    if (isSavablePage(response, url)) {
      const copy = response.clone();
      try {
        event.waitUntil(cache.put(url.pathname, copy).catch(() => {}));
      } catch {
        // The event already ended; the page is saved on the next visit.
      }
    }
    return response;
  });

  if (!cached) return network;

  // Let a slow answer still refresh the saved copy after we've given up.
  event.waitUntil(network.catch(() => {}));
  const timeout = new Promise((resolve) => {
    setTimeout(() => resolve(cached), PAGE_TIMEOUT_MS);
  });
  return Promise.race([network.catch(() => cached), timeout]);
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname.startsWith('/_next/static/')) {
    event.respondWith(staticFile(event));
    return;
  }

  if (request.mode !== 'navigate') return;
  // Sign-in links, feeds and API pages always go to the server.
  if (
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/feeds/') ||
    url.pathname.startsWith('/miniflux') ||
    url.pathname.startsWith('/dev')
  ) {
    return;
  }
  event.respondWith(page(event));
});
