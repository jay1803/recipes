#!/usr/bin/env python3
"""One-off (MX-290): prove the Astro build renders every page exactly like the hand-written HTML.

Compares each HTML page of a git revision (default origin/main) with dist/:
  1. the page body (.sheet) as a canonical element/attribute/text stream;
  2. the visible text of the body, whitespace-collapsed;
  3. the <title>.
Run after `npm run build`:  python3 scripts/migration/verify.py [REV]
"""
import re
import subprocess
import sys
from difflib import unified_diff
from pathlib import Path

from bs4 import BeautifulSoup, Comment, NavigableString, Tag

ROOT = Path(__file__).resolve().parents[2]
REV = sys.argv[1] if len(sys.argv) > 1 else 'origin/main'
DIST = ROOT / 'dist'


def git(*args):
    return subprocess.run(['git', *args], cwd=ROOT, check=True, capture_output=True, text=True).stdout


def stream(node, out):
    for child in node.children:
        if isinstance(child, Comment):
            continue
        if isinstance(child, NavigableString):
            text = re.sub(r'\s+', ' ', str(child)).strip()
            if text:
                out.append('T ' + text)
        elif isinstance(child, Tag):
            attrs = ' '.join(f'{k}={" ".join(v) if isinstance(v, list) else v}' for k, v in sorted(child.attrs.items()))
            out.append(f'<{child.name} {attrs}>'.rstrip())
            stream(child, out)
            out.append(f'</{child.name}>')
    return out


def visible(node):
    return re.sub(r'\s+', ' ', node.get_text(' ')).strip()


def main():
    pages = [p for p in git('ls-tree', '-r', '--name-only', REV).split() if p.endswith('.html')]
    failures = 0
    for page in pages:
        old = BeautifulSoup(git('show', f'{REV}:{page}'), 'html.parser')
        target = DIST / page
        if not target.exists():
            print(f'MISSING {page}')
            failures += 1
            continue
        new = BeautifulSoup(target.read_text(), 'html.parser')
        problems = []
        if old.title.get_text() != new.title.get_text():
            problems.append(f'title: {old.title.get_text()!r} != {new.title.get_text()!r}')
        a, b = stream(old.select_one('.sheet'), []), stream(new.select_one('.sheet'), [])
        if a != b:
            problems.append('\n'.join(list(unified_diff(a, b, 'old', 'new', lineterm='', n=1))[:40]))
        if visible(old.select_one('.sheet')) != visible(new.select_one('.sheet')):
            problems.append('visible text differs')
        if problems:
            failures += 1
            print(f'DIFF {page}\n' + '\n'.join(problems))
    print(f'{len(pages) - failures}/{len(pages)} pages identical')
    sys.exit(1 if failures else 0)


if __name__ == '__main__':
    main()
