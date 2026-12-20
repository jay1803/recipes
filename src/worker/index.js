// 只在静态文件找不到时运行（Cloudflare 先查 dist/ 里的文件）。
// 目录地址（/、/techniques/）补上 index.html；其余返回 404。
// 不用 html_handling 的自动映射，因为它会把 /beef/x.html 跳转到 /beef/x，离线缓存认的是 .html 地址。
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.endsWith('/') && (request.method === 'GET' || request.method === 'HEAD')) {
      url.pathname += 'index.html';
      const response = await env.ASSETS.fetch(new Request(url, request));
      if (response.ok) return response;
    }
    return new Response(
      '<!DOCTYPE html><html lang="zh"><meta charset="UTF-8"><title>找不到这一页 · 菜谱合集</title>'
        + '<p>找不到这一页。<a href="/index.html">返回菜谱合集</a></p></html>',
      { status: 404, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
    );
  },
};
