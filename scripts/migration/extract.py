#!/usr/bin/env python3
"""One-off (MX-290): turn the hand-written recipe pages into src/content/recipes/*.yaml.

Reads each page and index card from a git revision (default origin/main) so the
source stays available after the HTML files are removed. Run from the repo root:
    python3 scripts/migration/extract.py [REV]
"""
import json
import re
import subprocess
import sys
from pathlib import Path

import yaml
from bs4 import BeautifulSoup, Comment, NavigableString, Tag

ROOT = Path(__file__).resolve().parents[2]
REV = sys.argv[1] if len(sys.argv) > 1 else 'origin/main'
OUT = ROOT / 'src/content/recipes'
PREP = re.compile(r'^\s*preparation: (.+?)\s*$')


def git_show(path):
    return subprocess.run(['git', 'show', f'{REV}:{path}'], cwd=ROOT, check=True,
                          capture_output=True, text=True).stdout


def git_ls():
    out = subprocess.run(['git', 'ls-tree', '-r', '--name-only', REV], cwd=ROOT, check=True,
                         capture_output=True, text=True).stdout
    return [p for p in out.split() if re.fullmatch(r'[a-z]+/[^/]+\.html', p) and not p.startswith('techniques/')]


def html_of(node):
    if isinstance(node, Comment):
        return ''
    if isinstance(node, NavigableString):
        return node.output_ready(formatter='minimal')
    return node.decode(formatter='minimal')


def inner(el):
    """Inner HTML as written (text re-escaped), minus surrounding whitespace."""
    return ''.join(html_of(c) for c in el.contents).strip()


def text(el):
    return el.get_text().strip()


def level(el, base):
    extra = [c for c in el.get('class', []) if c not in base]
    assert len(extra) <= 1, el
    return extra[0] if extra else None


def verdict(el):
    v = {'text': inner(el)}
    lv = level(el, {'lens-verdict'})
    if lv:
        v['level'] = lv
    return v


def steps(ol):
    out, pending = [], None
    for node in ol.children:
        if isinstance(node, Comment):
            m = PREP.match(node)
            if m:
                spec = json.loads(m.group(1))
                pending = {'prep': spec['method'], 'params': spec.get('params', {})}
                out.append(pending)
            elif node.strip() == '/preparation':
                pending = None
            continue
        if isinstance(node, Tag):
            assert node.name == 'li', node
            if pending is None:
                out.append(inner(node))
    return out


def lens(sec):
    top = sec.select_one('.lens-top')
    data = {'icon': text(top.select_one('.ico')), 'title': text(top.find('h2')),
            'verdict': verdict(top.select_one('.lens-verdict')), 'body': []}
    for child in sec.find_all(recursive=False)[1:]:
        cls = child.get('class', [])
        if child.name == 'p' and 'micro' in cls:
            data['body'].append({'micro': inner(child)})
        elif child.name == 'p':
            assert not cls, cls
            data['body'].append({'p': inner(child)})
        elif 'macro-row' in cls:
            data['body'].append({'macros': [{'v': inner(m.select_one('.mv')), 'k': inner(m.select_one('.mk'))}
                                            for m in child.select('.macro')]})
        elif 'prep-facts' in cls:
            data['body'].append({'facts': [{'k': inner(li.select_one('.pk')), 'v': inner(li.select_one('.pv'))}
                                           for li in child.find_all('li')]})
        else:
            raise ValueError(child)
    return data


def ingredient(li):
    name = li.select_one('.name')
    qty = li.select_one('.qty')
    item = {}
    opts = name.select('.opt')
    if len(opts) == 1 and name.contents and name.contents[-1] is opts[0] \
            and all(isinstance(c, NavigableString) for c in name.contents[:-1]) \
            and ''.join(name.contents[:-1]).endswith(' '):
        item['name'] = ''.join(html_of(c) for c in name.contents[:-1]).strip()
        item['opt'] = inner(opts[0])
    else:
        item['name'] = inner(name)  # irregular spacing or markup: keep the HTML as written
    item['qty'] = inner(qty)
    return item


