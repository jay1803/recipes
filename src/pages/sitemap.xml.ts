import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';

// 首页、公共步骤页和每道菜；离线兜底页不收。新增公共步骤页会自动进来。
const techniques = Object.keys(import.meta.glob('./techniques/*.astro'))
  .map((file) => file.slice(2).replace(/\.astro$/, '.html').replace(/index\.html$/, ''));

export const GET: APIRoute = async ({ site }) => {
  const recipes = (await getCollection('recipes')).sort((a, b) => b.data.order - a.data.order);
  const urls = ['', ...techniques, ...recipes.map((recipe) => `${recipe.id}.html`)]
    .map((page) => `  <url><loc>${new URL(page, site).href}</loc></url>`);
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`,
    { headers: { 'Content-Type': 'application/xml' } },
  );
};
