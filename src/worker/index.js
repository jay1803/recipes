// 只在静态文件找不到时运行（Cloudflare 先查 dist/ 里的文件）。
// 目录地址（/、/techniques/）补上 index.html；没有扩展名的旧式地址
// （/beef/beef-tataki、/techniques）跳转到 .html 或目录地址，和 GitHub Pages 时一样；其余返回 404。
// 不用 html_handling 的自动映射，因为它会把 /beef/x.html 跳转到 /beef/x，离线缓存认的是 .html 地址。
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const read = request.method === 'GET' || request.method === 'HEAD';
    const exists = async (pathname) => (await env.ASSETS.fetch(new URL(pathname, url), { method: 'HEAD' })).ok;
    if (read && url.pathname.endsWith('/')) {
      const index = new URL(url.pathname + 'index.html', url);
      const response = await env.ASSETS.fetch(new Request(index, request));
      if (response.ok) return response;
    } else if (read && !/\.[^/]*$/.test(url.pathname)) {
      for (const target of [url.pathname + '.html', url.pathname + '/']) {
        if (await exists(target.endsWith('/') ? target + 'index.html' : target)) {
          return Response.redirect(new URL(target + url.search, url), 301);
        }
      }
    }
    return new Response(
      '<!DOCTYPE html><html lang="zh"><meta charset="UTF-8"><title>找不到这一页 · 菜谱合集</title>'
        + '<p>找不到这一页。<a href="/index.html">返回菜谱合集</a></p></html>',
      { status: 404, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
    );
  },
};
