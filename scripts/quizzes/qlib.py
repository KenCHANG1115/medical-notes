"""Shared helpers for building 讀後小測驗 files (docs/quizzes/<note-id>.json).

Usage in a per-note builder:
    from qlib import *
    B = Builder('ihd-stable')
    B.dump()                      # print parsed FC questions (for writing whys)
    B.fc(2, why=[...], explain='考點：...')     # FC Q number as in the note (Q2)
    B.single('n01', sec, stem, opts, ans, why, explain, ref=None)
    B.case('c01', sec, title, stem, [STEP(...), ...])
    B.flash('f01', sec, front, back)
    B.save()
"""
import json, os, re, sys

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'docs'))
NOTES = os.path.join(ROOT, 'notes')
QUIZ = os.path.join(ROOT, 'quizzes')

FC_RE = re.compile(r'^Q(\d+)[：:](.*)（FC\s*(\d{2,3})\s*年[^）]*）\s*$', re.S)
ANS_RE = re.compile(r'答[：:]\s*\(?([A-E])\)?')
LETTERS = 'ABCDE'


def short_tag(title):
    t = re.sub(r'\s*★.*$', '', title).strip()
    t = re.sub(r'^\d+[\.、]\s*', '', t)
    if '：' in t and len(t) > 12:
        t = t.split('：')[0]
    return t.strip()


def split_options(body):
    """body = 'stem（A x B y C z D w）' → (stem, [x,y,z,w]); sequential letter search."""
    # find the last full-width paren group that starts with 'A '
    depth, start = 0, None
    groups = []
    for i, ch in enumerate(body):
        if ch == '（':
            if depth == 0: start = i
            depth += 1
        elif ch == '）':
            depth -= 1
            if depth == 0 and start is not None: groups.append((start, i))
    for s, e in reversed(groups):
        inner = body[s + 1:e]
        if re.match(r'^A[\s　]', inner):
            stem = body[:s].strip()
            opts, pos = [], 0
            letters = list(LETTERS)
            cuts = [0]
            for L in letters[1:]:
                m = re.compile(r'[\s　]' + L + r'[\s　]').search(inner, cuts[-1] + 2)
                if not m: break
                cuts.append(m.start())
            for k, c in enumerate(cuts):
                end = cuts[k + 1] if k + 1 < len(cuts) else len(inner)
                seg = inner[c:end].strip()
                seg = re.sub(r'^[A-E][\s　]+', '', seg)
                opts.append(seg.strip())
            return stem, opts
    return None, None