def ingredient_block(b):
    block = {
        'icon': text(b.select_one('.ing-head .ico')),
        'head': ''.join(html_of(c) for c in b.select_one('.ing-head').contents
                        if not (isinstance(c, Tag) and 'ico' in c.get('class', []))).strip(),
        'items': [ingredient(li) for li in b.select('ul.ing-list > li')],
    }
    note = b.select_one(':scope > p.micro')
    if note:
        block['note'] = inner(note)
    return block


def card_data(li):
    a = li.select_one('a.recipe-card')
    tags = li.select('.r-tag')
    assert len(tags) == 2
    def tag(el, kind):
        assert kind in el['class'], el
        t = {'text': ''.join(html_of(c) for c in el.contents if not (isinstance(c, Tag) and 'dot' in c.get('class', []))).strip()}
        lv = level(el, {'r-tag', kind})
        if lv:
            t['level'] = lv
        return t
    return a['href'], {
        'emoji': text(a.select_one('.r-emoji')),
        'kicker': inner(a.select_one('.r-kicker')),
        'title': inner(a.select_one('.r-body h2')),
        'desc': inner(a.select_one('.r-desc')),
        'tags': li['data-tags'].split(),
        'fit': tag(tags[0], 'fit'),
        'prep': tag(tags[1], 'prep'),
        'time': inner(a.select_one('.r-time')),
        'timeKind': inner(a.select_one('.r-time-k')),
    }


def recipe(path, card, order):
    soup = BeautifulSoup(git_show(path), 'html.parser')
    hero = soup.select_one('header.hero')
    h1 = hero.select_one('h1.title')
    accent = h1.select_one('.accent')
    lead = ''.join(html_of(c) for c in h1.contents if c is not accent and not (isinstance(c, Tag) and c.name == 'br'))
    assert [c.name for c in h1.contents if isinstance(c, Tag)] == ['br', 'span'], h1
    tips = soup.select_one('section.tips')
    data = {
        'order': order,
        'pageTitle': soup.title.get_text(),
        'eyebrow': inner(hero.select_one('.eyebrow')),
        'title': lead.strip(),
        'accent': inner(accent),
        'subtitle': inner(hero.select_one('.subtitle')),
        'meta': [{'k': inner(m.select_one('.k')), 'v': inner(m.select_one('.v'))} for m in hero.select('.meta-item')],
        'credit': inner(hero.select_one('.credit')),
        'ingredients': [ingredient_block(b) for b in soup.select('aside.ingredients > .ing-block')],
    }
    legend = soup.select_one('main.steps > p.alt-legend')
    if legend:
        data['legend'] = inner(legend)
    data['phases'] = [{
        'tag': inner(p.select_one('.phase-tag')),
        'title': inner(p.find('h2')),
        'note': inner(p.select_one('.note')),
        'steps': steps(p.select_one('ol.step-list')),
    } for p in soup.select('main.steps > .phase')]
    data['tips'] = {
        'title': inner(tips.find('h2')),
        'lead': inner(tips.select_one('.lead')),
        'items': [{'title': inner(t.find('h3')), 'body': inner(t.find('p'))} for t in tips.select('.tip')],
    }
    bonus = soup.select_one('section.bonus')
    if bonus:
        data['bonus'] = inner(bonus)
    data['fitness'] = lens(soup.select_one('section.fitness'))
    data['prep'] = lens(soup.select_one('section.prep'))
    data['foot'] = inner(soup.select_one('footer.foot'))
    data['card'] = card
    return data


class Dumper(yaml.SafeDumper):
    pass


def str_rep(dumper, value):
    style = '|' if '\n' in value else None
    return dumper.represent_scalar('tag:yaml.org,2002:str', value, style=style)


Dumper.add_representer(str, str_rep)


def main():
    index = BeautifulSoup(git_show('index.html'), 'html.parser')
    lis = index.select('ul.recipe-list > li')
    cards = {}
    for position, li in enumerate(lis):
        href, card = card_data(li)
        cards[href] = (len(lis) - position, card)
    pages = git_ls()
    assert sorted(pages) == sorted(cards), set(pages) ^ set(cards)
    for path in pages:
        order, card = cards[path]
        data = recipe(path, card, order)
        target = OUT / path.replace('.html', '.yaml')
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(yaml.dump(data, Dumper=Dumper, allow_unicode=True, sort_keys=False, width=100000))
    print(f'Wrote {len(pages)} recipes to {OUT.relative_to(ROOT)}')


if __name__ == '__main__':
    main()
