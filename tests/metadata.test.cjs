const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

// Built site: run `npm run build` first (npm test does).
const root = path.resolve(__dirname, '../dist');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const meta = (html, key) => html.match(new RegExp(`<meta (?:name|property)="${key}" content="([^"]*)"`))?.[1];
const locs = [...read('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
const recipes = [...read('index.html').matchAll(/class="recipe-card" href="([^"]+)"/g)].map((m) => m[1]);
const fileOf = (loc) => new URL(loc).pathname.slice(1).replace(/(^|\/)$/, '$1index.html');

test('the sitemap lists the home page, every recipe and every technique page, and each one exists', () => {
  const techniques = fs.readdirSync(path.join(root, 'techniques')).filter((f) => f.endsWith('.html'));
  assert.equal(new Set(locs).size, locs.length);
  assert.equal(locs.length, 1 + recipes.length + techniques.length);
  for (const loc of locs) assert.ok(fs.existsSync(path.join(root, fileOf(loc))), loc);
  assert.match(read('robots.txt'), /^Sitemap: https:\/\/recipes\.maxoxo\.me\/sitemap\.xml$/m);
});

test('every listed page names itself as canonical and carries share-card tags', () => {
  for (const loc of locs) {
    const html = read(fileOf(loc));
    assert.equal(html.match(/<link rel="canonical" href="([^"]+)"/)?.[1], loc);
    assert.equal(meta(html, 'og:url'), loc);
    assert.ok(meta(html, 'og:title'), loc);
    assert.ok(fs.existsSync(path.join(root, fileOf(meta(html, 'og:image')))), loc);
  }
});

test('recipes describe themselves in plain text', () => {
  for (const file of recipes) {
    const description = meta(read(file), 'description');
    assert.ok(description, file);
    assert.doesNotMatch(description, /<|&lt;|&amp;\w+;/, file);
  }
});

test('files that Cloudflare rewrites or only crawlers read stay out of the offline list', () => {
  for (const file of ['robots.txt', 'sitemap.xml']) assert.ok(!read('sw.js').includes(`"${file}"`), file);
});
