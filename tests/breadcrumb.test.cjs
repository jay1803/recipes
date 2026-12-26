const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

// Built site: run `npm run build` first (npm test does).
const root = path.resolve(__dirname, '../dist');
const pages = fs.readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory())
  .flatMap((d) => fs.readdirSync(path.join(root, d.name)).filter((f) => f.endsWith('.html')).map((f) => `${d.name}/${f}`));

test('every page below the home page has a breadcrumb that starts at the home page and ends at itself', () => {
  assert.ok(pages.length > 50);
  for (const page of pages) {
    const html = fs.readFileSync(path.join(root, page), 'utf8');
    const crumb = html.match(/<nav class="breadcrumb"[\s\S]*?<\/nav>/)?.[0];
    assert.ok(crumb, page);
    const links = [...crumb.matchAll(/<a href="([^"]+)">([^<]+)<\/a>/g)].map((m) => `${m[2]} ${m[1]}`);
    const expected = ['菜谱合集 ../index.html'];
    if (page.startsWith('techniques/') && page !== 'techniques/index.html') expected.push('公共步骤 index.html');
    assert.deepEqual(links, expected, page);
    assert.equal(crumb.match(/aria-current="page"/g)?.length, 1, page);
    assert.doesNotMatch(html, /class="back"|technique-nav/, page);
  }
});
