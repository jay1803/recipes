const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createHash } = require('node:crypto');

// Built site: run `npm run build` first (npm test does).
const root = path.resolve(__dirname, '../dist');
const source = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
const recipeLinks = [...fs.readFileSync(path.join(root, 'index.html'), 'utf8')
  .matchAll(/class="recipe-card" href="([^"]+)"/g)].map((match) => match[1]);
const techniquePages = fs.readdirSync(path.join(root, 'techniques'))
  .filter((file) => file.endsWith('.html')).map((file) => 'techniques/' + file);

function storage() {
  const entries = new Map();
  return {
    entries,
    async open(name) {
      if (!entries.has(name)) entries.set(name, new Map());
      const cache = entries.get(name);
      return {
        async put(url, response) { cache.set(url, response); },
        async match(url) { return cache.get(typeof url === 'string' ? url : url.url)?.clone(); }
      };
    },
    async keys() { return [...entries.keys()]; },
    async delete(name) { return entries.delete(name); }
  };
}

/** `served` overrides what the server returns for a file; the rest comes from dist/. */
function worker(code = source, caches = storage(), served = {}) {
  const handlers = {};
  const state = { skipped: false, claimed: false, offline: false, fetched: [] };
  const self = {
    registration: { scope: 'https://example.test/recipes/' },
    addEventListener(type, handler) { handlers[type] = handler; },
    async skipWaiting() { state.skipped = true; },
    clients: { async claim() { state.claimed = true; } }
  };
  vm.runInNewContext(code, {
    self, caches, URL, Request, Response, Set, crypto,
    async fetch(request) {
      state.fetched.push(request.url);
      if (state.offline) throw new TypeError('Offline');
      const file = new URL(request.url).pathname.replace(/^\/recipes\//, '');
      if (file in served) return new Response(served[file]);
      const full = path.join(root, file);
      return fs.existsSync(full) ? new Response(fs.readFileSync(full)) : new Response('', { status: 404 });
    }
  });
  return {
    caches, state,
    async dispatch(type, extra = {}) {
      let result;
      handlers[type]({ ...extra, waitUntil(promise) { result = promise; }, respondWith(promise) { result = promise; } });
      return result;
    },
    async navigate(file) {
      return this.dispatch('fetch', { request: { url: 'https://example.test/recipes/' + file, method: 'GET', mode: 'navigate' } });
    }
  };
}

test('offline inventory/version is current and every reading page includes app metadata', async () => {
  const { serviceWorker } = await import('../src/integrations/offline.mjs');
  assert.equal((await serviceWorker(root)).source, source, 'dist/sw.js is stale: rebuild');
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.webmanifest')));
  assert.equal(manifest.display, 'standalone');
  manifest.icons.forEach((icon) => assert.ok(fs.existsSync(path.join(root, icon.src))));
  assert.ok(recipeLinks.length > 0);
  assert.equal(new Set(recipeLinks).size, recipeLinks.length);
  for (const file of ['index.html', ...recipeLinks]) {
    const html = fs.readFileSync(path.join(root, file), 'utf8');
    assert.match(html, /rel="manifest"/);
    assert.match(html, /src="(?:\.\.\/)?pwa.js" defer/);
    assert.match(html, /href="(?:\.\.\/)?pwa.css"/);
    if (file !== 'index.html') assert.match(html, /src="\.\.\/reminders.js" defer/);
    assert.ok(source.includes('"' + file + '"'), file + ' must be precached');
  }
  for (const file of techniquePages) {
    const html = fs.readFileSync(path.join(root, file), 'utf8');
    assert.match(html, /rel="manifest"/);
    assert.match(html, /src="\.\.\/pwa.js" defer/);
    assert.match(html, /href="\.\.\/pwa.css"/);
    assert.ok(source.includes('"' + file + '"'), file + ' must be precached');
  }
});

test('first installation saves every recipe; offline home aliases, filters assets and unopened pages work', async () => {
  const app = worker();
  await app.dispatch('install');
  await app.dispatch('activate');
  assert.ok(app.state.skipped && app.state.claimed);
  app.state.offline = true;
  app.state.fetched.length = 0;
  for (const file of ['', 'index.html?from=home', 'styles.css', 'pwa.js', 'pwa.css', 'reminders.js', 'shortcuts/recipe-ingredients.shortcut']) {
    assert.ok((await app.navigate(file)).ok, file);
  }
  for (const file of recipeLinks) assert.match(await (await app.navigate(file)).text(), /class="ingredients"/, file);
  for (const file of techniquePages) {
    const html = await (await app.navigate(file + '#method')).text();
    assert.match(html, /公共步骤/, file);
    assert.ok(!html.includes('class="ingredients"'), file);
  }
  assert.equal(app.state.fetched.length, 0);
  let status;
  await app.dispatch('message', { data: { type: 'OFFLINE_STATUS' }, ports: [{ postMessage(value) { status = value; } }] });
  assert.equal(status.ready, true);
  assert.equal(status.recipeCount, recipeLinks.length);
});

test('missing shared technique prevents readiness without increasing the recipe count', async () => {
  const app = worker();
  await app.dispatch('install');
  const cache = [...app.caches.entries.values()][0];
  cache.delete('https://example.test/recipes/' + techniquePages[0]);
  let status;
  await app.dispatch('message', { data: { type: 'OFFLINE_STATUS' }, ports: [{ postMessage(value) { status = value; } }] });
  assert.equal(status.ready, false);
  assert.equal(status.recipeCount, recipeLinks.length);
});

test('failed update leaves the complete old version active, and successful update removes only its own old caches', async () => {
  const old = worker();
  await old.dispatch('install');
  await old.dispatch('activate');
  const oldNames = await old.caches.keys();
  const broken = worker(source.replace('index.html"', 'missing.html"'), old.caches);
  await assert.rejects(broken.dispatch('install'));
  assert.equal(broken.state.skipped, false);
  assert.equal(broken.state.claimed, false);
  old.state.offline = true;
  assert.ok((await old.navigate('chicken/chicken-shawarma.html')).ok);
  await old.caches.open('unrelated-app');
  await old.caches.open('recipes-offline-/another-app/:old');
  const updated = worker(source.replace(/(CACHE_PREFIX \+ ')[^']+/, '$1next-version'), old.caches);
  await updated.dispatch('install');
  await updated.dispatch('activate');
  const names = await old.caches.keys();
  assert.ok(!names.includes(oldNames[0]));
  assert.ok(names.includes('unrelated-app'));
  assert.ok(names.includes('recipes-offline-/another-app/:old'));
  updated.state.offline = true;
  assert.ok((await updated.navigate('vegetable/pea-shoots-three-ways.html')).ok);
});

test('an outdated file right after a deploy keeps the old version; the next attempt installs the complete new one', async () => {
  const sha256 = (text) => createHash('sha256').update(text).digest('hex');
  const oldCss = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');
  const newCss = oldCss + '/* next */';
  const next = source.replace(/(CACHE_PREFIX \+ ')[^']+/, '$1next-version').replace(sha256(oldCss), sha256(newCss));
  const old = worker();
  await old.dispatch('install');
  await old.dispatch('activate');
  const oldNames = await old.caches.keys();

  // The edge already has the new sw.js but still the old styles.css.
  const served = { 'styles.css': oldCss };
  const early = worker(next, old.caches, served);
  await assert.rejects(early.dispatch('install'), /Not the deployed version: .*styles\.css/);
  assert.equal(early.state.skipped, false);
  assert.deepEqual(await old.caches.keys(), oldNames);
  old.state.offline = true;
  assert.equal(await (await old.navigate('styles.css')).text(), oldCss);

  // Opened again once the edge has caught up: same sw.js, complete new version.
  served['styles.css'] = newCss;
  const later = worker(next, old.caches, served);
  await later.dispatch('install');
  await later.dispatch('activate');
  assert.ok(later.state.skipped && later.state.claimed);
  assert.ok(!(await old.caches.keys()).includes(oldNames[0]));
  later.state.offline = true;
  assert.equal(await (await later.navigate('styles.css')).text(), newCss);

  // Re-installing the same version from an outdated edge must not damage the saved files.
  served['styles.css'] = oldCss;
  await assert.rejects(worker(next, old.caches, served).dispatch('install'));
  assert.equal(await (await later.navigate('styles.css')).text(), newCss);
});

test('readiness reflects missing cached pages and offline fallback links resolve from the app root', async () => {
  const app = worker();
  await app.dispatch('install');
  const cache = [...app.caches.entries.values()][0];
  cache.delete('https://example.test/recipes/chicken/chicken-shawarma.html');
  let status;
  await app.dispatch('message', { data: { type: 'OFFLINE_STATUS' }, ports: [{ postMessage(value) { status = value; } }] });
  assert.equal(status.ready, false);
  app.state.offline = true;
  const response = await app.navigate('unknown/missing.html');
  assert.equal(response.status, 503);
  assert.match(await response.text(), /<base href="https:\/\/example.test\/recipes\/">/);
});

test('external sources, requests outside the app scope and POSTs pass through untouched', async () => {
  const app = worker();
  for (const request of [
    { url: 'https://www.recipetineats.com/beef-tataki/', method: 'GET', mode: 'navigate' },
    { url: 'https://example.test/elsewhere/', method: 'GET', mode: 'navigate' },
    { url: 'https://example.test/recipes/index.html', method: 'POST', mode: 'navigate' }
  ]) assert.equal(await app.dispatch('fetch', { request }), undefined);
});