class Builder:
    def __init__(self, note_id, title=None):
        self.note_id = note_id
        self.note = json.load(open(os.path.join(NOTES, note_id + '.json'), encoding='utf-8'))
        self.title = title or self.note['title']
        self.secs = self.note['sections']
        self.Q = []
        self.parsed = self._parse()
        self.figs = []
        for i, s in enumerate(self.secs):
            def walkf(v):
                if isinstance(v, dict):
                    if v.get('type') == 'figure' and v.get('src'):
                        self.figs.append(dict(src=v['src'], label=v.get('label', ''), caption=v.get('caption', ''), explain=v.get('explain', ''), sec=i))
                    for x in v.values(): walkf(x)
                elif isinstance(v, list):
                    for x in v: walkf(x)
            walkf(s.get('content'))

    # ── figures ──
    def fig(self, key):
        """figure block whose src contains key (must be unique) → dict(src, cap, explain)."""
        if isinstance(key, dict): return key
        if isinstance(key, tuple):   # (path, caption) for a question-only image not shown in the note
            path, cap = key
            assert os.path.exists(os.path.join(ROOT, path)), f'figure not found: {path}'
            return {'src': path, 'cap': cap, 'explain': ''}
        hits = [f for f in self.figs if key in f['src']]
        if not hits:   # allow figures from other notes / shared paths given in full
            path = os.path.join(ROOT, key)
            assert os.path.exists(path), f'figure not found: {key}'
            return {'src': key, 'cap': '', 'explain': ''}
        assert len({f['src'] for f in hits}) == 1, f'figure key not unique: {key} → {[f["src"] for f in hits]}'
        f = hits[0]
        # the note's caption often names the diagnosis → never show it above a question (看圖 in 詳解 explains it)
        return {'src': f['src'], 'cap': '', 'explain': f['explain']}

    def _imgs(self, img):
        if not img: return None
        keys = img if isinstance(img, list) else [img]   # a tuple is one (path, caption) image
        return [self.fig(k) for k in keys]

    @staticmethod
    def _look(figs):
        """the 【怎麼看】 part of figure explanations (appended to 詳解)."""
        parts = []
        for f in figs or []:
            ex = f.get('explain') or ''
            m = re.search(r'【怎麼看】(.*?)(?=\n?\*\*【|【考點】|$)', ex, re.S)
            t = m.group(1) if m else ''
            if t.startswith('**'): t = t[2:]          # closing ** of the bold 【怎麼看】 marker
            t = t.strip()
            if t: parts.append(t)
        return ('\n**看圖**：' + ' '.join(parts)) if parts else ''

    def _attach(self, q, img, look=True):
        figs = self._imgs(img)
        if figs:
            q['img'] = [{'src': f['src'], 'cap': f.get('cap', '')} for f in figs]
            if look and 'explain' in q: q['explain'] = (q['explain'] + self._look(figs)).strip()
        return q

    def sec_of(self, name):
        """section index by number or title prefix."""
        if isinstance(name, int): return name
        for i, s in enumerate(self.secs):
            if s['title'].startswith(name): return i
        raise KeyError(name)

    def tag_of(self, sec):
        return short_tag(self.secs[sec]['title'])

    def _parse(self):
        out = {}
        for i, s in enumerate(self.secs):
            cur_sec = i
            content = s['content'] if isinstance(s['content'], list) else []
            for b in content:
                if not isinstance(b, dict): continue
                if b.get('type') == 'heading' and '§' in b.get('text', ''):
                    ref = b['text'].split('§', 1)[1].rstrip('）) ')
                    cur_sec = i
                    for j, s2 in enumerate(self.secs):
                        if s2['title'].startswith(ref): cur_sec = j; break
                if b.get('type') != 'collapsible': continue
                m = FC_RE.match(b.get('summary', '').strip())
                if not m: continue
                num, body, yr = int(m.group(1)), m.group(2), m.group(3)
                stem, opts = split_options(body)
                am = ANS_RE.search(b.get('text', ''))
                fcx = ''
                fm = re.search(r'FC 詳解[：:](.*)', b.get('text', ''), re.S)
                if fm: fcx = fm.group(1).strip()
                ok = bool(stem and opts and len(opts) >= 3 and am and '一律給分' not in b.get('text', '') and 'OCR' not in body)
                key = num
                while key in out: key += 1000   # duplicate Q numbers in different headings
                out[key] = dict(num=num, year=yr, stem=stem, options=opts, answer=(LETTERS.index(am.group(1)) if am else None),
                                fc_explain=fcx, sec=cur_sec, ok=ok, raw=b['summary'], text=b['text'])
        return out

    def dump(self, path=None):
        lines = []
        for k, q in self.parsed.items():
            lines.append(f"## Q{k} [{q['year']}] sec={q['sec']} {'OK' if q['ok'] else 'SKIP'} ans={LETTERS[q['answer']] if q['answer'] is not None else '?'}")
            lines.append('STEM: ' + (q['stem'] or q['raw']))
            for i, o in enumerate(q['options'] or []): lines.append(f'  {LETTERS[i]}. {o}')
            lines.append('NOTE: ' + q['text'].replace('\n', ' | '))
        lines.append('\n=== FIGURES')
        for f in self.figs:
            lines.append(f"[sec {f['sec']}] {f['src']} | {f['label']} | {f['caption']}")
        s = '\n'.join(lines)
        if path:
            open(path, 'w', encoding='utf-8').write(s)
        else:
            print(s)

    # ── question constructors ──
    @staticmethod
    def _img_stem(stem):
        """once the real image is attached, drop the text stand-ins (and the answer hints they carry)."""
        stem = re.sub(r'[（(]原書附圖[：:][^）)]*[）)]', '如下圖', stem)
        stem = re.sub(r'如原書附圖(?:[（(][^）)]*[）)])?', '如下圖', stem)
        stem = re.sub(r'\s*[（(]見 ?§[^）)]*[）)]', '', stem)
        stem = re.sub(r'[（(]四個選項為心電圖[^）)]*[）)]', '', stem)
        stem = re.sub(r'[（(]FC 彩圖[^）)]*[）)]', '', stem)
        return stem

    def fc(self, key, why, explain=None, sec=None, tag=None, options=None, img=None, opt_img=None, look=True, stem=None, answer=None):
        q = self.parsed[key]
        if stem: q['stem'] = stem
        if answer is not None: q['answer'] = answer
        if options:   # manual split when the parser failed (original wording kept)
            q['options'] = options; q['ok'] = q['answer'] is not None and bool(q['stem'])
        if (img or opt_img) and q['stem']: q['stem'] = self._img_stem(q['stem'])
        assert q['ok'], f'Q{key} not usable'
        assert len(why) == len(q['options']), f'Q{key}: {len(why)} whys vs {len(q["options"])} options'
        s = q['sec'] if sec is None else self.sec_of(sec)
        ex = explain or ''
        if q['fc_explain'] and 'FC 詳解' not in ex:
            ex = (ex + ' FC 詳解：' + q['fc_explain']).strip()
        self.Q.append({"id": f"{self.note_id}-fc{key}", "type": "single", "tag": tag or self.tag_of(s), "sec": s,
                       "source": f"FC {q['year']} 年", "stem": q['stem'], "options": q['options'], "answer": q['answer'],
                       "why": why, "explain": ex})
        self._attach(self.Q[-1], img, look)
        if opt_img:
            assert len(opt_img) == len(q['options'])
            self.Q[-1]['optImg'] = [self.fig(k)['src'] for k in opt_img]

    def single(self, qid, sec, stem, opts, ans, why, explain, ref=None, source='自編', img=None, look=True, opt_img=None):
        assert len(opts) == len(why), qid
        s = self.sec_of(sec)
        q = {"id": f"{self.note_id}-{qid}", "type": "single", "tag": self.tag_of(s), "sec": s, "source": source,
             "stem": stem, "options": opts, "answer": ans, "why": why, "explain": explain}
        if ref: q['ref'] = ref
        self._attach(q, img, look)
        if opt_img:
            assert len(opt_img) == len(opts)
            q['optImg'] = [self.fig(k)['src'] for k in opt_img]
        self.Q.append(q)

    def case(self, qid, sec, title, stem, steps, img=None):
        s = self.sec_of(sec)
        for st in steps:
            if st.get('img'): self._attach(st, st.pop('img'))
        q = {"id": f"{self.note_id}-{qid}", "type": "case", "tag": self.tag_of(s), "sec": s, "source": "自編題組",
             "title": title, "stem": stem, "steps": steps}
        self._attach(q, img, look=False)
        self.Q.append(q)

    def flash(self, qid, sec, front, back, img=None):
        s = self.sec_of(sec)
        q = {"id": f"{self.note_id}-{qid}", "type": "flash", "tag": self.tag_of(s), "sec": s, "source": "必背速記",
             "front": front, "back": back}
        self._attach(q, img, look=False)
        self.Q.append(q)

    def unused_fc(self):
        used = {q['id'] for q in self.Q}
        return [k for k, q in self.parsed.items() if q['ok'] and f"{self.note_id}-fc{k}" not in used]

    def save(self, allow_skip=(), allow_noimg=()):
        ids = [q['id'] for q in self.Q]
        assert len(ids) == len(set(ids)), 'duplicate ids'
        missing = [k for k in self.unused_fc() if k not in allow_skip]
        assert not missing, f'FC questions not included: {missing}'
        for q in self.Q:
            if q['type'] == 'single':
                assert 0 <= q['answer'] < len(q['options']), q['id']
                assert all(q['why']), q['id']
            if q['type'] == 'case':
                for st in q['steps']:
                    assert 0 <= st['answer'] < len(st['options']) and len(st['why']) == len(st['options']), q['id']
            assert 0 <= q['sec'] < len(self.secs)
            for im in (q.get('img') or []) + [{'src': x} for x in q.get('optImg', [])] + [im for st in q.get('steps', []) for im in st.get('img', [])]:
                assert os.path.exists(os.path.join(ROOT, im['src'])), f"{q['id']}: missing image {im['src']}"
            if q['type'] == 'single' and re.search(r'如圖|附圖|圖[（(]|如下圖|心電圖如|X 光如|影像如|如原書', q['stem']) and not q.get('img') \
                    and q['id'].rsplit('-', 1)[-1] not in [f'fc{k}' if isinstance(k, int) else k for k in allow_noimg]:
                raise AssertionError(f"{q['id']}: stem refers to a figure but no img attached")
            def walk(v):
                if isinstance(v, str): assert v.count('**') % 2 == 0, f"{q['id']}: unbalanced ** in {v[:40]}"
                elif isinstance(v, list): [walk(x) for x in v]
                elif isinstance(v, dict): [walk(x) for x in v.values()]
            walk(q)
        os.makedirs(QUIZ, exist_ok=True)
        quiz = {"id": self.note_id, "note": self.note_id, "title": self.title, "version": 1, "questions": self.Q}
        with open(os.path.join(QUIZ, self.note_id + '.json'), 'w', encoding='utf-8') as f:
            json.dump(quiz, f, ensure_ascii=False, indent=1); f.write('\n')
        IP = os.path.join(QUIZ, 'index.json')
        idx = json.load(open(IP, encoding='utf-8')) if os.path.exists(IP) else {"quizzes": []}
        idx['quizzes'] = [x for x in idx['quizzes'] if x['id'] != self.note_id]
        cnt = lambda t: sum(1 for q in self.Q if q['type'] == t)
        idx['quizzes'].append({"id": self.note_id, "note": self.note_id, "title": self.title,
                               "counts": {"fc": sum(1 for q in self.Q if q['source'].startswith('FC')), "single": cnt('single'),
                                          "case": cnt('case'), "flash": cnt('flash')}})
        order = note_order()
        idx['quizzes'].sort(key=lambda x: order.get(x['note'], 9999))
        with open(IP, 'w', encoding='utf-8') as f:
            json.dump(idx, f, ensure_ascii=False, indent=1); f.write('\n')
        import build_quiz_map; build_quiz_map.main()
        skipped = [k for k, q in self.parsed.items() if not q['ok']]
        print(f"saved {self.note_id}: {len(self.Q)} items", idx['quizzes'][[x['id'] for x in idx['quizzes']].index(self.note_id)]['counts'],
              'skipped FC (一律給分/unparsed):', skipped)


