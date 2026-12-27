// Site-wide search (Ctrl+K): note names, section titles, sub-headings, then section text.
// Data: docs/search/toc.json (passed in by app.js) and docs/search/text.json (fetched on first open).
(function() {
  'use strict';

  let api = null;
  let entries = null;   // [{ id, name, dept, secs: [{ title, heads, text }] }]
  let textState = 'none'; // none | loading | ready | failed
  let overlay = null, input = null, list = null;
  let hits = [], active = 0;

  const low = s => (s || '').toLowerCase();

  function init(a) {
    api = a;
    document.addEventListener('keydown', e => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (overlay && overlay.classList.contains('open')) close(); else open();
      }
    });
  }

  function buildEntries() {
    const toc = api.toc();
    entries = api.notes().map(n => ({
      id: n.id, name: n.name, dept: n.dept,
      secs: (toc[n.id] || []).map(([title, heads]) => ({ title, heads, text: '' })),
    }));
  }

  async function loadText() {
    if (textState === 'loading' || textState === 'ready') return;
    textState = 'loading';
    try {
      const r = await fetch('search/text.json', { cache: 'no-cache' });
      if (!r.ok) throw new Error('search text ' + r.status);
      const data = await r.json();
      for (const e of entries) (data[e.id] || []).forEach((t, i) => { if (e.secs[i]) { e.secs[i].text = t; e.secs[i].low = low(t); } });
      textState = 'ready';
    } catch (err) { console.error(err); textState = 'failed'; }
    if (overlay.classList.contains('open')) render(true);
  }

  function open() {
    if (!overlay) build();
    if (!entries) buildEntries();
    overlay.classList.add('open');
    input.focus();
    input.select();
    render();
    loadText();
  }

  function close() { if (overlay) overlay.classList.remove('open'); }

  function build() {
    overlay = document.createElement('div');
    overlay.className = 'search-overlay';
    overlay.innerHTML = '<div class="search-box" role="dialog" aria-label="搜尋筆記">' +
      '<div class="search-top"><input id="searchInput" type="search" autocomplete="off" placeholder="搜尋疾病、段落或內文" aria-label="搜尋疾病、段落或內文">' +
      '<button type="button" class="search-close">關閉</button></div><div class="search-list" id="searchList"></div></div>';
    document.body.appendChild(overlay);
    input = overlay.querySelector('input');
    list = overlay.querySelector('.search-list');
    overlay.addEventListener('mousedown', e => { if (e.target === overlay) close(); });
    overlay.querySelector('.search-close').addEventListener('click', close);
    input.addEventListener('input', () => render());
    input.addEventListener('keydown', e => {
      // Enter / arrows while an IME is composing belong to the IME.
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === 'ArrowDown') { e.preventDefault(); move(1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1); }
      else if (e.key === 'Enter') { e.preventDefault(); go(active); }
      else if (e.key === 'Escape') { e.preventDefault(); close(); }
    });
    list.addEventListener('click', e => {
      const el = e.target.closest('.search-hit');
      if (el) go(Number(el.dataset.i));
    });
  }

  function count(hay, needle) {
    let n = 0;
    for (let i = hay.indexOf(needle); i !== -1; i = hay.indexOf(needle, i + needle.length)) n++;
    return n;
  }

  function search(q) {
    const terms = low(q).split(/\s+/).filter(Boolean);
    const notes = [], titles = [], body = [];
    if (!terms.length) return { terms, notes, titles, body };
    for (const e of entries) {
      const nm = low(e.name);
      if (terms.every(t => nm.includes(t))) notes.push({ e });
      e.secs.forEach((s, i) => {
        // Every word must match; at least one of them in the part being listed.
        const tl = low(s.title), ctx = nm + ' ' + tl;
        if (terms.some(t => tl.includes(t)) && terms.every(t => ctx.includes(t))) titles.push({ e, s, jump: 'sec-' + i });
        s.heads.forEach((h, k) => {
          const hl = low(h);
          if (terms.some(t => hl.includes(t)) && terms.every(t => hl.includes(t) || ctx.includes(t)))
            titles.push({ e, s, head: h, jump: `sec-${i}-h-${k}` });
        });
        if (s.low) {
          const inText = terms.filter(t => s.low.includes(t));
          if (inText.length && terms.every(t => inText.includes(t) || ctx.includes(t))) {
            let score = inText.reduce((a, t) => a + count(s.low, t), 0);
            if (terms.some(t => ctx.includes(t))) score += 5;
            if (/考題/.test(s.title)) score *= 0.3;
            body.push({ e, s, jump: 'sec-' + i, phrase: inText[0], score });
          }
        }
      });
    }
    body.sort((a, b) => b.score - a.score);
    return { terms, notes, titles, body };
  }

  function mark(text, terms) {
    const re = new RegExp('(' + terms.map(t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')', 'gi');
    return text.split(re).map((p, i) => i % 2 ? `<mark>${api.esc(p)}</mark>` : api.esc(p)).join('');
  }

  function snippet(s, phrase) {
    const i = s.low.indexOf(phrase), from = Math.max(0, i - 24);
    return (from ? '…' : '') + s.text.slice(from, i + phrase.length + 60) + '…';
  }

  function render(keepActive) {
    const q = input.value.trim();
    if (!keepActive) active = 0;
    if (!q) {
      hits = [];
      list.innerHTML = '<p class="search-msg">可以用空格分開多個詞，例如「心衰竭 利尿劑」。↑↓ 選擇，Enter 前往。</p>';
      return;
    }
    const r = search(q);
    hits = [];
    let h = '';
    const group = (title, items, max, row) => {
      if (!items.length) return;
      h += `<div class="search-group">${title}${items.length > max ? `（${items.length} 筆，顯示前 ${max}）` : ''}</div>`;
      for (const it of items.slice(0, max)) {
        h += `<div class="search-hit" data-i="${hits.length}">${row(it)}</div>`;
        hits.push(it);
      }
    };
    const path = it => `${api.esc(it.e.dept)} › ${mark(it.e.name, r.terms)}`;
    group('筆記', r.notes, 8, it => `<div class="sh-title">${mark(it.e.name, r.terms)}</div><div class="sh-path">${api.esc(it.e.dept)}</div>`);
    group('段落', r.titles, 12, it => `<div class="sh-title">${mark(it.head || it.s.title, r.terms)}</div><div class="sh-path">${path(it)}${it.head ? ' › ' + api.esc(it.s.title) : ''}</div>`);
    group('內文', r.body, 20, it => `<div class="sh-title">${mark(it.s.title, r.terms)}</div><div class="sh-path">${path(it)}</div><div class="sh-snip">${mark(snippet(it.s, it.phrase), r.terms)}</div>`);
    if (textState === 'loading') h += '<p class="search-msg">正在載入內文…</p>';
    else if (textState === 'failed') h += '<p class="search-msg">內文載入失敗，目前只搜尋標題。關閉後重新開啟搜尋可再試一次。</p>';
    else if (!hits.length) h += '<p class="search-msg">找不到符合的內容，換個詞或少打幾個字試試。</p>';
    list.innerHTML = h;
    if (active >= hits.length) active = 0;
    paint();
    if (!keepActive) list.scrollTop = 0;
  }

  function paint() {
    list.querySelectorAll('.search-hit').forEach((el, i) => el.classList.toggle('active', i === active));
  }

  function move(d) {
    if (!hits.length) return;
    active = (active + d + hits.length) % hits.length;
    paint();
    const el = list.querySelector('.search-hit.active');
    if (el) el.scrollIntoView({ block: 'nearest' });
  }

  function go(i) {
    const it = hits[i];
    if (!it) return;
    close();
    input.blur();
    api.loadNote(it.e.id, it.jump, it.phrase);
  }

  window.MNSearch = { init, open, close };
})();
