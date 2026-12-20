/* Generated at build by src/integrations/offline.mjs from sw-template.js. */
'use strict';

const CACHE_PREFIX = 'recipes-offline-' + new URL(self.registration.scope).pathname + ':';
const CACHE_NAME = CACHE_PREFIX + '__VERSION__';
const RECIPE_COUNT = __RECIPE_COUNT__;
const FILES = __FILES__;
const URLS = FILES.map((file) => new URL(file, self.registration.scope).href);
const KNOWN_URLS = new Set(URLS);

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // addAll is atomic: a missing page or interrupted download fails installation.
    // A previous complete version stays active until the entire new one is saved.
    await cache.addAll(URLS.map((url) => new Request(url, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
      .map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data?.type !== 'OFFLINE_STATUS' || !event.ports[0]) return;
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    const entries = await Promise.all(URLS.map((url) => cache.match(url)));
    event.ports[0].postMessage({
      type: 'OFFLINE_STATUS',
      ready: entries.every(Boolean),
      recipeCount: RECIPE_COUNT
    });
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  const scope = new URL(self.registration.scope);
  if (request.method !== 'GET' || url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
  url.search = '';
  url.hash = '';
  if (url.href === scope.href) url.pathname += 'index.html';

  if (!KNOWN_URLS.has(url.href) && request.mode !== 'navigate') return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    if (KNOWN_URLS.has(url.href)) {
      const saved = await cache.match(url.href);
      if (saved) return saved;
    }
    try {
      return await fetch(request);
    } catch (error) {
      if (request.mode === 'navigate') {
        const saved = await cache.match(new URL('offline.html', scope).href);
        if (saved) {
          // Resolve fallback links from the app root even for an unknown deep URL.
          const html = (await saved.text()).replace('<head>', '<head><base href="' + scope.href + '">');
          return new Response(html, { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
        }
      }
      return Response.error();
    }
  })());
});
