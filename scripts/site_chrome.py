#!/usr/bin/env python3
"""Keep the maxOS family top bar and theme <head> tags identical on every page.

Each page carries two generated blocks:
  <!-- site-head --> ... <!-- /site-head -->      theme-color, font preload, theme.js
  <!-- site-chrome --> ... <!-- /site-chrome -->  the shared top bar
Edit NAV / the templates here, then run this script (update-offline.py runs it too).
The NAV list mirrors `nav` in maxoxo.me's src/config/site.ts; change the sites together.
"""
import argparse
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

NAV = [
    ('首页', 'https://maxoxo.me/'),
    ('产品', 'https://maxoxo.me/tag/design/'),
    ('读书', 'https://maxoxo.me/tag/books/'),
    ('文章', 'https://maxoxo.me/tag/articles/'),
    ('MaxAI', 'https://work.maxoxo.me/'),
    ('阅读', 'https://read.maxoxo.me/'),
    ('菜谱', None),  # this site: links to its own index and is marked current
    ('关于', 'https://maxoxo.me/about/'),
]

THEME_ICONS = (
    '<svg data-mode="system" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">'
    '<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor"/></svg>'
    '<svg data-mode="light" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">'
    '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4L6 18M18 6l1.4-1.4"/></svg>'
    '<svg data-mode="dark" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">'
    '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>'
)

HEAD_RE = re.compile(r'<!-- site-head -->.*?<!-- /site-head -->', re.S)
CHROME_RE = re.compile(r'<!-- site-chrome -->.*?<!-- /site-chrome -->', re.S)


def pages(root=ROOT):
    yield from (root / name for name in ('index.html', 'offline.html'))
    yield from sorted(root.glob('*/*.html'))


def head_block(prefix):
    return '\n'.join([
        '<!-- site-head -->',
        '<meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)">',
        '<meta name="theme-color" content="#0f1011" media="(prefers-color-scheme: dark)">',
        f'<link rel="preload" href="{prefix}fonts/geist-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>',
        f'<script src="{prefix}theme.js"></script>',
        '<!-- /site-head -->',
    ])


def chrome_block(prefix):
    items = []
    for label, href in NAV:
        if href is None:
            items.append(f'<li><a href="{prefix}index.html" aria-current="true">{label}</a></li>')
        else:
            items.append(f'<li><a href="{href}">{label}</a></li>')
    return '\n'.join([
        '<!-- site-chrome -->',
        '<div class="topbar">',
        '  <header class="topbar-inner">',
        '    <a class="u-brand" href="https://maxoxo.me/">maxOS</a>',
        '    <nav class="u-nav" aria-label="maxOS"><ul>' + ''.join(items) + '</ul></nav>',
        '    <div class="topbar-actions">',
        f'      <button class="icon-btn theme-toggle" id="theme-toggle" type="button" aria-label="外观">{THEME_ICONS}</button>',
        '    </div>',
        '  </header>',
        '</div>',
        '<!-- /site-chrome -->',
    ])


def render(text, prefix):
    head = head_block(prefix)
    if HEAD_RE.search(text):
        text = HEAD_RE.sub(lambda _: head, text, count=1)
    else:
        text, n = re.subn(r'<meta name="theme-color"[^>]*>', lambda _: head, text, count=1)
        if not n:
            text = text.replace('<meta charset="UTF-8">', '<meta charset="UTF-8">\n' + head, 1)
    chrome = chrome_block(prefix)
    if CHROME_RE.search(text):
        text = CHROME_RE.sub(lambda _: chrome, text, count=1)
    else:
        text = re.sub(r'<body>\n?', lambda _: '<body>\n' + chrome + '\n', text, count=1)
    return text


def sync(check=False, root=ROOT):
    updates = []
    for file in pages(root):
        rel = file.relative_to(root)
        prefix = '../' * (len(rel.parts) - 1)
        text = file.read_text()
        output = render(text, prefix)
        if '<!-- site-chrome -->' not in output or '<!-- site-head -->' not in output:
            raise ValueError(f'{rel}: could not place the shared top bar')
        if output != text:
            updates.append((file, output))
    if check and updates:
        raise ValueError('Shared top bar is stale. Run: python3 scripts/site_chrome.py')
    for file, output in updates:
        file.write_text(output)
    return len(updates)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    try:
        changed = sync(check=args.check)
    except ValueError as error:
        parser.exit(1, str(error) + '\n')
    print('Shared top bar is up to date.' if args.check else f'Updated the shared top bar on {changed} page(s).')


if __name__ == '__main__':
    main()
