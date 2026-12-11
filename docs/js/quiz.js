// 讀後小測驗 + 錯題本
// Quiz data: quizzes/index.json + quizzes/<id>.json. Wrong book: localStorage (always) + Supabase quiz_wrongbook (when the table exists).
(function() {
  'use strict';

  let api = null;            // helpers handed over by app.js
  let quizIndex = { quizzes: [] };
  const quizCache = {};
  let session = null;        // current quiz session (kept in memory so 「回到筆記」 can resume)
  let wb = {};               // wrong book, key = quizId|questionId
  let remote = 'off';        // off | ok | error
  const WB_KEY = 'mn-wrongbook-v1';
  const DAY = 864e5;
  const LETTERS = 'ABCDEFGH';

  // ── setup ──
  async function init(a) {
    api = a;
    try {
      const r = await fetch('quizzes/index.json', { cache: 'no-cache' });
      if (r.ok) quizIndex = await r.json();
    } catch {}
    loadLocal();
    syncRemote();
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
    if (location.hash.slice(1) !== h) location.hash = h;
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
    const qz = quizIndex.quizzes.find(x => x.note === noteId);
    if (!qz) return '';
    const c = qz.counts || {};
    const n = activeEntries().filter(e => e.quiz_id === qz.id).length;
    return `<div class="quiz-entry"><button class="quiz-btn" onclick="location.hash='quiz/${qz.id}'">📝 讀後小測驗</button>` +
      `<span class="quiz-muted">考古題 ${c.fc || 0}・自編 ${(c.single || 0) - (c.fc || 0)}・題組 ${c.case || 0}・翻卡 ${c.flash || 0}</span>` +
      `<a class="quiz-link" onclick="location.hash='wrongbook'">❌ 錯題本${n ? `（本主題 ${n} 題）` : ''}</a></div>`;
  }

  // ── list of quizzes ──
  function renderList() {
    setHash('quiz');
    let h = '<div class="quiz-wrap"><h1 class="quiz-h1">📝 讀後小測驗</h1>';
    h += `<p class="quiz-muted">${wbSummaryLine()}</p><div class="quiz-cards">`;
    for (const qz of quizIndex.quizzes) {
      const c = qz.counts || {};
      const n = activeEntries().filter(e => e.quiz_id === qz.id).length;
      h += `<div class="quiz-card" onclick="location.hash='quiz/${qz.id}'"><h3>${esc(qz.title)}</h3>` +
        `<span class="quiz-muted">考古題 ${c.fc || 0}・自編 ${(c.single || 0) - (c.fc || 0)}・題組 ${c.case || 0}・翻卡 ${c.flash || 0}${n ? `・錯題 ${n}` : ''}</span></div>`;
    }
    if (!quizIndex.quizzes.length) h += '<p class="quiz-muted">尚無測驗</p>';
    h += '</div></div>';
    page().innerHTML = h;
  }

  // ── start screen ──
  async function renderStart(id) {
    setHash('quiz/' + id);
    const quiz = await loadQuiz(id);
    const Q = quiz.questions;
    const singles = Q.filter(q => q.type === 'single');
    const fc = singles.filter(isFC);
    const cases = Q.filter(q => q.type === 'case');
    const flash = Q.filter(q => q.type === 'flash');
    const wrong = activeEntries().filter(e => e.quiz_id === id);
    const resume = session && session.quizId === id && !session.done;
    let h = '<div class="quiz-wrap">';
    h += `<div class="quiz-top"><a class="quiz-link" onclick="loadNote('${quiz.note}')">← 回到筆記</a><a class="quiz-link" onclick="location.hash='wrongbook'">❌ 錯題本</a></div>`;
    h += `<h1 class="quiz-h1">📝 ${esc(quiz.title)}</h1>`;
    h += `<p class="quiz-muted">考古題保留原文、只打亂選項；自編題標「自編」。每題作答後立即顯示詳解，答錯或勾「不確定」的題目會進錯題本。</p>`;
    if (resume) h += `<button class="quiz-mode quiz-mode-main" onclick="MNQuiz.resume()">▶ 繼續剛才的進度（第 ${session.i + 1} / ${session.items.length} 題）</button>`;
    h += '<div class="quiz-modes">';
    h += mode('all', '全部題目', `單選 ${singles.length} 題＋題組 ${cases.length} 組，順序隨機`);
    h += mode('quick', '快速 15 題', '隨機 15 題，至少一半是考古題');
    h += mode('fc', '只做考古題', `FC ${fc.length} 題`);
    h += mode('flash', '翻卡必背', `${flash.length} 張，自評會／不會`);
    h += mode('wrong', '本主題錯題重做', wrong.length ? `${wrong.length} 題` : '目前沒有錯題', !wrong.length);
    h += '</div>';
    h += `<p class="quiz-muted quiz-small">快捷鍵：1–5 或 A–E 選答案、Enter 確認／下一題、空白鍵翻卡。${cloudLine()}</p>`;
    h += '</div>';
    page().innerHTML = h;
    function mode(key, label, sub, disabled) {
      return `<button class="quiz-mode" ${disabled ? 'disabled' : ''} onclick="MNQuiz.start('${id}','${key}')"><b>${label}</b><span>${sub}</span></button>`;
    }
  }

  async function start(id, modeKey) {
    await ensureUser();
    const quiz = await loadQuiz(id);
    const Q = quiz.questions;
    let qs;
    if (modeKey === 'all') qs = shuffle(Q.filter(scorable));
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
    const titles = { all: '全部題目', quick: '快速 15 題', fc: '只做考古題', flash: '翻卡必背', wrong: '錯題重做' };
    begin(qs.map(q => ({ quiz: id, q })), `${quiz.title}｜${titles[modeKey]}`, id);
  }

  function begin(list, title, quizId) {
    if (!list.length) return;
    session = {
      title, quizId, i: 0, done: false,
      items: list.map(({ quiz, q }) => ({
        quiz, q, answered: false, chosen: null, unsure: false, correct: null, status: '',
        perm: q.type === 'single' ? shuffle(range(q.options.length)) : null,
        step: 0, steps: q.type === 'case' ? q.steps.map(s => ({ perm: shuffle(range(s.options.length)), chosen: null, answered: false, correct: null, unsure: false })) : null,
        flipped: false,
      })),
    };
    renderItem();
  }

  function resume() { if (session) renderItem(); }

  // ── one question ──
  function renderItem() {
    const s = session, it = s.items[s.i], q = it.q;
    const pct = Math.round(s.i / s.items.length * 100);
    let h = '<div class="quiz-wrap">';
    h += `<div class="quiz-top"><span class="quiz-muted">${esc(s.title)}</span><a class="quiz-link" onclick="MNQuiz.exit()">✕ 離開（保留進度）</a></div>`;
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

  function optionsHtml(opts, perm, st, why, answer, idPrefix, optImg) {
    let h = '<div class="quiz-opts">';
    perm.forEach((orig, k) => {
      let cls = 'quiz-opt';
      if (st.answered) {
        if (orig === answer) cls += ' correct';
        else if (k === st.chosen) cls += ' wrong';
        else cls += ' dim';
      } else if (k === st.chosen) cls += ' selected';
      h += `<button class="${cls}" ${st.answered ? 'disabled' : ''} onclick="MNQuiz.pick(${k})"><span class="quiz-letter">${LETTERS[k]}</span><span class="quiz-otext">${md(opts[orig])}`;
      if (optImg && optImg[orig]) h += `<img class="quiz-optimg" src="${esc(optImg[orig])}" alt="選項 ${LETTERS[k]} 附圖" loading="lazy"><a class="quiz-link quiz-small" href="${esc(optImg[orig])}" target="_blank" rel="noopener" onclick="event.stopPropagation()">🔍 放大</a>`;
      if (st.answered && why) h += `<span class="quiz-why">${md(why[orig])}</span>`;
      h += '</span></button>';
    });
    h += '</div>';
    if (!st.answered) {
      h += `<div class="quiz-actions"><label class="quiz-unsure"><input type="checkbox" id="${idPrefix}Unsure" ${st.unsure ? 'checked' : ''} onchange="MNQuiz.unsure(this.checked)"> 🤔 不確定／猜的（答對也會放進錯題本）</label>`;
      h += `<button class="quiz-btn" id="qSubmit" ${st.chosen === null ? 'disabled' : ''} onclick="MNQuiz.submit()">確認答案</button></div>`;
    }
    return h;
  }

  function verdictHtml(st, perm, answer) {
    const right = LETTERS[perm.indexOf(answer)];
    if (st.correct && !st.unsure) return '<div class="quiz-verdict ok">✅ 答對了</div>';
    if (st.correct) return '<div class="quiz-verdict unsure">✅ 答對，但你標了「不確定」→ 已放進錯題本</div>';
    return `<div class="quiz-verdict bad">❌ 答錯了，正解是 ${right}</div>`;
  }

  function feedbackTail(it, q, explain, ref, last, nextLabel) {
    let h = `<div class="quiz-explain"><b>詳解</b>　${md(explain)}`;
    if (ref) h += `<div class="quiz-ref">出處：${esc(ref)}</div>`;
    h += '</div>';
    if (last) {
      const inWb = isActive(it.quiz, q.id);
      h += '<div class="quiz-after">';
      if (it.status) h += `<span class="quiz-status">${esc(it.status)}</span>`;
      h += `<a class="quiz-link" onclick="MNQuiz.toNote()">📖 回到筆記：${esc(q.tag)}</a>`;
      h += inWb ? '<span class="quiz-muted">已在錯題本</span>' : `<a class="quiz-link" onclick="MNQuiz.addWb()">＋ 加入錯題本</a>`;
      h += '</div>';
    }
    h += `<div class="quiz-actions"><span></span><button class="quiz-btn" id="qNext" onclick="MNQuiz.next()">${nextLabel}</button></div>`;
    return h;
  }

  function singleHtml(it) {
    const q = it.q;
    let h = `<div class="quiz-stem">${md(q.stem)}</div>` + imgHtml(q.img);
    h += optionsHtml(q.options, it.perm, it, q.why, q.answer, 'q', q.optImg);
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
        h += `<details class="quiz-details"><summary>看這一問的詳解</summary>${optionsHtml(sp.options, st.perm, st, sp.why, sp.answer, 's')}<div class="quiz-explain">${md(sp.explain)}</div></details>`;
      } else {
        h += optionsHtml(sp.options, st.perm, st, sp.why, sp.answer, 's');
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
    if (it.flipped && !it.answered) {
      h += '<div class="quiz-actions quiz-flash-btns"><button class="quiz-btn ok" onclick="MNQuiz.self(true)">✅ 會（1）</button><button class="quiz-btn bad" onclick="MNQuiz.self(false)">❌ 不會（2）</button></div>';
    }
    if (it.answered) {
      h += '<div class="quiz-after">';
      if (it.status) h += `<span class="quiz-status">${esc(it.status)}</span>`;
      h += `<a class="quiz-link" onclick="MNQuiz.toNote()">📖 回到筆記：${esc(q.tag)}</a></div>`;
      h += `<div class="quiz-actions"><span></span><button class="quiz-btn" id="qNext" onclick="MNQuiz.next()">${nextText()}</button></div>`;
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

  function setUnsure(v) { if (session) curState().unsure = v; }

  function submit() {
    const it = session.items[session.i], q = it.q, st = curState();
    if (st.answered || st.chosen === null) return;
    const box = document.querySelector('.quiz-unsure input');
    if (box) st.unsure = box.checked;
    st.answered = true;
    if (q.type === 'single') {
      st.correct = it.perm[st.chosen] === q.answer;
      finishItem(it, st.correct, st.unsure);
    } else {
      const sp = q.steps[it.step];
      st.correct = st.perm[st.chosen] === sp.answer;
      if (it.step === q.steps.length - 1) {
        const allOk = it.steps.every(x => x.correct);
        const anyUnsure = it.steps.some(x => x.unsure);
        finishItem(it, allOk, anyUnsure);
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
    renderItem();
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
      renderResults();
    }
  }

  function exit() {
    if (session && session.quizId) location.hash = 'quiz/' + session.quizId;
    else location.hash = 'wrongbook';
  }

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
    if (!session || !p || p.style.display === 'none' || !p.querySelector('.quiz-meta')) return;
    const tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'textarea' || (tag === 'input' && e.target.type !== 'checkbox')) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const it = session.items[session.i];
    if (it.q.type === 'flash') {
      if (e.key === ' ' && !it.flipped) { e.preventDefault(); flip(); }
      else if (it.flipped && !it.answered && (e.key === '1' || e.key === '2')) selfAssess(e.key === '1');
      else if (e.key === 'Enter' && it.answered) { e.preventDefault(); next(); }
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
      if (!st.answered) submit(); else next();
    }
  }

  // ── results ──
  function renderResults() {
    const s = session;
    const scored = s.items.filter(it => scorable(it.q));
    const flash = s.items.filter(it => it.q.type === 'flash');
    const ok = scored.filter(it => it.correct).length;
    const pct = scored.length ? Math.round(ok / scored.length * 100) : 0;
    const bySec = {};
    for (const it of scored) {
      const t = it.q.tag;
      bySec[t] = bySec[t] || { ok: 0, n: 0, fc: 0, fcOk: 0 };
      bySec[t].n++; if (it.correct) bySec[t].ok++;
      if (isFC(it.q)) { bySec[t].fc++; if (it.correct) bySec[t].fcOk++; }
    }
    const redo = s.items.filter(it => !it.correct || it.unsure);
    let h = '<div class="quiz-wrap">';
    h += `<div class="quiz-top"><span class="quiz-muted">${esc(s.title)}</span>${s.quizId ? `<a class="quiz-link" onclick="location.hash='quiz/${s.quizId}'">← 測驗首頁</a>` : ''}</div>`;
    h += '<h1 class="quiz-h1">📊 結果</h1>';
    if (scored.length) h += `<div class="quiz-score"><b>${ok}</b> / ${scored.length}　<span>${pct}%</span></div>`;
    if (flash.length) h += `<p>翻卡：會 ${flash.filter(i => i.correct).length} / ${flash.length}</p>`;
    if (scored.length) {
      h += '<table class="note-table quiz-table"><thead><tr><th>段落</th><th>答對</th><th>正確率</th><th>考古題</th></tr></thead><tbody>';
      for (const [t, v] of Object.entries(bySec)) {
        const p = Math.round(v.ok / v.n * 100);
        h += `<tr><td>${esc(t)}</td><td>${v.ok} / ${v.n}</td><td><span class="quiz-bar"><span style="width:${p}%"></span></span> ${p}%</td><td>${v.fc ? `${v.fcOk} / ${v.fc}` : '—'}</td></tr>`;
      }
      h += '</tbody></table>';
    }
    if (redo.length) {
      h += `<h3>這次答錯或不確定（${redo.length}）</h3><ul class="quiz-redo">`;
      for (const it of redo) h += `<li>${it.correct ? '🤔' : '❌'} <span class="quiz-tag">${esc(it.q.tag)}</span> ${esc(snippet(it.q))}</li>`;
      h += '</ul>';
    } else h += '<p>全部答對，而且沒有猜的 👍</p>';
    h += '<div class="quiz-modes">';
    if (redo.length) h += '<button class="quiz-mode quiz-mode-main" onclick="MNQuiz.redo()"><b>只重做錯題</b><span>這次答錯或不確定的題目</span></button>';
    h += '<button class="quiz-mode" onclick="MNQuiz.again()"><b>同一組再做一次</b><span>重新洗牌</span></button>';
    h += `<button class="quiz-mode" onclick="location.hash='wrongbook'"><b>去錯題本</b><span>${activeEntries().length} 題待複習</span></button>`;
    h += '</div></div>';
    page().innerHTML = h;
    window.scrollTo(0, 0);
  }

  function redo() {
    const list = session.items.filter(it => !it.correct || it.unsure).map(it => ({ quiz: it.quiz, q: it.q }));
    begin(shuffle(list), session.title.replace(/｜.*$/, '') + '｜只重做錯題', session.quizId);
  }
  function again() {
    begin(shuffle(session.items.map(it => ({ quiz: it.quiz, q: it.q }))), session.title, session.quizId);
  }

  function snippet(q) {
    const t = q.type === 'single' ? q.stem : q.type === 'case' ? `${q.title}：${q.stem}` : q.front;
    const plain = String(t).replace(/\*\*/g, '').replace(/\n/g, ' ');
    return plain.length > 70 ? plain.slice(0, 70) + '…' : plain;
  }

  // ── wrong book data ──
  function loadLocal() { try { wb = JSON.parse(localStorage.getItem(WB_KEY) || '{}'); } catch { wb = {}; } }
  function saveLocal() { try { localStorage.setItem(WB_KEY, JSON.stringify(wb)); } catch {} }
  const key = (quiz, qid) => quiz + '|' + qid;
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
    if (!api.user()) { await api.promptUserName(); await syncRemote(); }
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
    if (remote === 'ok') return `錯題本已同步雲端（${esc(api.user())}）。`;
    if (remote === 'error') return '⚠️ 雲端錯題表尚未建立或連不上，錯題先存在這台裝置的瀏覽器。';
    return '尚未輸入名字：開始作答時會詢問，用來同步錯題本。';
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
    const all = Object.entries(wb);
    const quizIds = [...new Set(all.map(([, e]) => e.quiz_id))];
    for (const id of quizIds) { try { await loadQuiz(id); } catch {} }
    const qOf = e => { const qz = quizCache[e.quiz_id]; return qz && qz.questions.find(q => q.id === e.question_id); };
    const specOf = e => { const qz = quizCache[e.quiz_id]; return qz ? specOfNote(qz.note) : '其他'; };
    const now = Date.now();
    const active = all.filter(([, e]) => !e.removed && qOf(e));
    const specs = [...new Set(active.map(([, e]) => specOf(e)))];
    let list = active.filter(([, e]) =>
      (!wbFilter.quiz || e.quiz_id === wbFilter.quiz) && (!wbFilter.spec || specOf(e) === wbFilter.spec) &&
      (!wbFilter.dueOnly || Date.parse(e.due_at) <= now));
    list.sort((a, b) => (b[1].wrong_count - a[1].wrong_count) || (Date.parse(a[1].due_at) - Date.parse(b[1].due_at)));
    const due = list.filter(([, e]) => Date.parse(e.due_at) <= now);
    const mastered = all.filter(([, e]) => e.removed && qOf(e));

    let h = '<div class="quiz-wrap"><h1 class="quiz-h1">❌ 錯題本</h1>';
    h += `<p class="quiz-muted">${wbSummaryLine()}${remote === 'off' ? ' <a class="quiz-link" onclick="MNQuiz.login()">輸入名字</a>' : ''}</p>`;
    h += '<p class="quiz-muted quiz-small">規則：答錯或勾「不確定」→ 進錯題本，1 天後複習；到期後答對 1 次 → 3 天後再複習；再答對 → 移出。期間答錯就重來。最常錯的排最前面。</p>';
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
      h += `<div class="wb-card"><div class="quiz-meta"><span class="quiz-tag">${esc(q.tag)}</span><span class="quiz-src${isFC(q) ? ' fc' : ''}">${esc(q.source)}</span><span class="quiz-muted">${esc(qz.title)}</span></div>`;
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
    unsure: setUnsure, self: selfAssess,
    filter(k, v) { wbFilter[k] = v; renderWrongbook(); },
    practice, practiceOne, remove: wbRemove, restore: wbRestore, note: wbNote,
    async login() { await ensureUser(); renderWrongbook(); },
  };
})();
