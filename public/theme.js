/* 外观：与 maxoxo.me 家族共用 .maxoxo.me 上的 maxos-theme Cookie（light|dark|system）。
   同步加载在 <head> 里，先套主题再绘制；按钮的三态顺序与博客一致：跟随系统 → 浅色 → 深色。 */
(function () {
  'use strict';
  var d = document.documentElement;
  var names = { system: '跟随系统', light: '浅色', dark: '深色' };
  var next = { system: 'light', light: 'dark', dark: 'system' };

  function read() {
    var m = document.cookie.match(/(?:^|; )maxos-theme=(light|dark|system)(?:;|$)/);
    if (m) return m[1];
    try { var t = localStorage.getItem('theme'); if (t === 'light' || t === 'dark') return t; } catch (e) {}
    return 'system';
  }
  function apply(t) { if (t === 'light' || t === 'dark') d.dataset.theme = t; else delete d.dataset.theme; }
  function mode() { var t = d.dataset.theme; return t === 'light' || t === 'dark' ? t : 'system'; }
  function save(t) {
    // Cookie 只在 *.maxoxo.me 上生效；localhost / 预览地址用 localStorage 记住。
    document.cookie = 'maxos-theme=' + t + '; Domain=maxoxo.me; Path=/; Max-Age=31536000; SameSite=Lax; Secure';
    try { if (t === 'system') localStorage.removeItem('theme'); else localStorage.setItem('theme', t); } catch (e) {}
  }
  function label(button) {
    var m = mode();
    button.title = '外观：' + names[m] + '（点按切换为' + names[next[m]] + '）';
    button.setAttribute('aria-label', button.title);
  }

  apply(read());
  // 从别的站点「返回」时页面可能来自 bfcache，按 Cookie 重新套一次。
  addEventListener('pageshow', function (e) {
    if (!e.persisted) return;
    apply(read());
    var b = document.getElementById('theme-toggle');
    if (b) label(b);
  });
  document.addEventListener('DOMContentLoaded', function () {
    // 窄屏上导航要横向滚动：先把当前站点的标签滚进来（「菜谱」排最后，不滚就看不到）。
    var row = document.querySelector('.u-nav ul');
    var current = row && row.querySelector('[aria-current]');
    if (current && row.scrollWidth > row.clientWidth) {
      var r = row.getBoundingClientRect(), c = current.getBoundingClientRect();
      row.scrollLeft += c.left + c.width / 2 - (r.left + r.width / 2);
    }
    var button = document.getElementById('theme-toggle');
    if (!button) return;
    label(button);
    button.addEventListener('click', function () {
      var m = next[mode()];
      apply(m);
      save(m);
      label(button);
    });
  });
})();
