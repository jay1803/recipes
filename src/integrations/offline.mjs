// 离线 Web App：构建结束后生成 dist/sw.js。
// 预缓存 dist 里的全部文件（页面、样式、脚本、字体、图标、快捷指令），版本号取这些文件内容的哈希；
// 清单里带每个文件的 SHA-256，安装时逐个核对。
// 逻辑在 sw-template.js：整套核对并保存成功才切换版本，旧版本在那之前一直可用。
import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const TEMPLATE = new URL('./sw-template.js', import.meta.url);
// 菜谱类别 = src/content/recipes 下的文件夹；只有这些文件夹里的页面计入菜谱数量。
const CONTENT = new URL('../content/recipes/', import.meta.url);
// 不预缓存：service worker 自己、只给托管平台看的配置文件，以及只给搜索引擎看的文件
// （Cloudflare 会改写 robots.txt，线上内容和 dist/ 对不上，进了清单新版就装不上）。
const SKIP = new Set(['sw.js', '_headers', '_redirects', '.assetsignore', 'robots.txt', 'sitemap.xml']);

async function walk(dir, base = dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...await walk(full, base));
    else out.push(path.relative(base, full).split(path.sep).join('/'));
  }
  return out;
}

/** Order: the home page first, then shared assets, recipes and other pages. */
function rank(file, categories) {
  if (file === 'index.html') return 0;
  if (!file.endsWith('.html')) return 1;
  return categories.has(file.split('/')[0]) && file.split('/').length === 2 ? 2 : 3;
}

/** sw.js source for a built site, without writing it. */
export async function serviceWorker(dist) {
  const categories = new Set((await readdir(CONTENT, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory()).map((entry) => entry.name));
  const files = (await walk(dist)).filter((file) => !SKIP.has(file))
    .sort((a, b) => rank(a, categories) - rank(b, categories) || (a < b ? -1 : a > b ? 1 : 0));
  const recipes = files.filter((file) => rank(file, categories) === 2);
  const template = await readFile(TEMPLATE, 'utf8');
  const digest = createHash('sha256').update(template);
  const hashes = {};
  for (const file of files) {
    const content = await readFile(path.join(dist, file));
    digest.update(file + '\0').update(content).update('\0');
    hashes[file] = createHash('sha256').update(content).digest('hex');
  }
  const source = template
    .replace('__VERSION__', digest.digest('hex').slice(0, 16))
    .replace('__RECIPE_COUNT__', String(recipes.length))
    .replace('__FILES__', JSON.stringify(hashes, null, 2));
  return { source, files, recipes };
}

/** @returns {import('astro').AstroIntegration} */
export function offline() {
  return {
    name: 'recipes-offline',
    hooks: {
      'astro:build:done': async ({ dir, logger }) => {
        const dist = fileURLToPath(dir);
        const { source, files, recipes } = await serviceWorker(dist);
        await writeFile(path.join(dist, 'sw.js'), source);
        logger.info(`sw.js: ${files.length} files precached, ${recipes.length} recipes`);
      },
    },
  };
}
