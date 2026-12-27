"""Write docs/quizzes/map.json: {quiz id: [[question id, note section index, kind], ...]}.

kind: f = FC single, s = other single, c = case, k = flash card. The quiz pages use it to show progress
without downloading every quiz. qlib's save() runs this; run it by hand after editing a quiz file directly.
"""
import glob, json, os

QUIZ = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'docs', 'quizzes'))


def kind(q):
    if q['type'] == 'flash':
        return 'k'
    if q['type'] == 'case':
        return 'c'
    return 'f' if q.get('source', '').startswith('FC') else 's'


def main():
    out = {}
    for f in sorted(glob.glob(os.path.join(QUIZ, '*.json'))):
        with open(f, encoding='utf-8') as fh:
            quiz = json.load(fh)
        if 'questions' in quiz:
            out[quiz['id']] = [[q['id'], q['sec'], kind(q)] for q in quiz['questions']]
    with open(os.path.join(QUIZ, 'map.json'), 'w', encoding='utf-8', newline='\n') as fh:
        json.dump(out, fh, ensure_ascii=False, separators=(',', ':'))
    return len(out), sum(map(len, out.values()))


if __name__ == '__main__':
    print(*main())