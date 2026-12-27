"""Build the site's section directory and search index from docs/notes/*.json.

Run after adding or editing any note:  python scripts/build_search_index.py
  docs/search/toc.json   {note id: [[section title, [h3, ...]], ...]}   (small, loaded with the site)
  docs/search/text.json  {note id: [section plain text, ...]}           (loaded when search is opened)
"""
import glob, json, os, re

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'docs')
KEYS = ('summary', 'text', 'label', 'caption', 'explain', 'headers', 'rows', 'items')


def plain(b):
    if isinstance(b, str):
        return b
    if isinstance(b, list):
        return ' '.join(filter(None, map(plain, b)))
    if isinstance(b, dict) and b.get('type') != 'source':
        return ' '.join(plain(b[k]) for k in KEYS if b.get(k))
    return ''


def main():
    toc, text = {}, {}
    for f in sorted(glob.glob(os.path.join(ROOT, 'notes', '*.json'))):
        with open(f, encoding='utf-8') as fh:
            note = json.load(fh)
        if 'sections' not in note:
            continue
        toc[note['id']], text[note['id']] = [], []
        for s in note['sections']:
            c = s.get('content')
            heads = [b['text'] for b in c if isinstance(b, dict) and b.get('type') == 'heading'] if isinstance(c, list) else []
            toc[note['id']].append([s['title'], heads])
            text[note['id']].append(re.sub(r'\s+', ' ', re.sub(r'\*+', '', plain(c))).strip())
    out = os.path.join(ROOT, 'search')
    os.makedirs(out, exist_ok=True)
    for name, data in (('toc', toc), ('text', text)):
        with open(os.path.join(out, name + '.json'), 'w', encoding='utf-8', newline='\n') as fh:
            json.dump(data, fh, ensure_ascii=False, separators=(',', ':'))
    print(len(toc), 'notes,', sum(map(len, toc.values())), 'sections')


if __name__ == '__main__':
    main()