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
    dept, terms, notes, skip = '', {}, collections.defaultdict(dict), set()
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
            target = notes[m[2]] if m else terms
            for key in (m[1] if m else parts[0]).split(', '):
                if key in target:
                    sys.exit(f'{path}:{n}: {key} is defined twice')
                target[key] = parts[1:]
    return dept, terms, dict(notes), skip


def find(key, text):
    return re.search(r'(?<![A-Za-z0-9])' + re.escape(key) + r'(?![A-Za-z0-9₀-₉])', text)


def is_abbr(w):
    return (sum(c.isupper() for c in w) >= 2 and not re.fullmatch(r'[IVX]+[A-C]?\d?', w)
            and not re.fullmatch(r'[A-Z]\d+', w) and not re.fullmatch(r'G\dP\d(?:(?:SA|AA|A)\d)*', w))


def main():
    out, missing = {}, 0
    for path in sorted(glob.glob(os.path.join(HERE, '*.txt'))):
        dept, terms, notes, skip = parse(path)
        texts = {i: note_text(i) for i in dept_notes(dept)}
        assert texts, f'{path}: no notes in department {dept!r}'
        everything = '\n'.join(texts.values())
        for i, over in notes.items():
            for key in over:
                if i not in texts or not find(key, texts[i]):
                    sys.exit(f'{path}: {key} @{i} does not occur in that note')
        patterns = [[key[1:-1]] + terms.pop(key) for key in list(terms) if key[0] == key[-1] == '/']
        for key in terms:
            if not find(key, everything):
                print(f'  not used in any {dept} note: {key}')
        unknown = collections.defaultdict(list)
        for i, t in texts.items():
            for w in {m.group() for m in TOKEN.finditer(t)}:
                if is_abbr(w) and w not in terms and w not in skip and w not in notes.get(i, {}):
                    unknown[w].append(i)
        for w, where in sorted(unknown.items()):
            print(f'  missing: {w} ({", ".join(where[:3])})')
        missing += len(unknown)
        out[dept] = {'terms': terms, 'notes': notes, 'patterns': patterns}
        print(f'{dept}: {len(texts)} notes, {len(terms)} abbreviations, {sum(map(len, notes.values()))} note-specific, {len(unknown)} missing')
    with open(os.path.join(ROOT, 'docs/glossary.json'), 'w', encoding='utf-8', newline='\n') as f:
        json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
    return 1 if missing else 0


if __name__ == '__main__':
    sys.exit(main())