def STEP(stem, opts, ans, why, explain, reveal=None, img=None):
    assert len(opts) == len(why)
    d = {"stem": stem, "options": opts, "answer": ans, "why": why, "explain": explain}
    if reveal: d['reveal'] = reveal
    if img: d['img'] = img
    return d


def note_order():
    idx = json.load(open(os.path.join(NOTES, 'index.json'), encoding='utf-8'))
    order, n = {}, 0
    for cat in ['specialties', 'physicalExam', 'zhaoAnatomy']:
        for g in idx.get(cat, []):
            for d in g['diseases']:
                if 'id' in d and d['id'] not in order: order[d['id']] = n; n += 1
    return order


def body_dump(note_id):
    """Section titles + 🎯 必背 callouts (source material for 自編題)."""
    n = json.load(open(os.path.join(NOTES, note_id + '.json'), encoding='utf-8'))
    out = []
    for i, s in enumerate(n['sections']):
        out.append(f'=== SEC {i} {s["title"]}')
        for b in s['content'] if isinstance(s['content'], list) else []:
            if isinstance(b, dict) and b.get('type') == 'callout' and b.get('style') == 'key':
                out.append(b['text'])
    return '\n'.join(out)


if __name__ == '__main__':
    B = Builder(sys.argv[1])
    path = sys.argv[2] if len(sys.argv) > 2 else None
    B.dump(path)
    if path:
        with open(path, 'a', encoding='utf-8') as f: f.write('\n\n' + body_dump(sys.argv[1]))
