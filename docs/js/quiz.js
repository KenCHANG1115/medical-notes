// 讀後小測驗 + 錯題本
// Quiz data: quizzes/index.json + quizzes/<id>.json; quizzes/map.json lists every question's note section (one section = one level).
// Wrong book: localStorage (always) + Supabase quiz_wrongbook (when the table exists).
// Progress: latest answer per question, from Supabase quiz_attempts, cached in localStorage.
(function() {
  'use strict';

  let api = null;            // helpers handed over by app.js
  let quizIndex = { quizzes: [] };
  const quizCache = {};
  let session = null;        // current quiz session (kept in memory so 「回到筆記」 can resume)
  let wb = {};               // wrong book, key = quizId|questionId
  let remote = 'off';        // off | ok | error
  let quizMap = {};          // quiz id → [[question id, section, kind]]; kind f = FC, s = other single, c = case, k = flash
  let hist = { user: '', since: '', q: {} };  // q: key → [correct, guessed, ms] of the latest answer
  let saved = null;          // unfinished session from an earlier page load
  let screen = '';           // home | start | play | results | wrongbook
  const WB_KEY = 'mn-wrongbook-v1';
  const HIST_KEY = 'mn-quiz-hist-v1';
  const SESSION_KEY = 'mn-quiz-session-v1';
  const SCOPE_KEY = 'mn-quiz-scope';
  const PASS = 0.8;          // a section is mastered when this share of its questions was last answered right without guessing
  const DAILY = 10;
  const SURE_SINCE = Date.parse('2026-12-28T01:00:00+08:00'); // before this, 「確定」 was not asked, so a wrong answer says nothing about confidence
  const DAY = 864e5;
  const LETTERS = 'ABCDEFGH';

  // ── setup ──
  async function init(a) {
    api = a;
    try {
      const r = await fetch('quizzes/index.json', { cache: 'no-cache' });
      if (r.ok) quizIndex = await r.json();
    } catch {}
    try {
      const r = await fetch('quizzes/map.json', { cache: 'no-cache' });
      if (r.ok) quizMap = await r.json();
    } catch {}
    loadLocal();
    try { hist = Object.assign(hist, JSON.parse(localStorage.getItem(HIST_KEY) || '{}')); } catch {}
    try { saved = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); } catch {}
    syncAll();
    document.addEventListener('keydown', onKey);
  }

  async function loadQuiz(id) {
    if (quizCache[id]) return quizCache[id];
    const r = await fetch(`quizzes/${id}.json`, { cache: 'no-cache' });
    if (!r.ok) throw new Error('quiz not found');
    quizCache[id] = await r.json();
    return quizCache[id];
  }

  const md = t => api.renderInline(t || '');
  const esc = t => api.esc(t);
  const page = () => document.getElementById('quizPage');
  const isFC = q => /^FC/.test(q.source || '');
  const scorable = q => q.type === 'single' || q.type === 'case';

  function shuffle(a) {
    const b = a.slice();
    for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
    return b;
  }
  const range = n => Array.from({ length: n }, (_, i) => i);
  const iso = ms => new Date(ms).toISOString();
  function fmtDate(s) { const d = new Date(s); return `${d.getMonth() + 1}/${d.getDate()}`; }

  function show() {
    document.getElementById('welcomePage').style.display = 'none';
    document.getElementById('notePage').style.display = 'none';
    page().style.display = 'block';
    document.querySelectorAll('.nav-disease.active').forEach(el => el.classList.remove('active'));
    document.getElementById('sidebar').classList.remove('open');
    window.scrollTo(0, 0);
  }
  function hide() { const p = page(); if (p) p.style.display = 'none'; }

  function setHash(h) {
    api.setRoute(h);
    if (api.currentHash() !== h) location.hash = h;
  }

  // Open a quiz page even when the address already says so (e.g. leaving a quiz back to its own start page).
  function go(h) {
    if (api.currentHash() === h) { api.setRoute(h); route(h); } else location.hash = h;
  }

  function crumbs(parts, right) {
    return `<div class="quiz-top"><nav class="quiz-crumbs"><a href="#">Medical Notes</a>${parts.map(p => ` › ${p}`).join('')}</nav>${right || ''}</div>`;
  }
  const quizLink = '<a class="quiz-link" onclick="MNQuiz.go(\'quiz\')">小測驗</a>';
  const wbLink = () => `<a class="quiz-link" onclick="MNQuiz.go('wrongbook')">錯題本（${activeEntries().length}）</a>`;

  // ── progress ──
  const key = (quiz, qid) => quiz + '|' + qid;
  const quizOfNote = noteId => quizIndex.quizzes.find(x => x.note === noteId);
  const isGood = k => { const h = hist.q[k]; return !!(h && h[0] && !h[1]); };

  function kindOf(k) {
    const [quiz, qid] = k.split('|');
    const row = (quizMap[quiz] || []).find(r => r[0] === qid);
    return row ? row[2] : '';
  }
  // Answered 「我確定」 and got it wrong: a misconception, reviewed first.
  function sureWrong(k) {
    const h = hist.q[k];
    return !!(h && !h[0] && !h[1] && h[2] >= SURE_SINCE && kindOf(k) !== 'k');
  }

  // One level per note section that has questions.
  function levels(quizId) {
    const qz = quizIndex.quizzes.find(x => x.id === quizId);
    const titles = (qz && api.toc()[qz.note]) || [];
    const by = new Map();
    for (const [qid, sec, kind] of quizMap[quizId] || []) {
      if (kind === 'k') continue;
      if (!by.has(sec)) by.set(sec, { sec, title: ((titles[sec] || [`第 ${sec + 1} 段`])[0]).replace(/\s*★.*$/, ''), keys: [] });
      by.get(sec).keys.push(key(quizId, qid));
    }
    return [...by.values()].sort((a, b) => a.sec - b.sec).map(l => {
      const ok = l.keys.filter(isGood).length, need = Math.ceil(l.keys.length * PASS - 1e-9);
      return Object.assign(l, { n: l.keys.length, ok, need, tried: l.keys.some(k => hist.q[k]), done: ok >= need });
    });
  }

  function progressHtml(ls) {
    const done = ls.filter(l => l.done).length;
    const text = done ? `${done} / ${ls.length} 段已掌握` : ls.some(l => l.tried) ? `0 / ${ls.length} 段已掌握` : `${ls.length} 段，還沒開始`;
    return `<span class="lv-bar" aria-hidden="true">${ls.map(l => `<i class="${l.done ? 'done' : l.tried ? 'tried' : ''}"></i>`).join('')}</span><span class="lv-text">${text}</span>`;
  }

  function setHist(k, correct, guessed, t) {
    if (!hist.q[k] || t >= hist.q[k][2]) hist.q[k] = [correct ? 1 : 0, guessed ? 1 : 0, t];
  }
  function saveHist() { try { localStorage.setItem(HIST_KEY, JSON.stringify(hist)); } catch {} }

  async function syncHist() {
    const sb = api.sb(), user = api.user();
    if (!sb || !user) return;
    if (hist.user !== user) hist = { user, since: '', q: hist.user ? {} : hist.q };
    try {
      for (let from = 0, since = hist.since; ; from += 1000) {
        let q = sb.from('quiz_attempts').select('quiz_id,question_id,correct,unsure,created_at').eq('user_name', user);
        if (since) q = q.gt('created_at', since);
        const { data, error } = await q.order('created_at', { ascending: true }).range(from, from + 999);
        if (error) throw error;
        for (const r of data) { setHist(key(r.quiz_id, r.question_id), r.correct, r.unsure, Date.parse(r.created_at)); hist.since = r.created_at; }
        if (data.length < 1000) break;
      }
      saveHist();
    } catch (err) { console.warn('quiz_attempts sync failed (進度先用本機紀錄):', err && err.message); }
  }

  async function syncAll() {
    await Promise.all([syncRemote(), syncHist()]);
    if (page().style.display === 'none') return;
    if (screen === 'home') renderList();
    else if (screen === 'start') renderStart(api.currentHash().slice(5));
  }

  // ── routing ──
  async function route(hash) {
    show();
    try {
      if (hash === 'wrongbook') return await renderWrongbook();
      if (hash === 'quiz') return renderList();
      const id = hash.slice(5);
      return await renderStart(id);
    } catch (e) {
      console.error(e);
      page().innerHTML = '<p class="quiz-muted" style="padding:2rem;">找不到這份測驗。</p>';
    }
  }

  // Button shown in the note header when a quiz exists for this note.
  function noteButton(noteId) {
    const qz = quizOfNote(noteId);
    if (!qz) return '';
    const n = activeEntries().filter(e => e.quiz_id === qz.id).length;
    return `<div class="quiz-entry"><button class="quiz-btn" onclick="location.hash='quiz/${qz.id}'">📝 讀後小測驗</button>` +
      `<span class="quiz-muted">${progressHtml(levels(qz.id))}</span>` +
      `<a class="quiz-link" onclick="location.hash='wrongbook'">錯題本${n ? `（本主題 ${n} 題）` : ''}</a></div>`;
  }

  // ── today's questions ──
  function scopeQuizzes(scope) {
    const d = scope && api.depts().find(x => x.name === scope);
    return d ? quizIndex.quizzes.filter(q => d.items.some(n => n.id === q.note)) : quizIndex.quizzes;
  }
  function getScope() {
    let s = '';
    try { s = localStorage.getItem(SCOPE_KEY) || ''; } catch {}
    return api.depts().some(d => d.name === s) ? s : '';
  }

  // New questions: notes already started (4 each), then other notes (2 each), then whatever is left.
  function mixFresh(started, fresh) {
    const a = shuffle(started), b = shuffle(fresh);
    const cap = (keys, max) => { const n = {}; return keys.filter(k => { const q = k.split('|')[0]; n[q] = (n[q] || 0) + 1; return n[q] <= max; }); };
    const top = cap(a, 4).concat(cap(b, 2)), used = new Set(top);
    return top.concat(a.filter(k => !used.has(k)), b.filter(k => !used.has(k)));
  }

  // Due wrong questions first, then untried questions in sections already started but not mastered, then new ones.
  function todayPlan(scope) {
    const now = Date.now(), due = [], weak = [], started = [], fresh = [];
    const quizzes = scopeQuizzes(scope), ids = new Set(quizzes.map(q => q.id));
    for (const [k, e] of Object.entries(wb))
      if (!e.removed && ids.has(e.quiz_id) && Date.parse(e.due_at) <= now && kindOf(k)) due.push(k);
    due.sort((a, b) => sureWrong(b) - sureWrong(a) || wb[b].wrong_count - wb[a].wrong_count || Date.parse(wb[a].due_at) - Date.parse(wb[b].due_at));
    for (const qz of quizzes) {
      const ls = levels(qz.id), begun = ls.some(l => l.tried);
      for (const l of ls) for (const k of l.keys) {
        if (isGood(k) || (wb[k] && !wb[k].removed)) continue; // in the wrong book: wait for its review day
        if (l.tried && !l.done) weak.push(k);
        else if (!hist.q[k]) (begun ? started : fresh).push(k);
      }
    }
    const pool = { due, weak: shuffle(weak), fresh: mixFresh(started, fresh) };
    const n = { due: Math.min(5, due.length), weak: Math.min(3, weak.length) };
    n.fresh = Math.min(DAILY - n.due - n.weak, pool.fresh.length);
    for (const p of ['due', 'weak']) n[p] = Math.min(pool[p].length, n[p] + DAILY - n.due - n.weak - n.fresh);
    return { n, total: n.due + n.weak + n.fresh, keys: [].concat(due.slice(0, n.due), pool.weak.slice(0, n.weak), pool.fresh.slice(0, n.fresh)) };
  }

  async function startToday() {
    await ensureUser();
    const keys = todayPlan(getScope()).keys;
    const quizzes = [...new Set(keys.map(k => k.split('|')[0]))];
    await Promise.all(quizzes.map(loadQuiz));
    const list = keys.map(k => { const [quiz, qid] = k.split('|'); return { quiz, q: quizCache[quiz].questions.find(q => q.id === qid) }; }).filter(x => x.q);
    begin(shuffle(list), '今天的題目', null, { kind: 'today', back: 'quiz' });
  }

  function resumeHtml(quizId) {
    const p = session && !session.done ? session : saved;
    if (!p || (quizId && p.quizId !== quizId)) return '';
    return `<button class="quiz-mode quiz-mode-main" onclick="MNQuiz.resume()"><b>繼續上次：${esc(p.title)}</b><span>第 ${p.i + 1} / ${p.items.length} 題</span></button>`;
  }

  // ── quiz home ──
  function renderList() {
    setHash('quiz');
    screen = 'home';
    const depts = api.depts(), dept = depts.find(d => d.name === api.curDept()) || depts[0], scope = getScope();
    const plan = todayPlan(scope), nSure = Object.keys(wb).filter(k => !wb[k].removed && sureWrong(k)).length;
    const day0 = new Date().setHours(0, 0, 0, 0), answered = Object.values(hist.q).filter(h => h[2] >= day0).length;
    const mix = [plan.n.due && `到期錯題 ${plan.n.due}`, plan.n.weak && `還沒掌握的段落 ${plan.n.weak}`, plan.n.fresh && `新題 ${plan.n.fresh}`].filter(Boolean).join('・');

    let h = '<div class="quiz-wrap quiz-home">' + crumbs(['小測驗'], wbLink());
    h += '<section class="today">';
    h += `<div class="today-main"><h1>今天 ${DAILY} 題</h1><p>${plan.total ? mix : '這個範圍的題目都掌握了，也沒有到期的錯題。'}</p>`;
    h += `<label class="today-scope">出題範圍 <select onchange="MNQuiz.scope(this.value)"><option value="">全部科別</option>${depts.map(d => `<option value="${esc(d.name)}"${d.name === scope ? ' selected' : ''}>${esc(d.name)}</option>`).join('')}</select></label></div>`;
    h += `<div class="today-side"><button class="quiz-btn today-btn" ${plan.total ? '' : 'disabled'} onclick="MNQuiz.today()">開始</button>${answered ? `<span>今天已答 ${answered} 題</span>` : ''}</div></section>`;
    h += resumeHtml();
    if (nSure) h += `<p class="quiz-sure-note">有 ${nSure} 題是「很確定但答錯」，最需要修正觀念。<a class="quiz-link" onclick="MNQuiz.go('wrongbook')">去看這些題目</a></p>`;

    h += '<h2 class="quiz-h2">依筆記練習</h2><nav class="home-tabs" aria-label="科別">';
    for (const d of depts) h += `<a class="${d === dept ? 'active' : ''}" onclick="MNQuiz.dept('${esc(d.name)}')">${esc(d.name)}</a>`;
    h += '</nav>';
    if (dept) {
      let open = false;
      for (const n of dept.items) {
        if (n.heading) { h += (open ? '</div></section>' : '') + `<section class="home-group"><h2>${esc(n.heading)}</h2><div>`; open = true; continue; }
        const qz = quizOfNote(n.id);
        if (!qz) continue;
        const p = api.splitName(n.name);
        h += `<a class="quiz-row" href="#quiz/${qz.id}"><span class="quiz-row-name">${p.label ? `<span class="home-label">${esc(p.label)}</span>` : ''}${esc(p.title)}</span><span class="quiz-row-prog">${progressHtml(levels(qz.id))}</span></a>`;
      }
      if (open) h += '</div></section>';
    }
    h += `<p class="quiz-muted quiz-small">一段的題目有八成「最近一次答對，而且不是用猜的」，就算已掌握。${cloudLine()}</p></div>`;
    page().innerHTML = h;
  }

  // ── start screen of one note: one level per section ──
  async function renderStart(id) {
    setHash('quiz/' + id);
    const quiz = await loadQuiz(id);
    if (api.currentHash() !== 'quiz/' + id) return;
    screen = 'start';
    const Q = quiz.questions;
    const fc = Q.filter(q => q.type === 'single' && isFC(q)).length;
    const flash = Q.filter(q => q.type === 'flash').length;
    const wrong = activeEntries().filter(e => e.quiz_id === id).length;
    const ls = levels(id), first = ls.find(l => !l.done);
    let h = '<div class="quiz-wrap">' + crumbs([quizLink], wbLink());
    h += `<h1 class="quiz-h1">${esc(quiz.title)}</h1><p class="quiz-muted">${progressHtml(ls)}　<a class="quiz-link" onclick="loadNote('${quiz.note}')">讀這篇筆記</a></p>`;
    h += resumeHtml(id);
    h += '<ol class="lv-list">';
    for (const l of ls) {
      const state = l.done ? '已掌握' : l.tried ? `還差 ${l.need - l.ok} 題` : `${l.n} 題`;
      h += `<li class="lv ${l.done ? 'done' : l.tried ? 'tried' : ''}"><div class="lv-name"><b>${esc(l.title)}</b><span>${state}　<a class="quiz-link" href="#${quiz.note}/sec-${l.sec}">讀筆記</a></span></div>` +
        `<button class="quiz-btn${l === first ? '' : ' alt'}" onclick="MNQuiz.start('${id}','sec',${l.sec})">${l.done ? '再練一次' : l.tried ? '再挑戰' : '開始'}</button></li>`;
    }
    h += '</ol><h2 class="quiz-h2">其他練習方式</h2><div class="quiz-modes">';
    h += mode('all', '全部題目', `${ls.reduce((a, l) => a + l.n, 0)} 題，順序隨機`);
    h += mode('quick', '隨機 15 題', '至少一半是考古題', ls.reduce((a, l) => a + l.n, 0) <= 15);
    h += mode('fc', '只做考古題', fc ? `${fc} 題` : '這篇沒有考古題', !fc);
    h += mode('flash', '翻卡必背', `${flash} 張`, !flash);
    h += mode('wrong', '這篇的錯題', wrong ? `${wrong} 題` : '目前沒有錯題', !wrong);
    h += '</div>';
    h += `<p class="quiz-muted quiz-small">考古題保留原文，只打亂選項。鍵盤：1–5 或 A–E 選答案，Enter「我確定」，Shift+Enter「用猜的」，空白鍵翻卡。${cloudLine()}</p>`;
    h += '</div>';
    page().innerHTML = h;
    function mode(k, label, sub, disabled) {
      return `<button class="quiz-mode" ${disabled ? 'disabled' : ''} onclick="MNQuiz.start('${id}','${k}')"><b>${label}</b><span>${sub}</span></button>`;
    }
  }

  async function start(id, modeKey, sec) {
    await ensureUser();
    const quiz = await loadQuiz(id);
    const Q = quiz.questions;
    let qs;
    if (modeKey === 'sec') qs = shuffle(Q.filter(q => scorable(q) && q.sec === sec));
    else if (modeKey === 'all') qs = shuffle(Q.filter(scorable));
    else if (modeKey === 'fc') qs = shuffle(Q.filter(q => q.type === 'single' && isFC(q)));
    else if (modeKey === 'flash') qs = shuffle(Q.filter(q => q.type === 'flash'));
    else if (modeKey === 'quick') {
      const fc = shuffle(Q.filter(q => q.type === 'single' && isFC(q)));
      const other = shuffle(Q.filter(q => scorable(q) && !isFC(q)));
      const nFc = Math.min(fc.length, Math.max(8, 15 - other.length));
      qs = shuffle(fc.slice(0, nFc).concat(other.slice(0, 15 - nFc)));
    } else if (modeKey === 'wrong') {
      const ids = new Set(activeEntries().filter(e => e.quiz_id === id).map(e => e.question_id));
      qs = shuffle(Q.filter(q => ids.has(q.id)));
    }
    const lv = modeKey === 'sec' && levels(id).find(l => l.sec === sec);
    const titles = { all: '全部題目', quick: '隨機 15 題', fc: '只做考古題', flash: '翻卡必背', wrong: '這篇的錯題' };
    begin(qs.map(q => ({ quiz: id, q })), lv ? lv.title : `${quiz.title}｜${titles[modeKey]}`, id, lv ? { kind: 'sec', sec } : null);
  }

  // opts: kind 'sec' (one level, with sec) or 'today'; back = page to return to.
  function begin(list, title, quizId, opts) {
    if (!list.length) return;
    session = {
      title, quizId, i: 0, done: false, back: quizId ? 'quiz/' + quizId : 'wrongbook', ...opts,
      items: list.map(({ quiz, q }) => ({
        quiz, q, answered: false, chosen: null, unsure: false, correct: null, status: '',
        perm: q.type === 'single' ? shuffle(range(q.options.length)) : null,
        step: 0, steps: q.type === 'case' ? q.steps.map(s => ({ perm: shuffle(range(s.options.length)), chosen: null, answered: false, correct: null, unsure: false })) : null,
        flipped: false,
      })),
    };
    renderItem();
  }

  // The session is saved after every step so a reload or a closed tab doesn't lose it.
  function saveSession() {
    const s = session;
    saved = null;
    try {
      if (!s || s.done) localStorage.removeItem(SESSION_KEY);
      else localStorage.setItem(SESSION_KEY, JSON.stringify({ ...s, items: s.items.map(({ q, ...it }) => ({ ...it, qid: q.id })) }));
    } catch {}
  }

  async function resume() {
    if (!session || session.done) {
      if (!saved) return;
      const s = saved;
      await Promise.all([...new Set(s.items.map(it => it.quiz))].map(loadQuiz));
      const items = s.items.map(({ qid, ...it }) => ({ ...it, q: quizCache[it.quiz].questions.find(q => q.id === qid) }));
      // Questions edited or removed since then can't be resumed.
      const fits = it => it.q && (it.q.type === 'single' ? it.perm && it.perm.length === it.q.options.length
        : it.q.type !== 'case' || (it.steps && it.steps.length === it.q.steps.length && it.steps.every((x, i) => x.perm.length === it.q.steps[i].options.length)));
      if (!items.every(fits)) {
        session = null; saveSession(); go(s.back || 'quiz');
        return;
      }
      session = { ...s, items };
    }
    renderItem();
  }

  // ── one question ──
  function renderItem() {
    const s = session, it = s.items[s.i], q = it.q;
    screen = 'play';
    saveSession();
    const pct = Math.round(s.i / s.items.length * 100);
    let h = '<div class="quiz-wrap">';
    h += `<div class="quiz-top"><span class="quiz-muted">${esc(s.title)}</span><a class="quiz-link" onclick="MNQuiz.exit()">離開（保留進度）</a></div>`;
    h += `<div class="quiz-progress"><div style="width:${pct}%"></div></div>`;
    h += `<div class="quiz-meta"><span>第 ${s.i + 1} / ${s.items.length} 題</span><span class="quiz-tag">${esc(q.tag)}</span><span class="quiz-src${isFC(q) ? ' fc' : ''}">${esc(q.source)}</span></div>`;
    if (q.type === 'single') h += singleHtml(it);
    else if (q.type === 'case') h += caseHtml(it);
    else h += flashHtml(it);
    h += '</div>';
    page().innerHTML = h;
  }

  function imgHtml(imgs) {
    if (!imgs || !imgs.length) return '';
    let h = '<div class="quiz-imgs">';
    imgs.forEach(im => {
      const src = esc(im.src);
      h += `<figure class="quiz-fig"><a href="${src}" target="_blank" rel="noopener"><img src="${src}" alt="${esc(im.cap || '題目附圖')}" loading="lazy"></a>`;
      if (im.cap) h += `<figcaption>${esc(im.cap)}</figcaption>`;
      h += '</figure>';
    });
    return h + '<div class="quiz-muted quiz-small">點圖片可開新分頁放大</div></div>';
  }

  // After answering, only the correct and the chosen option show their explanation; the rest open on request.
  function optionsHtml(opts, perm, st, why, answer, optImg, showAll) {
    let h = `<div class="quiz-opts${showAll ? ' show-all' : ''}">`, more = 0;
    perm.forEach((orig, k) => {
      let cls = 'quiz-opt';
      const main = orig === answer || k === st.chosen;
      if (st.answered) {
        if (orig === answer) cls += ' correct';
        else if (k === st.chosen) cls += ' wrong';
        else cls += ' dim';
      } else if (k === st.chosen) cls += ' selected';
      h += `<button class="${cls}" ${st.answered ? 'disabled' : ''} onclick="MNQuiz.pick(${k})"><span class="quiz-letter">${LETTERS[k]}</span><span class="quiz-otext">${md(opts[orig])}`;
      if (optImg && optImg[orig]) h += `<img class="quiz-optimg" src="${esc(optImg[orig])}" alt="選項 ${LETTERS[k]} 附圖" loading="lazy"><a class="quiz-link quiz-small" href="${esc(optImg[orig])}" target="_blank" rel="noopener" onclick="event.stopPropagation()">放大</a>`;
      if (st.answered && why && why[orig]) { h += `<span class="quiz-why${main ? '' : ' more'}">${md(why[orig])}</span>`; if (!main) more++; }
      h += '</span></button>';
    });
    h += '</div>';
    if (st.answered) {
      if (more && !showAll) h += `<a class="quiz-link quiz-more" onclick="this.previousElementSibling.classList.add('show-all');this.remove()">看其他選項為什麼錯</a>`;
    } else {
      const off = st.chosen === null ? 'disabled' : '';
      h += `<div class="quiz-dock"><button class="quiz-btn alt" ${off} onclick="MNQuiz.submit(true)">用猜的</button><button class="quiz-btn" ${off} onclick="MNQuiz.submit()">我確定</button></div>`;
    }
    return h;
  }

  function verdictHtml(st, perm, answer) {
    const right = LETTERS[perm.indexOf(answer)];
    if (st.correct && !st.unsure) return '<div class="quiz-verdict ok">答對了</div>';
    if (st.correct) return '<div class="quiz-verdict unsure">猜對了，所以還不算會</div>';
    if (st.unsure) return `<div class="quiz-verdict bad">答錯了，正解是 ${right}</div>`;
    return `<div class="quiz-verdict bad sure">你很確定，但答錯了。正解是 ${right}<span>這種題目最需要修正觀念，複習時會優先出現。</span></div>`;
  }

  function feedbackTail(it, q, explain, ref, last, nextLabel) {
    let h = `<div class="quiz-explain">${md(explain)}`;
    if (ref) h += `<div class="quiz-ref">出處：${esc(ref)}</div>`;
    h += '</div>';
    if (last) {
      h += '<div class="quiz-after">';
      if (it.status) h += `<span class="quiz-status">${esc(it.status)}</span>`;
      else if (!isActive(it.quiz, q.id)) h += '<a class="quiz-link" onclick="MNQuiz.addWb()">加入錯題本</a>';
      h += `<a class="quiz-link" onclick="MNQuiz.toNote()">讀這段筆記：${esc(q.tag)}</a></div>`;
    }
    return h + `<div class="quiz-dock"><button class="quiz-btn" onclick="MNQuiz.next()">${nextLabel}</button></div>`;
  }

  function singleHtml(it) {
    const q = it.q;
    let h = `<div class="quiz-stem">${md(q.stem)}</div>` + imgHtml(q.img);
    h += optionsHtml(q.options, it.perm, it, q.why, q.answer, q.optImg);
    if (it.answered) {
      h += verdictHtml(it, it.perm, q.answer);
      h += feedbackTail(it, q, q.explain, q.ref, true, nextText());
    }
    return h;
  }

  function caseHtml(it) {
    const q = it.q;
    let h = `<div class="quiz-case-title">${esc(q.title)}</div><div class="quiz-stem">${md(q.stem)}</div>` + imgHtml(q.img);
    for (let k = 0; k <= it.step; k++) {
      const sp = q.steps[k], st = it.steps[k];
      if (sp.reveal) h += `<div class="quiz-reveal">📋 ${md(sp.reveal)}</div>`;
      h += `<div class="quiz-step"><div class="quiz-step-q"><b>第 ${k + 1} 問</b>　${md(sp.stem)}</div>` + (k === it.step ? imgHtml(sp.img) : '');
      if (k < it.step) {
        // finished step: compact
        const right = LETTERS[st.perm.indexOf(sp.answer)];
        h += `<div class="quiz-muted">${st.correct ? '✅' : '❌'} 你選 ${LETTERS[st.chosen]}，正解 ${right}：${md(sp.options[sp.answer])}</div>`;
        h += `<details class="quiz-details"><summary>看這一問的詳解</summary>${optionsHtml(sp.options, st.perm, st, sp.why, sp.answer, null, true)}<div class="quiz-explain">${md(sp.explain)}</div></details>`;
      } else {
        h += optionsHtml(sp.options, st.perm, st, sp.why, sp.answer);
        if (st.answered) {
          h += verdictHtml(st, st.perm, sp.answer);
          const last = k === q.steps.length - 1;
          h += feedbackTail(it, q, sp.explain, null, last, last ? nextText() : '下一問 →');
        }
      }
      h += '</div>';
    }
    return h;
  }

  function flashHtml(it) {
    const q = it.q;
    let h = `<div class="quiz-flash" onclick="MNQuiz.flip()"><div class="quiz-flash-front">${md(q.front)}</div>${imgHtml(q.img)}`;
    h += it.flipped ? `<div class="quiz-flash-back">${md(q.back)}</div>` : '<div class="quiz-muted quiz-small">點一下或按空白鍵翻面</div>';
    h += '</div>';
    if (it.flipped) {
      h += `<div class="quiz-after"><a class="quiz-link" onclick="MNQuiz.toNote()">讀這段筆記：${esc(q.tag)}</a></div>`;
      h += '<div class="quiz-dock"><button class="quiz-btn alt" onclick="MNQuiz.self(false)">不會（2）</button><button class="quiz-btn" onclick="MNQuiz.self(true)">會（1）</button></div>';
    }
    return h;
  }

  const nextText = () => session.i === session.items.length - 1 ? '看結果 →' : '下一題 →';

  // ── interactions ──
  function curState() {
    const it = session.items[session.i];
    return it.q.type === 'case' ? it.steps[it.step] : it;
  }

  function pick(k) {
    if (!session) return;
    const st = curState();
    if (st.answered) return;
    st.chosen = k;
    renderItem();
  }

  function submit(guessed) {
    const it = session.items[session.i], q = it.q, st = curState();
    if (st.answered || st.chosen === null) return;
    st.unsure = !!guessed;
    st.answered = true;
    if (q.type === 'single') {
      st.correct = it.perm[st.chosen] === q.answer;
      finishItem(it, st.correct, st.unsure);
    } else {
      const sp = q.steps[it.step];
      st.correct = st.perm[st.chosen] === sp.answer;
      if (it.step === q.steps.length - 1) {
        const allOk = it.steps.every(x => x.correct);
        // Wrong overall: 「確定但答錯」 only if a missed step was answered with certainty.
        finishItem(it, allOk, allOk ? it.steps.some(x => x.unsure) : !it.steps.some(x => !x.correct && !x.unsure));
      }
    }
    renderItem();
    const fb = document.querySelector('.quiz-verdict');
    if (fb) fb.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function finishItem(it, correct, unsure) {
    it.answered = true;
    it.correct = correct;
    it.unsure = unsure;
    it.status = wbRecord(it.quiz, it.q.id, correct, unsure);
    setHist(key(it.quiz, it.q.id), correct, unsure, Date.now());
    saveHist();
    logAttempt(it.quiz, it.q.id, correct, unsure);
  }

  function flip() {
    const it = session && session.items[session.i];
    if (!it || it.q.type !== 'flash' || it.flipped) return;
    it.flipped = true;
    renderItem();
  }

  function selfAssess(ok) {
    const it = session.items[session.i];
    if (it.answered) return;
    finishItem(it, ok, false);
    next();
  }

  function next() {
    const it = session.items[session.i];
    if (it.q.type === 'case' && !it.answered) {
      if (!it.steps[it.step].answered) return;
      it.step++;
      renderItem();
      const steps = document.querySelectorAll('.quiz-step');
      if (steps.length) steps[steps.length - 1].scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    if (!it.answered) return;
    if (session.i < session.items.length - 1) {
      session.i++;
      renderItem();
      window.scrollTo(0, 0);
    } else {
      session.done = true;
      saveSession();
      renderResults();
    }
  }

  function exit() { go((session && session.back) || 'quiz'); }

  async function toNote() {
    const it = session.items[session.i];
    const quiz = await loadQuiz(it.quiz);
    api.loadNote(quiz.note, 'sec-' + it.q.sec);
  }

  function addWb() {
    const it = session.items[session.i];
    wbAdd(it.quiz, it.q.id);
    it.status = '已手動加入錯題本';
    renderItem();
  }

  function onKey(e) {
    const p = page();
    if (!session || !p || p.style.display === 'none' || screen !== 'play') return;
    const tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'textarea' || (tag === 'input' && e.target.type !== 'checkbox')) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target.closest && e.target.closest('button, a, summary') && (e.key === 'Enter' || e.key === ' ')) return; // the focused control handles it
    const it = session.items[session.i];
    if (it.q.type === 'flash') {
      if (e.key === ' ' && !it.flipped) { e.preventDefault(); flip(); }
      else if (it.flipped && (e.key === '1' || e.key === '2')) selfAssess(e.key === '1');
      return;
    }
    const st = curState();
    const n = it.q.type === 'single' ? it.q.options.length : it.q.steps[it.step].options.length;
    let k = -1;
    if (/^[1-9]$/.test(e.key)) k = Number(e.key) - 1;
    else if (/^[a-hA-H]$/.test(e.key)) k = LETTERS.indexOf(e.key.toUpperCase());
    if (k >= 0 && k < n && !st.answered) { pick(k); return; }
    if (e.key === 'Enter') {
      e.preventDefault();
      if (!st.answered) submit(e.shiftKey); else next();
    }
  }

  // ── results ──
  function renderResults() {
    const s = session;
    screen = 'results';
    const scored = s.items.filter(it => scorable(it.q)), flash = s.items.filter(it => it.q.type === 'flash');
    const fc = scored.filter(it => isFC(it.q)), right = l => l.filter(it => it.correct).length;
    const sure = scored.filter(it => !it.correct && !it.unsure);
    const wrong = s.items.filter(it => !it.correct && !sure.includes(it));
    const guessed = s.items.filter(it => it.correct && it.unsure);
    const redoN = sure.length + wrong.length + guessed.length;

    // Sections touched in this round, with their state now.
    const secs = [];
    for (const it of scored) {
      let r = secs.find(x => x.quiz === it.quiz && x.sec === it.q.sec);
      if (!r) secs.push(r = { quiz: it.quiz, sec: it.q.sec, ok: 0, n: 0, lv: levels(it.quiz).find(l => l.sec === it.q.sec) });
      r.n++; if (it.correct) r.ok++;
    }
    const lv = s.kind === 'sec' && levels(s.quizId).find(l => l.sec === s.sec);
    const nextLv = lv && (levels(s.quizId).find(l => l.sec > s.sec && !l.done) || levels(s.quizId).find(l => !l.done && l.sec !== s.sec));

    let h = '<div class="quiz-wrap">' + crumbs([quizLink, ...(s.quizId ? [`<a class="quiz-link" onclick="MNQuiz.go('quiz/${s.quizId}')">${esc(quizCache[s.quizId].title)}</a>`] : [])], wbLink());
    let title = s.kind === 'today' ? '今天的題目做完了' : '完成';
    if (lv) title = lv.done ? `「${lv.title}」已掌握` : `「${lv.title}」還差 ${lv.need - lv.ok} 題`;
    h += `<h1 class="quiz-h1">${esc(title)}</h1>`;
    if (!lv && s.kind !== 'today') h += `<p class="quiz-muted">${esc(s.title)}</p>`;
    if (scored.length) h += `<div class="quiz-score"><b>${right(scored)}</b> / ${scored.length} 答對${guessed.length ? `<span>其中 ${guessed.length} 題是猜的</span>` : ''}${fc.length && fc.length < scored.length ? `<span>考古題 ${right(fc)} / ${fc.length}</span>` : ''}</div>`;
    if (flash.length) h += `<p>翻卡：會 ${right(flash)} / ${flash.length}</p>`;
    if (lv) h += `<p>${progressHtml(levels(s.quizId))}</p>`;

    h += '<div class="quiz-modes">';
    if (redoN) h += `<button class="quiz-mode quiz-mode-main" onclick="MNQuiz.redo()"><b>重做這 ${redoN} 題</b><span>答錯和用猜的</span></button>`;
    if (nextLv) h += `<button class="quiz-mode${redoN ? '' : ' quiz-mode-main'}" onclick="MNQuiz.start('${s.quizId}','sec',${nextLv.sec})"><b>下一段</b><span>${esc(nextLv.title)}</span></button>`;
    if (s.kind === 'today') h += `<button class="quiz-mode${redoN ? '' : ' quiz-mode-main'}" onclick="MNQuiz.today()"><b>再來 ${DAILY} 題</b><span>重新配題</span></button>`;
    else h += '<button class="quiz-mode" onclick="MNQuiz.again()"><b>同一組再做一次</b><span>重新洗牌</span></button>';
    h += '</div>';

    const group = (name, items, cls) => {
      if (!items.length) return;
      h += `<h2 class="quiz-h2${cls || ''}">${name}（${items.length}）</h2><ul class="quiz-redo">`;
      for (const it of items) h += `<li>${esc(snippet(it.q))} <a class="quiz-link" href="#${quizCache[it.quiz].note}/sec-${it.q.sec}">讀「${esc(it.q.tag)}」</a></li>`;
      h += '</ul>';
    };
    group('很確定但答錯，先看這些', sure, ' bad');
    group('答錯', wrong);
    group('猜對的', guessed);
    if (!redoN) h += '<p>全部答對，而且沒有用猜的。</p>';

    if (!lv && secs.length) {
      h += '<h2 class="quiz-h2">各段落現在的狀況</h2><table class="note-table quiz-table"><thead><tr><th>段落</th><th>這次</th><th>掌握</th></tr></thead><tbody>';
      for (const r of secs) h += `<tr><td>${s.quizId ? '' : `<span class="quiz-muted">${esc(quizCache[r.quiz].title.split('：')[0])}</span><br>`}${esc(r.lv.title)}</td><td>${r.ok} / ${r.n}</td><td>${r.lv.done ? '已掌握' : `還差 ${r.lv.need - r.lv.ok} 題`}</td></tr>`;
      h += '</tbody></table>';
    }
    page().innerHTML = h + '</div>';
    window.scrollTo(0, 0);
  }

  function redo() {
    const list = session.items.filter(it => !it.correct || it.unsure).map(it => ({ quiz: it.quiz, q: it.q }));
    begin(shuffle(list), session.title, session.quizId, { kind: session.kind, sec: session.sec, back: session.back });
  }
  function again() {
    begin(shuffle(session.items.map(it => ({ quiz: it.quiz, q: it.q }))), session.title, session.quizId, { kind: session.kind, sec: session.sec, back: session.back });
  }

  function snippet(q) {
    const t = q.type === 'single' ? q.stem : q.type === 'case' ? `${q.title}：${q.stem}` : q.front;
    const plain = String(t).replace(/\*\*/g, '').replace(/\n/g, ' ');
    return plain.length > 70 ? plain.slice(0, 70) + '…' : plain;
  }

  // ── wrong book data ──
  function loadLocal() { try { wb = JSON.parse(localStorage.getItem(WB_KEY) || '{}'); } catch { wb = {}; } }
  function saveLocal() { try { localStorage.setItem(WB_KEY, JSON.stringify(wb)); } catch {} }
  const activeEntries = () => Object.values(wb).filter(e => !e.removed);
  const isActive = (quiz, qid) => { const e = wb[key(quiz, qid)]; return !!(e && !e.removed); };

  function blank(quiz, qid) {
    return { quiz_id: quiz, question_id: qid, wrong_count: 0, unsure_count: 0, streak: 0, removed: false, manual: false, note: '', due_at: iso(Date.now()), last_answered: null, updated_at: null };
  }

  // Returns a status line for the feedback panel.
  function wbRecord(quiz, qid, correct, unsure) {
    const k = key(quiz, qid), now = Date.now();
    let e = wb[k];
    const wasActive = !!(e && !e.removed);
    let status;
    if (!correct || unsure) {
      e = e || blank(quiz, qid);
      if (!correct) e.wrong_count++; else e.unsure_count++;
      e.streak = 0; e.removed = false; e.due_at = iso(now + DAY);
      status = wasActive ? '錯題本：連對歸零，明天再複習' : (correct ? '已放進錯題本（猜對），明天再複習' : '已加入錯題本，明天再複習');
    } else if (wasActive) {
      if (now >= Date.parse(e.due_at)) {
        e.streak++;
        if (e.streak >= 2) { e.removed = true; status = '連續答對 2 次，已移出錯題本 🎉'; }
        else { e.due_at = iso(now + 3 * DAY); status = '錯題本：連對 1 / 2，3 天後再複習一次'; }
      } else status = `錯題本：還沒到複習日（${fmtDate(e.due_at)}），這次不計入連對`;
    } else return '';
    e.last_answered = iso(now); e.updated_at = iso(now);
    wb[k] = e; saveLocal(); pushRemote(e);
    return status;
  }

  function wbAdd(quiz, qid) {
    const k = key(quiz, qid);
    const e = wb[k] || blank(quiz, qid);
    e.removed = false; e.manual = true; e.streak = 0; e.due_at = iso(Date.now()); e.updated_at = iso(Date.now());
    wb[k] = e; saveLocal(); pushRemote(e);
  }

  function wbRemove(k) {
    const e = wb[k]; if (!e) return;
    e.removed = true; e.updated_at = iso(Date.now());
    saveLocal(); pushRemote(e); renderWrongbook();
  }
  function wbRestore(k) { const e = wb[k]; if (!e) return; wbAdd(e.quiz_id, e.question_id); renderWrongbook(); }

  function wbNote(k, text) {
    const e = wb[k]; if (!e) return;
    e.note = text; e.updated_at = iso(Date.now());
    saveLocal(); pushRemote(e);
  }

  // ── Supabase sync ──
  async function ensureUser() {
    if (!api.user()) { await api.promptUserName(); await Promise.all([syncRemote(), syncHist()]); }
  }

  const COLS = ['quiz_id', 'question_id', 'wrong_count', 'unsure_count', 'streak', 'removed', 'manual', 'note', 'due_at', 'last_answered', 'updated_at'];

  async function syncRemote() {
    const sb = api.sb(), user = api.user();
    if (!sb || !user) { remote = 'off'; return; }
    try {
      const { data, error } = await sb.from('quiz_wrongbook').select('*').eq('user_name', user);
      if (error) throw error;
      remote = 'ok';
      const seen = new Set();
      for (const row of data || []) {
        const k = key(row.quiz_id, row.question_id);
        seen.add(k);
        const loc = wb[k];
        if (!loc || Date.parse(row.updated_at || 0) > Date.parse(loc.updated_at || 0)) {
          const e = {}; COLS.forEach(c => { e[c] = row[c]; }); wb[k] = e;
        } else if (Date.parse(loc.updated_at || 0) > Date.parse(row.updated_at || 0)) pushRemote(loc);
      }
      for (const [k, e] of Object.entries(wb)) if (!seen.has(k)) pushRemote(e);
      saveLocal();
    } catch (err) {
      remote = 'error';
      console.warn('quiz_wrongbook sync failed (錯題本先存本機):', err && err.message);
    }
  }

  function pushRemote(e) {
    const sb = api.sb(), user = api.user();
    if (!sb || !user || remote === 'error') return;
    const row = { user_name: user }; COLS.forEach(c => { row[c] = e[c]; });
    sb.from('quiz_wrongbook').upsert(row, { onConflict: 'user_name,quiz_id,question_id' })
      .then(({ error }) => { if (error) { remote = 'error'; console.warn('quiz_wrongbook upsert failed:', error.message); } });
  }

  function logAttempt(quiz, qid, correct, unsure) {
    const sb = api.sb(), user = api.user();
    if (!sb || !user || remote === 'error') return;
    sb.from('quiz_attempts').insert({ user_name: user, quiz_id: quiz, question_id: qid, correct, unsure })
      .then(({ error }) => { if (error) console.warn('quiz_attempts insert failed:', error.message); });
  }

  function cloudLine() {
    if (remote === 'ok') return `紀錄已同步到雲端（${esc(api.user())}）。`;
    if (remote === 'error') return '目前連不上雲端，紀錄先存在這台裝置的瀏覽器。';
    return '開始作答時會詢問名字，用來同步紀錄。';
  }
  function wbSummaryLine() {
    const a = activeEntries(), now = Date.now();
    const due = a.filter(e => Date.parse(e.due_at) <= now).length;
    return `錯題本：${a.length} 題（今天到期 ${due} 題）。${cloudLine()}`;
  }

  // ── wrong book page ──
  let wbFilter = { quiz: '', spec: '', dueOnly: false };

  function specOfNote(noteId) {
    const idx = api.notesIndex() || {};
    for (const cat of ['specialties', 'physicalExam', 'zhaoAnatomy'])
      for (const g of idx[cat] || []) if ((g.diseases || []).some(d => d.id === noteId)) return g.name;
    return '其他';
  }

  async function renderWrongbook() {
    setHash('wrongbook');
    screen = 'wrongbook';
    const all = Object.entries(wb);
    const quizIds = [...new Set(all.map(([, e]) => e.quiz_id))];
    await Promise.all(quizIds.map(id => loadQuiz(id).catch(() => {})));
    if (api.currentHash() !== 'wrongbook') return;
    const qOf = e => { const qz = quizCache[e.quiz_id]; return qz && qz.questions.find(q => q.id === e.question_id); };
    const specOf = e => { const qz = quizCache[e.quiz_id]; return qz ? specOfNote(qz.note) : '其他'; };
    const now = Date.now();
    const active = all.filter(([, e]) => !e.removed && qOf(e));
    const specs = [...new Set(active.map(([, e]) => specOf(e)))];
    let list = active.filter(([, e]) =>
      (!wbFilter.quiz || e.quiz_id === wbFilter.quiz) && (!wbFilter.spec || specOf(e) === wbFilter.spec) &&
      (!wbFilter.dueOnly || Date.parse(e.due_at) <= now));
    list.sort((a, b) => (sureWrong(b[0]) - sureWrong(a[0])) || (b[1].wrong_count - a[1].wrong_count) || (Date.parse(a[1].due_at) - Date.parse(b[1].due_at)));
    const due = list.filter(([, e]) => Date.parse(e.due_at) <= now);
    const mastered = all.filter(([, e]) => e.removed && qOf(e));

    let h = '<div class="quiz-wrap">' + crumbs([quizLink, '錯題本']) + '<h1 class="quiz-h1">錯題本</h1>';
    h += `<p class="quiz-muted">${wbSummaryLine()}${remote === 'off' ? ' <a class="quiz-link" onclick="MNQuiz.login()">輸入名字</a>' : ''}</p>`;
    h += '<p class="quiz-muted quiz-small">答錯或用猜的都會進錯題本，1 天後複習；到期後答對一次，3 天後再複習；再答對就移出。期間答錯就重來。「很確定但答錯」的排最前面。</p>';
    h += '<div class="quiz-filters">';
    h += `<select onchange="MNQuiz.filter('quiz',this.value)"><option value="">全部主題</option>${quizIds.map(id => `<option value="${id}" ${wbFilter.quiz === id ? 'selected' : ''}>${esc((quizCache[id] || {}).title || id)}</option>`).join('')}</select>`;
    h += `<select onchange="MNQuiz.filter('spec',this.value)"><option value="">全部科別</option>${specs.map(s => `<option ${wbFilter.spec === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select>`;
    h += `<label><input type="checkbox" ${wbFilter.dueOnly ? 'checked' : ''} onchange="MNQuiz.filter('dueOnly',this.checked)"> 只看今天到期</label>`;
    h += '</div><div class="quiz-modes">';
    h += `<button class="quiz-mode quiz-mode-main" ${due.length ? '' : 'disabled'} onclick="MNQuiz.practice(true)"><b>複習今天到期的 ${due.length} 題</b><span>到期後答對才算連對</span></button>`;
    h += `<button class="quiz-mode" ${list.length ? '' : 'disabled'} onclick="MNQuiz.practice(false)"><b>練習下面全部 ${list.length} 題</b><span>未到期的答對不計入連對</span></button>`;
    h += '</div>';
    if (!list.length) h += '<p class="quiz-muted" style="padding:1rem 0;">目前沒有符合條件的錯題。</p>';
    for (const [k, e] of list) {
      const q = qOf(e), qz = quizCache[e.quiz_id];
      const isDue = Date.parse(e.due_at) <= now;
      h += `<div class="wb-card"><div class="quiz-meta"><span class="quiz-tag">${esc(q.tag)}</span><span class="quiz-src${isFC(q) ? ' fc' : ''}">${esc(q.source)}</span><span class="quiz-muted">${esc(qz.title)}</span>${sureWrong(k) ? '<span class="quiz-sure-tag">很確定但答錯</span>' : ''}</div>`;
      h += `<div class="wb-stem">${esc(snippet(q))}</div>`;
      h += `<div class="quiz-muted quiz-small">錯 ${e.wrong_count} 次${e.unsure_count ? `・猜對 ${e.unsure_count} 次` : ''}${e.manual ? '・手動加入' : ''}・連對 ${e.streak} / 2・下次複習 ${fmtDate(e.due_at)}${isDue ? ' <b class="wb-due">到期</b>' : ''}${e.last_answered ? `・上次作答 ${fmtDate(e.last_answered)}` : ''}</div>`;
      h += `<textarea class="wb-note" placeholder="我的筆記（為什麼錯、要記住什麼）" onchange="MNQuiz.note('${k}',this.value)">${esc(e.note || '')}</textarea>`;
      h += `<div class="wb-btns"><a class="quiz-link" onclick="MNQuiz.practiceOne('${k}')">▶ 練習這題</a><a class="quiz-link" onclick="loadNote('${qz.note}','sec-${q.sec}')">📖 筆記段落</a><a class="quiz-link wb-rm" onclick="MNQuiz.remove('${k}')">移除</a></div></div>`;
    }
    if (mastered.length) {
      h += `<details class="quiz-details"><summary>已移出（${mastered.length} 題）</summary>`;
      for (const [k, e] of mastered) h += `<div class="wb-mastered">${esc(snippet(qOf(e)))} <a class="quiz-link" onclick="MNQuiz.restore('${k}')">加回</a></div>`;
      h += '</details>';
    }
    h += '</div>';
    page().innerHTML = h;
    wbList = list;
  }
  let wbList = [];

  function practice(dueOnly) {
    const now = Date.now();
    const items = wbList.filter(([, e]) => !dueOnly || Date.parse(e.due_at) <= now)
      .map(([, e]) => ({ quiz: e.quiz_id, q: quizCache[e.quiz_id].questions.find(q => q.id === e.question_id) }));
    begin(shuffle(items), dueOnly ? '錯題本｜今天到期' : '錯題本｜全部練習', null);
  }
  function practiceOne(k) {
    const e = wb[k];
    begin([{ quiz: e.quiz_id, q: quizCache[e.quiz_id].questions.find(q => q.id === e.question_id) }], '錯題本｜單題練習', null);
  }

  window.MNQuiz = {
    init, route, hide, noteButton,
    start, resume, pick, submit, next, exit, flip, toNote, addWb, redo, again,
    self: selfAssess, go, today: startToday,
    scope(v) { try { localStorage.setItem(SCOPE_KEY, v); } catch {} renderList(); },
    dept(name) { const y = window.scrollY; api.showDept(name); renderList(); window.scrollTo(0, y); },
    filter(k, v) { wbFilter[k] = v; renderWrongbook(); },
    practice, practiceOne, remove: wbRemove, restore: wbRestore, note: wbNote,
    async login() { await ensureUser(); renderWrongbook(); },
  };
})();
