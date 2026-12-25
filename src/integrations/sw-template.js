/* Generated at build by src/integrations/offline.mjs from sw-template.js. */
'use strict';

const CACHE_PREFIX = 'recipes-offline-' + new URL(self.registration.scope).pathname + ':';
const CACHE_NAME = CACHE_PREFIX + '__VERSION__';
const RECIPE_COUNT = __RECIPE_COUNT__;
// File name -> SHA-256 of the built file.
const FILES = __FILES__;
const URLS = Object.keys(FILES).map((file) => new URL(file, self.registration.scope).href);
const KNOWN_URLS = new Set(URLS);

// Right after a deploy an edge node can serve this new sw.js but still the
// previous copy of another file, so check every download against the build.
async function download(url, expected) {
  const response = await fetch(new Request(url, { cache: 'reload' }));
  if (!response.ok) throw new Error('Download failed: ' + url);
  const digest = await crypto.subtle.digest('SHA-256', await response.clone().arrayBuffer());
  const actual = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  if (actual !== expected) throw new Error('Not the deployed version: ' + url);
  return response;
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    // A missing, interrupted or outdated download fails installation before anything
    // is saved. The previous complete version stays active, and the browser tries
    // again the next time the site is opened.
    const hashes = Object.values(FILES);
    const responses = await Promise.all(URLS.map((url, i) => download(url, hashes[i])));
    const cache = await caches.open(CACHE_NAME);
    await Promise.all(URLS.map((url, i) => cache.put(url, responses[i])));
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
