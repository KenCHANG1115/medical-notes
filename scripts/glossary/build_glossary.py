"""Build docs/glossary.json (abbreviations explained on click in a note) from scripts/glossary/*.txt.

Run after editing a glossary or adding a note. It stops on malformed lines and lists every
abbreviation in that department's notes that is neither explained nor in a skip line.
"""
import collections
import glob
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
HERE = os.path.dirname(os.path.abspath(__file__))
NOT_TEXT = {'src', 'id', 'type', 'image', 'url', 'style', 'book'}
# Two or more capitals, optionally joined by - or /
TOKEN = re.compile(r'(?<![A-Za-z0-9])[A-Za-z]{0,2}[A-Z][A-Za-z0-9]*(?:[-/][A-Z0-9][A-Za-z0-9]*)*(?![A-Za-z])')


def read(path):
    with open(os.path.join(ROOT, path), encoding='utf-8') as f:
        return f.read()


def strings(o, key=''):
    if isinstance(o, str):
        if key not in NOT_TEXT:
            yield o
    elif isinstance(o, list):
        for x in o:
            yield from strings(x, key)
    elif isinstance(o, dict):
        for k, v in o.items():
            yield from strings(v, k)


def note_text(note_id):
    return '\n'.join(strings(json.loads(read(f'docs/notes/{note_id}.json'))['sections'])).replace('**', '')


def dept_notes(name):
    index = json.loads(read('docs/notes/index.json'))
    return [d['id'] for groups in index.values() for g in groups if g['name'] == name for d in g['diseases'] if 'id' in d]


def parse(path):
    dept, terms, notes, skip, here = '', {}, collections.defaultdict(dict), set(), set()
    with open(path, encoding='utf-8') as f:
        lines = f.read().split('\n')
    for n, line in enumerate(lines, 1):
        line = line.strip()
        if line.startswith('# dept:'):
            dept = line[7:].strip()
        elif line.startswith('skip:'):
            skip.update(line[5:].split())
        elif line and not line.startswith('#'):
            parts = [p.strip() for p in line.split(' | ')]
            if len(parts) not in (3, 4) or not all(parts):
                sys.exit(f'{path}:{n}: expected 3 or 4 fields: {line}')
            m = re.fullmatch(r'(.+?) @([\w-]+)', parts[0])
            target = notes[m[2]] if m and m[2] != 'here' else terms
            for key in (m[1] if m else parts[0]).split(', '):
                if key in target:
                    sys.exit(f'{path}:{n}: {key} is defined twice')
                target[key] = parts[1:]
                if m and m[2] == 'here':
                    here.add(key)
    return dept, terms, dict(notes), skip, here


def find(key, text):
    return key in text and re.search(r'(?<![A-Za-z0-9])' + re.escape(key) + r'(?![A-Za-z0-9₀-₉])', text)


def is_abbr(w):
    return (sum(c.isupper() for c in w) >= 2 and not re.fullmatch(r'[IVX]+[A-C]?\d?', w)
            and not re.fullmatch(r'[A-Z]\d+', w) and not re.fullmatch(r'G\dP\d(?:(?:SA|AA|A)\d)*', w))


JUNK = re.compile(r'PMC\d+|NEJM\w*|JAMA\w*|NCT\d+|[A-Z]{2,}\.\d+|CIR.*|JCO.*|[A-Z][a-z]+(?:-[A-Z][a-z]+)+')


def main():
    """A department uses its own file first, then any other file's meaning, unless its own file skips the word.

    When other files disagree about a word, the department must define or skip it itself.
    """
    review = '--review' in sys.argv
    files = [(path, *parse(path)) for path in sorted(glob.glob(os.path.join(HERE, '*.txt')))]
    files = [(path, dept, {k: v for k, v in terms.items() if not k.startswith('/')},
              [[k[1:-1]] + v for k, v in terms.items() if k.startswith('/')], notes, skip, here) for path, dept, terms, notes, skip, here in files]
    all_skip = set().union(*(f[5] for f in files))
    all_patterns = [p for f in files for p in f[3]]
    used, out, missing = set(), {}, 0
    for path, dept, own, own_patterns, notes, skip, _ in files:
        name = os.path.basename(path)[:-4]
        texts = {i: note_text(i) for i in dept_notes(dept)}
        assert texts, f'{path}: no notes in department {dept!r}'
        everything = '\n'.join(texts.values())
        for i, over in notes.items():
            for key in over:
                if i not in texts or not find(key, texts[i]):
                    print(f'  {name}: {key} @{i} does not occur in that note')
                    missing += 1
        lent = [(os.path.basename(f[0])[:-4], {k: v for k, v in f[2].items() if k not in f[6] and k not in own and k not in skip})
                for f in files if f[0] != path]
        all_keys = sorted({*own, *(k for _, t in lent for k in t), *(k for o in notes.values() for k in o)}, key=len, reverse=True)
        seen_in = collections.defaultdict(list)
        site = re.compile(r'(?<![A-Za-z0-9])(?:' + '|'.join(map(re.escape, all_keys)) + r')(?![A-Za-z0-9₀-₉])')
        for i, t in texts.items():
            for w in set(site.findall(t)):
                seen_in[w].append(i)
        terms = {k: v for k, v in own.items() if k in seen_in}
        used.update((name, k) for k in terms)
        borrowed, clash = {}, {}
        for src, theirs in lent:
            for k, v in theirs.items():
                if k in seen_in:
                    if k in borrowed and borrowed[k][0][0].lower() != v[0].lower():
                        clash.setdefault(k, [borrowed[k][1] + ': ' + borrowed[k][0][0]]).append(src + ': ' + v[0])
                    borrowed.setdefault(k, (v, src))
        patterns = own_patterns + [p for p in all_patterns if p not in own_patterns and
                                   re.search(r'(?<![A-Za-z0-9])(?:' + p[0] + r')(?![A-Za-z0-9₀-₉])', everything)]
        whole = re.compile('|'.join(f'(?:{p[0]})' for p in patterns) or r'(?!)')
        for k in clash:
            where = seen_in[k]
            if any(k not in notes.get(i, {}) for i in where):
                print(f'  {name}: {k} has several meanings ({"; ".join(clash[k])}) in {", ".join(where[:4])}')
                missing += 1
        terms.update((k, v) for k, (v, _) in borrowed.items())
        used.update((src, k) for k, (_, src) in borrowed.items())

        def known(w, i):
            return (not is_abbr(w) or w in terms or w in skip or w in all_skip or w in notes.get(i, {})
                    or JUNK.fullmatch(w) or whole.fullmatch(w)
                    or ('/' in w and all(known(x, i) for x in w.split('/'))))
        unknown = collections.defaultdict(list)
        for i, t in texts.items():
            # What the site can explain is taken out first (see abbrTerms in app.js); the rest must be known.
            keys = sorted({*terms, *notes.get(i, {})}, key=len, reverse=True)
            on_site = re.compile(r'(?<![A-Za-z0-9])(?:' + '|'.join([p[0] for p in patterns] + [re.escape(k) for k in keys]) + r')(?![A-Za-z0-9₀-₉])')
            for w in {m.group() for m in TOKEN.finditer(on_site.sub('·', t))}:
                if not known(w, i):
                    unknown[w].append(i)
        for w, where in sorted(unknown.items()):
            print(f'  {name}: missing {w} ({", ".join(where[:3])})')
        missing += len(unknown)
        out[dept] = {'terms': dict(sorted(terms.items())), 'notes': notes, 'patterns': patterns}
        print(f'{dept}: {len(texts)} notes, {len(terms)} abbreviations ({len(borrowed)} from other files), '
              f'{sum(map(len, notes.values()))} note-specific, {len(unknown)} missing')
        if review:
            for k, (v, src) in sorted(borrowed.items()):
                print(f'    {k} = {v[0]} [{src}]')
    for path, _, own, *_ in files:
        name = os.path.basename(path)[:-4]
        idle = [k for k in own if (name, k) not in used]
        if idle:
            print(f'  {name}: not used in any note: {", ".join(idle)}')
    with open(os.path.join(ROOT, 'docs/glossary.json'), 'w', encoding='utf-8', newline='\n') as f:
        json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
    return 1 if missing else 0


if __name__ == '__main__':
    sys.exit(main())
