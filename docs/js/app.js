(function() {
  'use strict';

  let notesIndex = null;
  let currentNote = null;
  let supabaseClient = null;
  let userName = '';
  let tocScrollHandler = null;
  let tocData = {};      // docs/search/toc.json: { note id: [[section title, [h3, ...]], ...] }
  let depts = [];        // [{ name, items }] in display order; items = notes and { heading } labels
  let navDept = '';      // department listed in the sidebar
  let glossary = {};     // docs/glossary.json: { department: { terms, notes, patterns } }
  const IMAGE_BUCKET = 'note-images';

  const SUPABASE_URL = 'https://firvfvkadexbdrsfuzpk.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_VGm4obXnBc10xM6vsUUb4w_78Df8Qxt';

  async function init() {
    if (SUPABASE_URL && SUPABASE_KEY && window.supabase) {
      supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
    }
    loadUserName();
    try {
      // GitHub Pages sends max-age=600; revalidate so note updates show immediately.
      const resp = await fetch('notes/index.json', { cache: 'no-cache' });
      if (resp.ok) notesIndex = await resp.json();
      else notesIndex = { specialties: [] };
    } catch { notesIndex = { specialties: [] }; }
    try {
      const resp = await fetch('search/toc.json', { cache: 'no-cache' });
      if (resp.ok) tocData = await resp.json();
    } catch {}
    // Clicks on abbreviations simply do nothing until this has arrived.
    fetch('glossary.json', { cache: 'no-cache' }).then(r => (r.ok ? r.json() : {})).then(g => { glossary = g; }).catch(() => {});
    depts = buildDepts();
    if (window.MNQuiz) {
      await window.MNQuiz.init({
        sb: () => supabaseClient, user: () => userName, promptUserName, esc, renderInline,
        notesIndex: () => notesIndex, loadNote: (id, jumpTo) => window.loadNote(id, jumpTo),
        setRoute: h => { lastRoute = h; setView('quiz'); },
        depts: () => depts, curDept: () => navDept, showDept, toc: () => tocData, splitName, currentHash,
      });
    }
    if (window.MNSearch) {
      window.MNSearch.init({
        esc, toc: () => tocData, loadNote: (...a) => window.loadNote(...a),
        notes: () => {
          const seen = new Set(), out = [];
          for (const d of depts) for (const n of d.items)
            if (n.id && !seen.has(n.id)) { seen.add(n.id); out.push({ id: n.id, name: n.name, dept: d.name }); }
          return out;
        },
      });
    }
    buildSidebar();
    setupRouting();
    setupMobileMenu();
    setupHighlightToolbar();
    setupImageDrag();
    setupAnnotations();
    setupAbbrHover();
  }

  // ── User identity ──
  function loadUserName() {
    try { userName = localStorage.getItem('mn-username') || ''; } catch {}
  }

  function promptUserName() {
    return new Promise(resolve => {
      if (userName) { resolve(userName); return; }
      const overlay = document.createElement('div');
      overlay.className = 'user-prompt-overlay';
      overlay.innerHTML = `<div class="user-prompt-box">
        <h2>Welcome!</h2>
        <p>Enter your name for shared highlights and notes</p>
        <input type="text" id="userNameInput" placeholder="Your name" maxlength="20">
        <br><button id="userNameBtn">Start</button>
      </div>`;
      document.body.appendChild(overlay);
      const input = document.getElementById('userNameInput');
      const btn = document.getElementById('userNameBtn');
      input.focus();
      function submit() {
        const name = input.value.trim() || 'Anonymous';
        userName = name;
        try { localStorage.setItem('mn-username', name); } catch {}
        overlay.remove();
        resolve(name);
      }
      btn.addEventListener('click', submit);
      input.addEventListener('keydown', e => { if (e.key === 'Enter') submit(); });
    });
  }

  // ── Departments, sidebar & home page ──
  // Each specialty is one department; all physical-exam groups together are one department.
  const CATEGORIES = [
    { key: 'specialties' },
    { key: 'physicalExam', merge: '理學檢查' },
  ];

  function buildDepts() {
    const out = [];
    for (const cat of CATEGORIES) {
      const groups = notesIndex[cat.key] || [];
      if (!cat.merge) { for (const g of groups) out.push({ name: g.name, items: g.diseases }); continue; }
      const items = [];
      for (const g of groups) {
        if (g.name !== cat.merge) items.push({ heading: g.name });
        items.push(...g.diseases);
      }
      if (items.length) out.push({ name: cat.merge, items });
    }
    return out;
  }

  const getDept = name => depts.find(d => d.name === name);
  const deptHas = (d, id) => !!d && d.items.some(n => n.id === id);
  const countNotes = d => d.items.filter(n => n.id).length;

  // 「Hypertension (一)：定義…」→ series label, title and detail, so lists can be scanned by title.
  function splitName(name) {
    let label = '', rest = name.replace(/^On Call:\s*/, '');
    const m = rest.match(/^(.*?\([一二三四五六七八九十]+\))\s*：?\s*(.+)$/);
    if (m) { label = m[1]; rest = m[2]; }
    // 「Thrombosis (血栓：易栓症…)」: the detail is inside the brackets.
    const b = rest.match(/^([^：（]*?\([^：()]+)：(.+)\)$/);
    if (b) return { label, title: b[1] + ')', detail: b[2] };
    const i = rest.search(/：|——|（(?![一二三四五六七八九十]）)/);
    if (i < 1) return { label, title: rest, detail: '' };
    let detail = rest.slice(i).replace(/^(：|——|（)/, '');
    if (rest[i] === '（') detail = detail.replace(/）$/, '');
    return { label, title: rest.slice(0, i), detail };
  }

  // 「…　★ 5 題」→ the star count is shown smaller.
  function secTitleHtml(title) {
    const m = title.match(/^(.*?)\s*(★.*)$/);
    return m ? `${esc(m[1])} <span class="sec-star">${esc(m[2])}</span>` : esc(title);
  }

  function setView(v) {
    hidePop();   // unsaved text stays in the draft
    document.body.dataset.view = v;
    document.body.classList.remove('toc-open');
    document.getElementById('sidebar').classList.remove('open');
  }

  function buildSidebar() {
    let html = '<div class="nav-tools"><button type="button" class="nav-search" onclick="MNSearch.open()">搜尋<kbd>Ctrl K</kbd></button></div>';
    if (window.MNQuiz)
      html += '<div class="nav-tools"><a class="nav-tool" href="#quiz">📝 讀後小測驗</a><a class="nav-tool" href="#wrongbook">❌ 錯題本</a></div>';
    html += '<div class="nav-dept"><select id="navDept" aria-label="選擇科別">' +
      depts.map(d => `<option value="${escAttr(d.name)}">${esc(d.name)}（${countNotes(d)}）</option>`).join('') +
      '</select></div><div id="navList"></div>';
    document.getElementById('navContent').innerHTML = html;
    document.getElementById('navDept').addEventListener('change', e => showDept(e.target.value));
    let saved = '';
    try { saved = localStorage.getItem('mn-dept') || ''; } catch {}
    if (depts.length) showDept(getDept(saved) ? saved : depts[0].name);
  }

  // List one department in the sidebar and remember it for the home page.
  function showDept(name) {
    const d = getDept(name);
    if (!d) return;
    navDept = name;
    try { localStorage.setItem('mn-dept', name); } catch {}
    document.getElementById('navDept').value = name;
    document.getElementById('navList').innerHTML = d.items.map(n => {
      if (n.heading) return `<div class="nav-subgroup">${esc(n.heading)}</div>`;
      const p = splitName(n.name);
      return `<a class="nav-disease" data-id="${n.id}" href="#${n.id}" title="${escAttr(n.name)}">` +
        `${p.label ? `<span class="nav-label">${esc(p.label)}</span> ` : ''}${esc(p.title)}</a>`;
    }).join('');
    markActiveNote();
  }

  function markActiveNote() {
    document.querySelectorAll('.nav-disease').forEach(el => {
      const on = document.body.dataset.view === 'note' && el.dataset.id === shownNote;
      el.classList.toggle('active', on);
      if (on) el.scrollIntoView({ block: 'nearest' });
    });
  }

  function showHome(name) {
    const d = getDept(name) || getDept(navDept) || depts[0];
    const page = document.getElementById('welcomePage');
    if (window.MNQuiz) window.MNQuiz.hide();
    document.getElementById('notePage').style.display = 'none';
    page.style.display = 'block';
    setView('home');
    if (!d) { page.innerHTML = '<p class="home-empty">目錄載入失敗，請重新整理頁面。</p>'; return; }
    showDept(d.name);

    let html = '<div class="home-top"><h1>Medical Notes</h1>';
    if (window.MNQuiz) html += '<div class="home-links"><a href="#quiz">📝 讀後小測驗</a><a href="#wrongbook">❌ 錯題本</a></div>';
    html += '</div><button type="button" class="home-search" onclick="MNSearch.open()"><span>搜尋疾病、段落或內文</span><kbd>Ctrl K</kbd></button>';
    html += '<nav class="home-tabs" aria-label="科別">' + depts.map(x =>
      `<a href="#dept/${encodeURIComponent(x.name)}"${x === d ? ' class="active" aria-current="page"' : ''}>${esc(x.name)}<span>${countNotes(x)}</span></a>`).join('') + '</nav>';

    const groups = [];
    for (const n of d.items) {
      if (n.heading || !groups.length) groups.push({ heading: n.heading || '', notes: [] });
      if (n.id) groups[groups.length - 1].notes.push(n);
    }
    html += '<div class="home-groups">' + groups.map(g =>
      `<section class="home-group"><h2>${esc(g.heading)}</h2><div class="home-notes">${g.notes.map(homeNoteHtml).join('')}</div></section>`).join('') + '</div>';
    page.innerHTML = html;
    window.scrollTo(0, 0);
  }

  function homeNoteHtml(n) {
    const p = splitName(n.name), secs = tocData[n.id] || [];
    let html = `<div class="home-note"><div class="home-row"><a class="home-name" href="#${n.id}">` +
      `${p.label ? `<span class="home-label">${esc(p.label)}</span>` : ''}<span class="home-title">${esc(p.title)}</span>` +
      `${p.detail ? `<span class="home-detail">${esc(p.detail)}</span>` : ''}</a>`;
    if (secs.length) {
      html += `<button type="button" class="home-more" aria-expanded="false" onclick="toggleSecs(this)">${secs.length} 段</button></div>`;
      html += '<div class="home-secs" hidden>' + secs.map(([title], i) => `<a href="#${n.id}/sec-${i}">${secTitleHtml(title)}</a>`).join('') + '</div></div>';
    } else html += '</div></div>';
    return html;
  }

  window.toggleSecs = function(btn) {
    const box = btn.closest('.home-note').querySelector('.home-secs');
    box.hidden = !box.hidden;
    btn.setAttribute('aria-expanded', String(!box.hidden));
  };

  // Routes: '' and 'dept/<name>' = home; 'quiz…' / 'wrongbook' = quiz.js; '<note id>' or '<note id>/sec-N[-h-M]' = note.
  // lastRoute = the hash this page is already showing (or loading); hashchange for it is ignored,
  // so a hash we set ourselves doesn't trigger a second load.
  let lastRoute = '';
  let shownNote = '';    // id of the note on screen (or loading)
  function route(hash) {
    if (window.MNQuiz && (hash === 'quiz' || hash === 'wrongbook' || hash.startsWith('quiz/'))) {
      lastRoute = hash;
      setView('quiz');
      window.MNQuiz.route(hash);
    } else if (!hash || hash.startsWith('dept/')) {
      lastRoute = hash;
      showHome(hash.slice(5));
    } else {
      const m = hash.match(/^(.+?)\/(sec-\d+(?:-h-\d+)?)$/);
      if (m) loadNote(m[1], m[2]); else loadNote(hash);
    }
  }

  function currentHash() {
    try { return decodeURIComponent(window.location.hash.slice(1)); } catch { return ''; }
  }

  function setupRouting() {
    route(currentHash());
    window.addEventListener('hashchange', () => {
      const h = currentHash();
      if (h !== lastRoute) route(h);
    });
  }

  function setupMobileMenu() {
    document.getElementById('menuToggle').addEventListener('click', () => {
      document.body.classList.remove('toc-open');
      document.getElementById('sidebar').classList.toggle('open');
    });
    document.getElementById('tocToggle').addEventListener('click', () => {
      document.getElementById('sidebar').classList.remove('open');
      document.body.classList.toggle('toc-open');
    });
    document.getElementById('mainContent').addEventListener('click', () => {
      document.getElementById('sidebar').classList.remove('open');
      document.body.classList.remove('toc-open');
    });
  }

  // ── Note Loading & Rendering ──
  // jumpTo: optional element id ('sec-3', 'sec-3-h-1') to scroll to — used by links, search and the quiz 「回到筆記」 link.
  // phrase: optional text inside that section to scroll to and mark (search results).
  window.loadNote = async function(noteId, jumpTo, phrase) {
    const hash = noteId + (jumpTo ? '/' + jumpTo : '');
    lastRoute = hash;
    if (currentHash() !== hash) window.location.hash = hash;

    const ready = document.body.dataset.view === 'note' && shownNote === noteId && currentNote && currentNote.id === noteId;
    if (ready) {
      document.body.classList.remove('toc-open');
      if (jumpTo) jumpInNote(jumpTo, phrase); else window.scrollTo(0, 0);
      return;
    }

    if (window.MNQuiz) window.MNQuiz.hide();
    document.getElementById('welcomePage').style.display = 'none';
    const notePage = document.getElementById('notePage');
    notePage.style.display = 'block';
    notePage.innerHTML = '<p style="color:var(--text-muted);padding:2rem;">Loading...</p>';
    document.getElementById('noteToc').innerHTML = '';
    document.getElementById('annotationPanel').innerHTML = '';
    currentNote = null;
    shownNote = noteId;
    setView('note');
    if (!deptHas(getDept(navDept), noteId)) {
      const d = depts.find(x => deptHas(x, noteId));
      if (d) showDept(d.name);
    }
    markActiveNote();
    window.scrollTo(0, 0);

    // A newer click may replace this note while it is loading.
    const stale = () => shownNote !== noteId || document.body.dataset.view !== 'note';
    try {
      const resp = await fetch(`notes/${noteId}.json`, { cache: 'no-cache' });
      if (!resp.ok) throw new Error('Not found');
      const note = await resp.json();
      if (stale()) return;
      currentNote = note;
      renderNote(currentNote);
      if (jumpTo) jumpInNote(jumpTo);
      await restoreHighlights();
      if (stale()) return;
      await loadAndShowAnnotations();
      if (stale()) return;
      if (phrase) jumpInNote(jumpTo, phrase);
    } catch {
      if (!stale()) notePage.innerHTML = '<p style="color:var(--text-muted);padding:2rem;">Note not found.</p>';
    }
  };

  function jumpInNote(jumpTo, phrase) {
    window.tocJump(jumpTo);
    const el = document.getElementById(jumpTo);
    if (!el) return;
    if (phrase && showPhrase(el, phrase)) return;
    el.classList.add('jump-flash');
    setTimeout(() => el.classList.remove('jump-flash'), 1800);
  }

  // Scroll to the first occurrence of phrase in a section, opening the collapsible it is in.
  // The mark uses the CSS Custom Highlight API, so the note's DOM (and saved highlights) stay untouched.
  function showPhrase(root, phrase) {
    const { flat, pieces } = flattenText(root);
    const hay = flat.toLowerCase(), h2 = root.querySelector('h2');
    let i = hay.indexOf(phrase, h2 ? h2.textContent.length : 0);
    if (i === -1) i = hay.indexOf(phrase);
    if (i === -1) return false;
    const at = off => {
      const p = pieces.filter(x => x.start <= off).pop();
      return [p.node, Math.min(off - p.start, p.node.textContent.length)];
    };
    const range = document.createRange();
    range.setStart(...at(i));
    const [endNode, endOff] = at(i + phrase.length - 1);
    range.setEnd(endNode, Math.min(endOff + 1, endNode.textContent.length));
    for (let d = range.startContainer.parentElement.closest('details'); d; d = d.parentElement.closest('details')) d.open = true;
    window.scrollTo(0, range.getBoundingClientRect().top + window.scrollY - window.innerHeight * 0.3);
    if (window.CSS && CSS.highlights && window.Highlight) {
      CSS.highlights.set('mn-found', new Highlight(range));
      clearTimeout(showPhrase.timer);
      showPhrase.timer = setTimeout(() => CSS.highlights.delete('mn-found'), 6000);
    }
    return true;
  }

  function renderNote(note) {
    const page = document.getElementById('notePage');
    let html = '<div class="note-header">';
    html += `<h1>${esc(note.title)}</h1><div class="note-meta">`;
    if (note.specialty) html += `<span>${esc(note.specialty)}</span>`;
    if (note.sources) html += `<span>Sources: ${esc(note.sources.join(', '))}</span>`;
    if (note.generated) html += `<span>${esc(note.generated)}</span>`;
    html += '</div>';
    if (note.sections && note.sections[0] && /^讀前說明/.test(note.sections[0].title)) html += legendHtml(note);
    if (window.MNQuiz) html += window.MNQuiz.noteButton(note.id);
    html += '</div>';

    note.sections.forEach((sec, idx) => {
      html += `<div class="note-section" data-sec="${idx}" id="sec-${idx}">`;
      html += `<h2>${esc(sec.title)}</h2>`;
      html += renderContent(sec.content);
      html += `<div class="img-container" id="img-sec-${idx}"></div>`;
      html += `<div class="img-dropzone" data-sec="${idx}">放在這裡，加到這一段</div>`;
      html += '</div>';
    });

    if (note.related && note.related.length) {
      html += '<div class="related-notes"><h3>Related Notes</h3>';
      for (const r of note.related) {
        const id = typeof r === 'string' ? r : r.id;
        const name = typeof r === 'string' ? r : r.name;
        html += `<a class="related-link" onclick="loadNote('${id}')">${esc(name)}</a>`;
      }
      html += '</div>';
    }
    page.innerHTML = html;
    buildToc(note);
    setupTocIds();
    setupScrollSpy();
    setupDropZones();
    loadNoteImages(note.id);
  }

  // Section directory in the right column (a drawer on narrow screens). Sub-headings show under the current section.
  function buildToc(note) {
    let html = '<h3>段落</h3>';
    note.sections.forEach((sec, idx) => {
      html += `<a class="toc-link" data-sec="${idx}" href="#${note.id}/sec-${idx}" onclick="tocJump('sec-${idx}',event)">${secTitleHtml(sec.title)}</a>`;
      const heads = (Array.isArray(sec.content) ? sec.content : []).filter(b => b && b.type === 'heading');
      if (heads.length)
        html += `<div class="toc-sub" data-sec="${idx}">` + heads.map((h, k) =>
          `<a class="toc-sublink" data-target="sec-${idx}-h-${k}" href="#${note.id}/sec-${idx}-h-${k}" onclick="tocJump('sec-${idx}-h-${k}',event)">${esc(h.text)}</a>`).join('') + '</div>';
    });
    document.getElementById('noteToc').innerHTML = html;
  }

  function setupTocIds() {
    document.querySelectorAll('.note-section').forEach(sec => {
      let hIdx = 0;
      sec.querySelectorAll('h3').forEach(h3 => {
        h3.id = sec.id + '-h-' + hIdx;
        hIdx++;
      });
    });
  }

  // Space kept above a jump target (the menu button covers the top on phones).
  function jumpOffset() { return window.innerWidth <= 768 ? 64 : 20; }

  let tocKey = '';       // 'section|sub-heading' currently marked in the directory
  // A jump marks its own target until the reader scrolls: a short last section, or a search phrase
  // placed mid-screen, would otherwise be reported as the section above it.
  let spyLocked = false;
  for (const ev of ['wheel', 'touchmove', 'keydown', 'pointerdown'])
    window.addEventListener(ev, () => { spyLocked = false; }, { passive: true, capture: true });

  function setTocActive(secIdx, subId) {
    const key = secIdx + '|' + (subId || '');
    if (key === tocKey) return;
    const newSec = !tocKey.startsWith(secIdx + '|');
    tocKey = key;
    if (newSec) markAnnSection(secIdx);
    const toc = document.getElementById('noteToc');
    toc.querySelectorAll('.toc-link').forEach(l => l.classList.toggle('active', Number(l.dataset.sec) === secIdx));
    toc.querySelectorAll('.toc-sub').forEach(s => s.classList.toggle('show', Number(s.dataset.sec) === secIdx));
    toc.querySelectorAll('.toc-sublink').forEach(l => l.classList.toggle('active', l.dataset.target === subId));
    const el = toc.querySelector('.toc-sublink.active') || toc.querySelector('.toc-link.active');
    if (!el || !toc.clientHeight) return;
    const r = el.getBoundingClientRect(), p = toc.getBoundingClientRect();
    if (r.top < p.top + 40 || r.bottom > p.bottom - 40) toc.scrollTop += r.top - p.top - p.height / 3;
  }

  function setupScrollSpy() {
    const sections = [...document.querySelectorAll('.note-section')];
    if (tocScrollHandler) window.removeEventListener('scroll', tocScrollHandler);
    tocKey = '';
    spyLocked = false;
    if (!sections.length) return;
    tocScrollHandler = function() {
      if (spyLocked || document.body.dataset.view !== 'note') return;
      const offset = jumpOffset() + 12;
      const passed = els => els.filter(el => el.getBoundingClientRect().top <= offset).pop();
      const sec = passed(sections) || sections[0];
      const sub = passed([...sec.querySelectorAll('h3[id]')]);
      setTocActive(Number(sec.dataset.sec), sub ? sub.id : '');
    };
    window.addEventListener('scroll', tocScrollHandler, { passive: true });
    setTocActive(0, '');
  }

  window.tocJump = function(id, e) {
    if (e) {
      if (e.ctrlKey || e.metaKey || e.shiftKey) return; // let the browser open a new tab
      e.preventDefault();
    }
    const el = document.getElementById(id);
    if (!el) return;
    document.body.classList.remove('toc-open');
    window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - jumpOffset());
    spyLocked = true;
    const m = id.match(/^sec-(\d+)(-h-\d+)?$/);
    if (m) setTocActive(Number(m[1]), m[2] ? id : '');
    // Keep the address shareable without adding a Back step for every jump.
    if (currentNote && currentNote.id === shownNote) {
      lastRoute = shownNote + '/' + id;
      history.replaceState(null, '', '#' + lastRoute);
    }
  };

  function renderContent(content) {
    if (typeof content === 'string') return renderMarkdown(content);
    if (Array.isArray(content)) return content.map(renderBlock).join('');
    return '';
  }

  function renderBlock(block) {
    if (typeof block === 'string') return renderMarkdown(block);
    if (!block || !block.type) return '';
    switch (block.type) {
      case 'callout':
        return `<div class="callout callout-${esc(block.style || 'logic')}"><span class="callout-icon">${calloutIcon(block.style)}</span>${renderMarkdown(block.text)}</div>`;
      case 'collapsible':
        return `<details class="collapsible"><summary>${esc(block.summary)}</summary><div class="content">${renderMarkdown(block.text)}</div></details>`;
      case 'table': return renderTable(block);
      case 'heading': return `<h3>${esc(block.text)}</h3>`;
      case 'list': {
        const tag = block.ordered ? 'ol' : 'ul';
        const items = (block.items || []).map(i => `<li>${renderMarkdown(i)}</li>`).join('');
        return `<${tag} style="padding-left:1.25rem;margin:0.5rem 0;">${items}</${tag}>`;
      }
      case 'source':
        return `<span class="source-tag">${esc(block.book)} p.${esc(block.pages)}</span>`;
      case 'figure': return renderFigure(block);
      default: return block.text ? renderMarkdown(block.text) : '';
    }
  }

  function renderTable(block) {
    if (!block.headers || !block.rows) return '';
    let html = '<div style="overflow-x:auto;"><table class="note-table"><thead><tr>';
    for (const h of block.headers) html += `<th>${renderInline(h)}</th>`;
    html += '</tr></thead><tbody>';
    for (const row of block.rows) {
      html += '<tr>';
      for (const cell of row) html += `<td>${renderInline(cell)}</td>`;
      html += '</tr>';
    }
    return html + '</tbody></table></div>';
  }

  function renderFigure(block) {
    if (!block.src) return '';
    const src = escAttr(block.src);
    let html = `<figure class="note-figure"><a href="${src}" target="_blank" rel="noopener"><img src="${src}" alt="${escAttr(block.caption || block.label || '')}" loading="lazy"></a>`;
    html += '<figcaption>';
    if (block.label) html += `<span class="fig-label">${esc(block.label)}</span>`;
    if (block.caption) html += esc(block.caption);
    html += '</figcaption>';
    if (block.explain) html += `<div class="fig-explain">${renderMarkdown(block.explain)}</div>`;
    return html + '</figure>';
  }

  function escAttr(str) {
    return esc(str).replace(/"/g, '&quot;');
  }

  function renderInline(text) {
    if (!text) return '';
    let s = esc(text);
    s = s.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/\*(.+?)\*/g, '<em>$1</em>');
    s = s.replace(/`(.+?)`/g, '<code style="background:var(--bg-sidebar);padding:0.1rem 0.3rem;border-radius:3px;font-size:0.85em;">$1</code>');
    return s.replace(/\n/g, '<br>');
  }

  function renderMarkdown(text) {
    if (!text) return '';
    return `<p style="margin:0.4rem 0;">${renderInline(text)}</p>`;
  }

  // Shared reading legend for exam-format notes (replaces the per-note 符號說明 callout).
  function legendHtml(note) {
    const rows = (note && /^pe-/.test(note.id)) ? [
      ['依據', '<b>Bates 13e</b> 為主；OSCE 共筆、課程 checklist 另外標示，和 Bates 不同時以 Bates 為準並註明'],
      ['\u{1F3AF} OSCE 必做', '考試一定要做、要說出口的動作'],
      ['\u{1F4A1} 推理', '為什麼這樣做、陽性代表什麼：口試和推理題用'],
      ['⚠️ 常見錯誤', '考試或操作時最常漏掉、做錯的地方'],
      ['\u{1F4CC} 資料不一致', 'Bates、共筆、其他指引說法不同的地方'],
      ['延伸', '細節、準確度數據，預設摺起來'],
      ['OSCE 考過', '依 OSCE 共筆收錄的考題年份'],
      ['臨床推理演練', '一步一步示範推理順序；標「自編」的是示範案例'],
    ] : [
      ['作答依據', '<b>FC ＋ Harrison</b>。FC 詳解多依較舊版指引，國考答案以 FC 為準'],
      ['\u{1F3AF} 必背', '每段先讀這個'],
      ['\u{1F4A1} 推理', '為什麼、機轉、鑑別流程：理解用，不用背字句'],
      ['⚠️ 陷阱', '常見錯誤選項'],
      ['\u{1F4CC} 新版改了什麼', '只在新指引推翻或改寫舊觀念時出現，標 COR'],
      ['延伸', '試驗數據、細部條件，預設摺起來'],
      ['★ 數字', '這一段在 FC 收錄的國考題數'],
      ['臨床推理演練', '一步一步示範推理順序；標「自編」的是示範案例，不是考題'],
    ];
    return '<details class="legend"><summary>符號說明</summary><table>' +
      rows.map(r => `<tr><th>${r[0]}</th><td>${r[1]}</td></tr>`).join('') + '</table></details>';
  }

  function calloutIcon(style) {
    return { guideline: '\u{1F4CC}', logic: '\u{1F4A1}', trap: '⚠️', key: '\u{1F3AF}' }[style] || '\u{1F4A1}';
  }

  function esc(str) {
    if (!str) return '';
    const d = document.createElement('div');
    d.textContent = String(str);
    return d.innerHTML;
  }

  // ── Image Upload System ──
  // The drop areas stay hidden until an image file is dragged over the page.
  function setupImageDrag() {
    const hasFiles = e => e.dataTransfer && [...e.dataTransfer.types].includes('Files') && document.body.dataset.view === 'note';
    const end = () => document.body.classList.remove('dragging-file');
    window.addEventListener('dragenter', e => { if (hasFiles(e)) document.body.classList.add('dragging-file'); });
    window.addEventListener('dragleave', e => { if (!e.relatedTarget) end(); });
    // A file dropped outside an area would otherwise replace the page.
    window.addEventListener('dragover', e => { if (hasFiles(e)) e.preventDefault(); });
    window.addEventListener('drop', e => { if (hasFiles(e)) e.preventDefault(); end(); });
  }

  function setupDropZones() {
    document.querySelectorAll('.img-dropzone').forEach(zone => {
      zone.addEventListener('dragover', e => {
        e.preventDefault();
        zone.classList.add('dragover');
      });
      zone.addEventListener('dragleave', () => {
        zone.classList.remove('dragover');
      });
      zone.addEventListener('drop', async e => {
        e.preventDefault();
        zone.classList.remove('dragover');
        const files = Array.from(e.dataTransfer.files).filter(f => f.type.startsWith('image/'));
        if (!files.length) return;
        if (!userName) await promptUserName();
        const secIdx = parseInt(zone.dataset.sec);
        for (const file of files) {
          await uploadImage(file, secIdx);
        }
      });
    });
  }

  async function uploadImage(file, secIdx) {
    if (!supabaseClient || !currentNote) return;
    const ext = file.name.split('.').pop() || 'png';
    const path = `${currentNote.id}/${secIdx}/${Date.now()}.${ext}`;

    showToast('圖片上傳中…');

    const { error: uploadErr } = await supabaseClient.storage
      .from(IMAGE_BUCKET)
      .upload(path, file, { contentType: file.type });

    if (uploadErr) { showToast('圖片上傳失敗，請再拖一次'); return; }

    const caption = '';
    await supabaseClient.from('note_images').insert({
      note_id: currentNote.id,
      section_idx: secIdx,
      storage_path: path,
      caption: caption,
      user_name: userName,
    });

    showToast('圖片已加到這一段');
    await loadNoteImages(currentNote.id);
  }

  async function loadNoteImages(noteId) {
    if (!supabaseClient) return;
    try {
      const { data } = await supabaseClient.from('note_images')
        .select('*')
        .eq('note_id', noteId)
        .order('created_at', { ascending: true });
      if (!data) return;

      document.querySelectorAll('.img-container').forEach(c => { c.innerHTML = ''; });

      for (const img of data) {
        const container = document.getElementById('img-sec-' + img.section_idx);
        if (!container) continue;

        const { data: urlData } = supabaseClient.storage
          .from(IMAGE_BUCKET)
          .getPublicUrl(img.storage_path);
        const url = urlData ? urlData.publicUrl : '';
        if (!url) continue;

        const wrapper = document.createElement('details');
        wrapper.className = 'collapsible img-block';
        wrapper.open = true;
        const summary = document.createElement('summary');
        summary.textContent = img.caption || ('Image — ' + (img.user_name || 'Anonymous'));
        wrapper.appendChild(summary);

        const content = document.createElement('div');
        content.className = 'content img-content';

        const imgEl = document.createElement('img');
        imgEl.src = url;
        imgEl.alt = img.caption || 'Note image';
        imgEl.loading = 'lazy';
        content.appendChild(imgEl);

        if (userName && userName === img.user_name) {
          const actions = document.createElement('div');
          actions.className = 'img-actions';
          const delBtn = document.createElement('button');
          delBtn.textContent = 'Delete';
          delBtn.className = 'img-delete-btn';
          delBtn.addEventListener('click', () => deleteImage(img.id, img.storage_path));
          actions.appendChild(delBtn);
          content.appendChild(actions);
        }

        wrapper.appendChild(content);
        container.appendChild(wrapper);
      }
    } catch {}
  }

  async function deleteImage(id, storagePath) {
    if (!supabaseClient) return;
    await supabaseClient.storage.from(IMAGE_BUCKET).remove([storagePath]);
    await supabaseClient.from('note_images').delete().eq('id', id);
    if (currentNote) await loadNoteImages(currentNote.id);
  }

  // ── Highlight System ──
  function setupHighlightToolbar() {
    const toolbar = document.getElementById('highlightToolbar');
    let hideTimer = null;

    document.addEventListener('mouseup', () => {
      if (hideTimer) { clearTimeout(hideTimer); hideTimer = null; }
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || !document.getElementById('notePage').contains(sel.anchorNode)) {
        hideTimer = setTimeout(() => { toolbar.style.display = 'none'; }, 200);
        return;
      }
      const range = sel.getRangeAt(0);
      const rect = range.getBoundingClientRect();
      toolbar.style.left = Math.max(0, rect.left + rect.width / 2 - 80) + 'px';
      toolbar.style.top = (rect.top - 44) + 'px';
      toolbar.style.display = 'flex';
    });

    toolbar.querySelectorAll('.hl-btn').forEach(btn => {
      btn.addEventListener('mousedown', async (e) => {
        e.preventDefault();
        const color = btn.dataset.color;
        const sel = window.getSelection();
        if (!sel || sel.isCollapsed) return;

        const anchor = getTextAnchor(sel);
        const range = sel.getRangeAt(0).cloneRange();

        if (color === 'none') {
          await removeHighlight(sel);
        } else if (color === 'annotate') {
          sel.removeAllRanges();
          toolbar.style.display = 'none';
          if (!userName) await promptUserName();
          addAnnotationFromSelection(anchor, range);
        } else {
          if (rangeOverlapsHighlight(range)) {
            sel.removeAllRanges();
            showToast('這段文字已經有螢光標記，請先移除原本的標記再重畫');
            toolbar.style.display = 'none';
            return;
          }
          if (!userName) await promptUserName();
          await applyHighlightFromRange(range, anchor, color);
        }
        toolbar.style.display = 'none';
      });
    });
  }

  // A new highlight may not touch any existing one, whether it covers it fully or partly.
  function rangeOverlapsHighlight(range) {
    const page = document.getElementById('notePage');
    if (!page) return false;
    for (const span of page.querySelectorAll('[class^="highlight-"]')) {
      if (range.intersectsNode(span)) return true;
    }
    return false;
  }

  // action: optional { label, run, keep } button; keep = stay until it is used.
  function showToast(message, action) {
    let toast = document.getElementById('hlToast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'hlToast';
      toast.className = 'hl-toast';
      toast.setAttribute('role', 'status');
      document.body.appendChild(toast);
    }
    toast.textContent = message;
    clearTimeout(toast.hideTimer);
    if (action) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = action.label;
      btn.addEventListener('click', () => { toast.classList.remove('show'); action.run(); });
      toast.appendChild(btn);
    }
    toast.classList.add('show');
    if (!action || !action.keep) toast.hideTimer = setTimeout(() => toast.classList.remove('show'), action ? 8000 : 2500);
  }

  // Flatten a subtree into one string the way selections are stored: text nodes in order,
  // '\n' for each <br>. pieces map flat offsets back to text nodes.
  function flattenText(root) {
    const pieces = [];
    let flat = '';
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    let n;
    while (n = walker.nextNode()) {
      if (n.nodeType === Node.TEXT_NODE) {
        pieces.push({ node: n, start: flat.length });
        flat += n.textContent;
      } else if (n.tagName === 'BR') {
        flat += '\n';
      }
    }
    return { flat, pieces };
  }

  // Flat offset of a DOM boundary point (the start of a selection).
  function flatOffset(pieces, container, offset) {
    if (container.nodeType === Node.TEXT_NODE) {
      const p = pieces.find(p => p.node === container);
      if (p) return p.start + offset;
    }
    const probe = document.createRange();
    probe.setStart(container, offset);
    for (const p of pieces) {
      if (probe.comparePoint(p.node, 0) >= 0) return p.start;
    }
    return -1;
  }

  // Context (30 chars each side) around the occurrence the user actually selected,
  // so a short or repeated phrase can be put back in the right place later.
  function getTextAnchor(sel) {
    const range = sel.getRangeAt(0);
    let text = sel.toString().trim();
    if (!text) return null;

    const startEl = range.startContainer.nodeType === Node.ELEMENT_NODE
      ? range.startContainer : range.startContainer.parentElement;
    const section = startEl.closest('.note-section');
    const secIdx = section ? parseInt(section.dataset.sec) : -1;
    if (!section) return { text, prefix: '', suffix: '', secIdx };

    const { flat, pieces } = flattenText(section);
    const guess = flatOffset(pieces, range.startContainer, range.startOffset);
    let selStart = -1, best = Infinity;
    for (let i = flat.indexOf(text); i !== -1; i = flat.indexOf(text, i + 1)) {
      const d = Math.abs(i - guess);
      if (d < best) { best = d; selStart = i; }
    }
    if (selStart === -1) {
      // Across blocks or table cells the browser adds separators the page text doesn't have,
      // and the words could not be found again later: take them from the page text instead.
      const extra = pieces.find(p => p.node.parentElement.closest('.img-container, .img-dropzone'));
      const last = extra ? extra.start : flat.length;
      const end = section.contains(range.endContainer) ? flatOffset(pieces, range.endContainer, range.endOffset) : -1;
      const raw = guess < 0 ? '' : flat.slice(guess, end > guess ? Math.min(end, last) : last);
      if (!raw.trim()) return { text, prefix: '', suffix: '', secIdx };
      selStart = guess + raw.length - raw.trimStart().length;
      text = raw.trim();
    }

    const prefix = flat.slice(Math.max(0, selStart - 30), selStart).trim();
    const suffix = flat.slice(selStart + text.length, selStart + text.length + 30).trim();
    return { text, prefix, suffix, secIdx };
  }

  async function applyHighlightFromRange(range, anchor, color) {
    if (!anchor || anchor.secIdx < 0) return;

    const key = {
      text: anchor.text.slice(0, 500),
      prefix: anchor.prefix.slice(0, 100),
      suffix: anchor.suffix.slice(0, 100),
    };
    const span = makeHighlightSpan(color, userName, key);
    try { range.surroundContents(span); }
    catch { const c = range.extractContents(); span.appendChild(c); range.insertNode(span); }
    window.getSelection().removeAllRanges();

    if (supabaseClient) {
      await supabaseClient.from('highlights').insert({
        note_id: currentNote.id,
        section_idx: anchor.secIdx,
        anchor_text: key.text,
        anchor_prefix: key.prefix,
        anchor_suffix: key.suffix,
        color: color,
        user_name: userName,
      });
    }
  }

  // Removes every highlight the selection touches. One highlight is identified by its stored
  // text + prefix + suffix: unwrap all of its spans (a restored highlight can be split across
  // <br>/<strong>) and delete all rows with that key (older data holds exact duplicates).
  // Two highlights of the same phrase in different places have different context, so they
  // are removed independently.
  async function removeHighlight(sel) {
    const page = document.getElementById('notePage');
    if (!page || !sel.rangeCount) return;
    const range = sel.getRangeAt(0);
    const all = [...page.querySelectorAll('[class^="highlight-"]')];
    let hit = all.filter(s => range.intersectsNode(s));
    if (!hit.length && sel.anchorNode) {
      const el = sel.anchorNode.nodeType === Node.ELEMENT_NODE ? sel.anchorNode : sel.anchorNode.parentElement;
      const span = el && el.closest('[class^="highlight-"]');
      if (span) hit = [span];
    }
    if (!hit.length) { sel.removeAllRanges(); return; }

    const keys = new Map();
    for (const s of hit) {
      const k = spanKey(s);
      keys.set(k.id, k);
    }
    for (const s of all) {
      if (hit.includes(s) || keys.has(spanKey(s).id)) {
        const parent = s.parentNode;
        while (s.firstChild) parent.insertBefore(s.firstChild, s);
        parent.removeChild(s);
        parent.normalize();
      }
    }
    sel.removeAllRanges();

    if (supabaseClient && currentNote) {
      for (const k of keys.values()) {
        let q = supabaseClient.from('highlights')
          .delete()
          .eq('note_id', currentNote.id)
          .eq('anchor_text', k.text);
        // Spans without stored context (legacy fallback) delete by text only.
        if (k.hasContext) q = q.eq('anchor_prefix', k.prefix).eq('anchor_suffix', k.suffix);
        await q;
      }
    }
  }

  function spanKey(span) {
    const d = span.dataset;
    if (d.hlText !== undefined) {
      const prefix = d.hlPrefix || '', suffix = d.hlSuffix || '';
      return { id: d.hlText + '\u0000' + prefix + '\u0000' + suffix, text: d.hlText, prefix, suffix, hasContext: true };
    }
    const text = span.textContent.slice(0, 500);
    return { id: text, text, prefix: '', suffix: '', hasContext: false };
  }

  async function restoreHighlights() {
    if (!supabaseClient || !currentNote) return;
    try {
      const { data } = await supabaseClient.from('highlights')
        .select('*')
        .eq('note_id', currentNote.id)
        .order('created_at', { ascending: true });
      if (!data || !data.length) return;

      const page = document.getElementById('notePage');
      const seen = new Set();
      for (const hl of data) {
        const key = { text: hl.anchor_text, prefix: hl.anchor_prefix || '', suffix: hl.anchor_suffix || '' };
        const id = key.text + '\u0000' + key.prefix + '\u0000' + key.suffix;
        if (seen.has(id)) continue; // exact duplicate rows from older data
        seen.add(id);
        // Try the saved section first; fall back to the whole note so highlights survive
        // section reordering.
        const section = document.querySelector(`.note-section[data-sec="${hl.section_idx}"]`);
        if (section && highlightTextInNode(section, key, hl.color, hl.user_name)) continue;
        if (page) highlightTextInNode(page, key, hl.color, hl.user_name);
      }
    } catch {}
  }

  function commonSuffixLen(a, b) {
    let n = 0;
    while (n < a.length && n < b.length && a[a.length - 1 - n] === b[b.length - 1 - n]) n++;
    return n;
  }

  function commonPrefixLen(a, b) {
    let n = 0;
    while (n < a.length && n < b.length && a[n] === b[n]) n++;
    return n;
  }

  // Context is compared without whitespace or markdown asterisks: older rows were saved
  // without the '\n' of <br> (or with raw '**'), and one stray newline right next to the
  // phrase used to zero the match and send the highlight to a later occurrence.
  function normContext(s) {
    return s.replace(/[\s*]/g, '');
  }

  // How many of b's character pairs also occur in a: a fuzzy match that still works when
  // the note was edited near the highlight.
  function bigramOverlap(a, b) {
    const grams = new Set();
    for (let i = 0; i < a.length - 1; i++) grams.add(a.slice(i, i + 2));
    let n = 0;
    for (let i = 0; i < b.length - 1; i++) if (grams.has(b.slice(i, i + 2))) n++;
    return n;
  }

  // The occurrence of key.text whose surrounding text best matches the saved prefix/suffix
  // (start = -1 when the text is not in root).
  function findText(root, key) {
    const { flat, pieces } = flattenText(root);
    const text = key.text;
    const prefix = normContext(key.prefix), suffix = normContext(key.suffix);
    let bestIdx = -1, bestScore = -1;
    for (let i = flat.indexOf(text); i !== -1; i = flat.indexOf(text, i + 1)) {
      const before = normContext(flat.slice(Math.max(0, i - 80), i));
      const after = normContext(flat.slice(i + text.length, i + text.length + 80));
      // Exact adjacent match dominates; pair overlap breaks ties and handles edited text.
      const exact = commonSuffixLen(before, prefix) + commonPrefixLen(after, suffix);
      const fuzzy = bigramOverlap(before.slice(-(prefix.length + 10)), prefix) +
        bigramOverlap(after.slice(0, suffix.length + 10), suffix);
      const score = exact * 2 + fuzzy;
      if (score > bestScore) { bestScore = score; bestIdx = i; }
    }
    return { pieces, start: bestIdx, end: bestIdx + text.length };
  }

  // Wrap flat offsets start..end, one span per text node.
  function wrapText(pieces, start, end, makeSpan) {
    for (const p of pieces) {
      const len = p.node.textContent.length;
      const s = Math.max(start, p.start), e = Math.min(end, p.start + len);
      if (s >= e || !p.node.textContent.slice(s - p.start, e - p.start).trim()) continue;
      const range = document.createRange();
      range.setStart(p.node, s - p.start);
      range.setEnd(p.node, e - p.start);
      range.surroundContents(makeSpan());
    }
  }

  function textRange(pieces, start, end) {
    const hit = pieces.filter(p => p.start < end && p.start + p.node.textContent.length > start);
    const a = hit[0], b = hit[hit.length - 1], range = document.createRange();
    range.setStart(a.node, Math.max(0, start - a.start));
    range.setEnd(b.node, Math.min(b.node.textContent.length, end - b.start));
    return range;
  }

  // Returns true if the text exists in root (even if it was already highlighted), so the
  // caller doesn't go looking elsewhere in the note.
  function highlightTextInNode(root, key, color, user) {
    const { pieces, start, end } = findText(root, key);
    if (start === -1) return false;
    // The right spot is already covered (an old overlapping highlight): leave it rather
    // than moving this one to another occurrence of the same words.
    if (!occurrenceHighlighted(pieces, start, end)) wrapText(pieces, start, end, () => makeHighlightSpan(color, user, key));
    return true;
  }

  function occurrenceHighlighted(pieces, start, end) {
    return pieces.some(p => p.start < end && p.start + p.node.textContent.length > start &&
      p.node.parentElement.closest('[class^="highlight-"]'));
  }

  // The data-hl-* attributes tie every span of one highlight back to its stored row.
  function makeHighlightSpan(color, user, key) {
    const span = document.createElement('span');
    span.className = 'highlight-' + color;
    span.title = user || '';
    if (key) {
      span.dataset.hlText = key.text;
      span.dataset.hlPrefix = key.prefix || '';
      span.dataset.hlSuffix = key.suffix || '';
    }
    return span;
  }

  // ── Annotations ──
  // Annotated words get a dotted underline (.ann-mark); a click opens the note beside them.
  // One box (#annPop) is used for reading, writing and editing.
  const DRAFT_KEY = 'mn-ann-draft';   // unsaved text survives leaving the note or closing the tab
  let anns = [];         // rows of the note on screen, in reading order; sec/found are set by markAnnotations
  let popIds = '';       // ids shown in the box, or '' while it is closed or an editor
  let popAbbr = null;    // abbreviation explained in the box, see abbrAt
  let popAt = null;      // () => rect of the words the box belongs to
  let writing = null;    // { noteId, id, anchor, start } while the box is an editor

  async function loadAndShowAnnotations() {
    const panel = document.getElementById('annotationPanel');
    anns = [];
    if (!supabaseClient || !currentNote) { panel.innerHTML = ''; return; }
    const noteId = currentNote.id;
    let res;
    try {
      res = await supabaseClient.from('annotations').select('*').eq('note_id', noteId).order('created_at', { ascending: true });
    } catch (error) { res = { error }; }
    if (!currentNote || currentNote.id !== noteId) return;
    if (res.error) {
      panel.innerHTML = '<h3>註解</h3><p class="ann-msg">註解載入失敗，重新整理頁面可再試一次。</p>';
      return;
    }
    anns = res.data || [];
    showAnnotations();
    offerDraft();
  }

  const annMarks = id => [...document.querySelectorAll(`#notePage .ann-mark[data-ann="${id}"]`)];
  const annKey = a => ({ text: a.anchor_text, prefix: a.anchor_prefix || '', suffix: a.anchor_suffix || '' });

  // Saved section first, then the whole note, so annotations survive section reordering.
  function findAnchor(secIdx, key) {
    const section = document.querySelector(`.note-section[data-sec="${secIdx}"]`);
    const inSection = section && findText(section, key);
    if (inSection && inSection.start !== -1) return inSection;
    const inPage = findText(document.getElementById('notePage'), key);
    return inPage.start !== -1 ? inPage : null;
  }

  function markAnnotations() {
    const page = document.getElementById('notePage');
    const parents = new Set();
    for (const m of page.querySelectorAll('.ann-mark')) {
      parents.add(m.parentNode);
      m.replaceWith(...m.childNodes);
    }
    parents.forEach(p => p.normalize());
    for (const a of anns) {
      const hit = findAnchor(a.section_idx, annKey(a));
      let first = true;
      if (hit) wrapText(hit.pieces, hit.start, hit.end, () => {
        const span = document.createElement('span');
        span.className = 'ann-mark';
        span.dataset.ann = a.id;
        if (first) { span.tabIndex = 0; span.setAttribute('role', 'button'); first = false; }
        return span;
      });
      a.found = !first;
      a.sec = a.section_idx;
      a.pos = Infinity;
    }
    const byId = new Map(anns.map(a => [String(a.id), a]));
    page.querySelectorAll('.ann-mark').forEach((m, i) => {
      const a = byId.get(m.dataset.ann);
      if (a.pos !== Infinity) return;
      a.pos = i;
      const sec = m.closest('.note-section');
      if (sec) a.sec = Number(sec.dataset.sec);
    });
    anns.sort((a, b) => a.sec - b.sec || (a.pos === b.pos ? 0 : a.pos - b.pos));
  }

  function showAnnotations() {
    markAnnotations();
    const panel = document.getElementById('annotationPanel');
    let html = anns.length ? `<h3>註解（${anns.length}）</h3>` : '';   // nothing is shown until the note has annotations
    let sec = null;
    for (const a of anns) {
      if (a.sec !== sec) {
        if (sec !== null) html += '</div>';
        sec = a.sec;
        const s = currentNote.sections[sec];
        html += `<div class="ann-group" data-sec="${sec}"><div class="ann-sec">${s ? esc(s.title.replace(/\s*★.*$/, '')) : ''}</div>`;
      }
      html += `<div class="ann-card" data-id="${a.id}" role="button" tabindex="0"><div class="ann-quote">${esc(a.anchor_text.slice(0, 80))}</div>`;
      html += `<div class="ann-body">${esc(a.body)}</div>`;
      if (a.user_name !== userName) html += `<div class="ann-meta">${esc(a.user_name)}</div>`;
      html += '</div>';
    }
    panel.innerHTML = html + (anns.length ? '</div>' : '');
    markAnnSection(Number(tocKey.split('|')[0]));
  }

  // The list follows the section being read.
  function markAnnSection(secIdx) {
    const panel = document.getElementById('annotationPanel');
    panel.querySelectorAll('.ann-group').forEach(g => g.classList.toggle('current', Number(g.dataset.sec) === secIdx));
    const g = panel.querySelector('.ann-group.current');
    if (g && panel.clientHeight) panel.scrollTop += g.getBoundingClientRect().top - panel.getBoundingClientRect().top - 8;
  }

  function annPop() {
    let p = document.getElementById('annPop');
    if (!p) {
      p = document.createElement('div');
      p.id = 'annPop';
      p.className = 'ann-pop';
      p.hidden = true;
      p.setAttribute('role', 'dialog');
      p.setAttribute('aria-label', '說明與註解');
      document.body.appendChild(p);
    }
    return p;
  }

  // Below the words when there is room, otherwise above them.
  function placePop() {
    const p = annPop(), r = popAt();
    p.hidden = false;
    const left = Math.max(12, Math.min(r.left, document.documentElement.clientWidth - p.offsetWidth - 12));
    const above = r.top - p.offsetHeight - 8, below = r.bottom + 8;
    const top = below + p.offsetHeight > window.innerHeight - 8 && above > 8 ? above : below;
    p.style.left = left + window.scrollX + 'px';
    p.style.top = top + window.scrollY + 'px';
  }

  function hidePop() {
    const p = document.getElementById('annPop');
    if (p) { p.hidden = true; p.innerHTML = ''; }
    popIds = '';
    popAbbr = null;
    writing = null;
    if (window.CSS && CSS.highlights) CSS.highlights.delete('mn-ann-draft');
  }

  const popText = () => { const t = document.querySelector('#annPop textarea'); return t ? t.value : ''; };
  const unsaved = () => !!writing && popText().trim() !== writing.start.trim();

  // False when the box holds text that isn't saved yet: it then stays open.
  function closePop(tell) {
    if (unsaved()) {
      if (tell) showToast('註解還沒儲存；不要的話請按「取消」');
      return false;
    }
    hidePop();
    return true;
  }

  // Explanation of an abbreviation (hit, from abbrAt) and / or the annotations on the clicked words (el).
  function openAnn(ids, el, hit) {
    if (!closePop(true)) return;
    const rows = anns.filter(a => ids.includes(String(a.id)));
    if (!rows.length && !hit) return;
    popIds = ids.join();
    popAbbr = hit || null;
    popAt = () => {
      const r = hit && hit.range.getBoundingClientRect();
      if (r && r.width) return r;
      return (el.isConnected ? el : annMarks(ids[ids.length - 1])[0] || el).getBoundingClientRect();
    };
    annPop().innerHTML = (hit ? abbrHtml(hit) : '') + rows.map(a => {
      const own = a.user_name === userName;
      return `<div class="ann-item"><div class="ann-body">${esc(a.body)}</div><div class="ann-foot">` +
        `<span>${own ? '' : esc(a.user_name) + '　'}${new Date(a.created_at).toLocaleDateString('zh-TW')}</span>` +
        (own ? `<button type="button" data-act="edit" data-id="${a.id}">修改</button><button type="button" data-act="delete" data-id="${a.id}">刪除</button>` : '') +
        '</div></div>';
    }).join('');
    placePop();
  }

  // w = { noteId, id (when editing), anchor (when new), start (saved text) }; body = text to begin with.
  function openEditor(w, at, body) {
    hidePop();
    writing = w;
    popAt = at;
    const p = annPop();
    p.innerHTML = '<textarea rows="3" aria-label="註解內容" placeholder="寫下你的註解"></textarea><p class="ann-error" role="alert" hidden></p>' +
      '<div class="ann-foot"><span>Ctrl+Enter 儲存</span><button type="button" data-act="cancel">取消</button><button type="button" data-act="save" class="primary">儲存</button></div>';
    const input = p.querySelector('textarea');
    input.value = body;
    const grow = () => { input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight + 2, 320) + 'px'; placePop(); };
    input.addEventListener('input', () => { keepDraft(); grow(); });
    placePop();
    grow();
    input.focus({ preventScroll: true });
    input.setSelectionRange(body.length, body.length);
  }

  function keepDraft() {
    try {
      if (unsaved()) localStorage.setItem(DRAFT_KEY, JSON.stringify({ ...writing, body: popText() }));
      else localStorage.removeItem(DRAFT_KEY);
    } catch {}
  }
  function dropDraft() { try { localStorage.removeItem(DRAFT_KEY); } catch {} }

  function offerDraft() {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(DRAFT_KEY)); } catch {}
    if (!d || d.noteId !== currentNote.id || writing) return;
    showToast('上次有一則註解沒寫完', { label: '繼續寫', run: () => {
      if (!currentNote || currentNote.id !== d.noteId || !closePop(true)) return;
      const row = d.id && anns.find(a => a.id === d.id);
      // The annotation was deleted meanwhile: continue as a new one.
      const w = { noteId: d.noteId, id: row ? d.id : null, anchor: d.anchor, start: row ? row.body : '' };
      const hit = findAnchor(d.anchor.secIdx, d.anchor);
      const target = hit ? textRange(hit.pieces, hit.start, hit.end) : document.querySelector('.note-section h2');
      showSpot(target, d.anchor.secIdx);
      openEditor(w, () => target.getBoundingClientRect(), d.body);
    } });
  }

  // Bring a range or element to the upper part of the window, opening any collapsible around it.
  function showSpot(target, secIdx) {
    const el = target.startContainer ? target.startContainer.parentElement : target;
    for (let d = el.closest('details'); d; d = d.parentElement.closest('details')) d.open = true;
    document.body.classList.remove('toc-open');
    window.scrollTo(0, target.getBoundingClientRect().top + window.scrollY - window.innerHeight * 0.3);
    spyLocked = true;
    setTocActive(secIdx, '');
  }

  function addAnnotationFromSelection(anchor, range) {
    if (!anchor || anchor.secIdx < 0) { showToast('這裡不能加註解，請選段落裡的文字'); return; }
    if (!closePop(true)) return;
    openEditor({ noteId: currentNote.id, id: null, anchor, start: '' }, () => range.getBoundingClientRect(), '');
    // Typing moves the selection into the box, so keep the chosen words visible.
    if (window.CSS && CSS.highlights && window.Highlight) CSS.highlights.set('mn-ann-draft', new Highlight(range));
  }

  function editAnnotation(id) {
    const a = anns.find(x => x.id === id);
    if (!a) return;
    const anchor = { text: a.anchor_text, prefix: a.anchor_prefix, suffix: a.anchor_suffix, secIdx: a.sec };
    openEditor({ noteId: a.note_id, id, anchor, start: a.body }, popAt, a.body);
  }

  async function saveAnnotation() {
    const w = writing, p = annPop(), body = popText().trim();
    if (!w || w.saving) return;
    const fail = msg => {
      const e = p.querySelector('.ann-error');
      e.textContent = msg;
      e.hidden = false;
      placePop();
    };
    if (!body) { fail('還沒有寫內容。'); return; }
    const input = p.querySelector('textarea'), btn = p.querySelector('[data-act="save"]');
    w.saving = true;
    input.readOnly = true;
    btn.disabled = true;
    let res;
    try {
      const table = supabaseClient.from('annotations');
      res = await (w.id ? table.update({ body }).eq('id', w.id) : table.insert({
        note_id: w.noteId,
        section_idx: w.anchor.secIdx,
        anchor_text: w.anchor.text.slice(0, 500),
        anchor_prefix: w.anchor.prefix.slice(0, 100),
        anchor_suffix: w.anchor.suffix.slice(0, 100),
        body,
        user_name: userName,
      })).select();
    } catch (error) { res = { error }; }
    w.saving = false;
    const row = !res.error && res.data && res.data[0];
    if (!row) {
      if (writing !== w) { showToast('註解沒有存成功；回到那篇筆記可以繼續寫'); return; }
      input.readOnly = false;
      btn.disabled = false;
      fail('沒有存成功，內容還在這裡。確認網路後再按一次「儲存」。');
      return;
    }
    dropDraft();
    if (writing === w) hidePop();
    if (currentNote && currentNote.id === w.noteId) {
      anns = anns.filter(a => a.id !== row.id).concat(row).sort((a, b) => a.id - b.id);
      showAnnotations();
    }
    showToast('註解已儲存');
  }

  async function deleteAnnotation(id) {
    const a = anns.find(x => x.id === id);
    if (!a) return;
    let res;
    try { res = await supabaseClient.from('annotations').delete().eq('id', id); } catch (error) { res = { error }; }
    if (res.error) { showToast('沒有刪除成功，請再試一次'); return; }
    if (currentNote && currentNote.id === a.note_id) {
      anns = anns.filter(x => x !== a);
      hidePop();
      showAnnotations();
    }
    showToast('註解已刪除', { label: '復原', run: () => restoreAnnotation(a) });
  }

  async function restoreAnnotation(a) {
    const { note_id, section_idx, anchor_text, anchor_prefix, anchor_suffix, body, user_name, created_at } = a;
    let res;
    try {
      res = await supabaseClient.from('annotations')
        .insert({ note_id, section_idx, anchor_text, anchor_prefix, anchor_suffix, body, user_name, created_at }).select();
    } catch (error) { res = { error }; }
    if (res.error || !res.data || !res.data[0]) {
      showToast('沒有復原成功', { label: '再試一次', run: () => restoreAnnotation(a), keep: true });
      return;
    }
    if (currentNote && currentNote.id === note_id) { anns.push(res.data[0]); showAnnotations(); }
    showToast('註解已復原');
  }

  // From the list to the words in the note.
  function goToAnnotation(id) {
    if (!closePop(true)) return;
    const a = anns.find(x => x.id === id);
    const marks = annMarks(id);
    const el = marks[0] || document.querySelector(`.note-section[data-sec="${a.sec}"] h2`);
    if (!el) return;
    showSpot(el, a.sec);
    openAnn([String(id)], el);
    marks.forEach(m => m.classList.add('ann-flash'));
    setTimeout(() => marks.forEach(m => m.classList.remove('ann-flash')), 1500);
  }

  // ── Abbreviations ──
  // The words are looked up under the pointer, so the text of the note carries no marks for them.
  const abbrIndex = { note: null, data: null, re: null, terms: null, patterns: null };

  // What the abbreviations mean in this note: its own meanings come before the department's.
  function abbrTerms() {
    const id = currentNote && currentNote.id;
    if (abbrIndex.note !== id || abbrIndex.data !== glossary) {
      const sets = depts.filter(d => glossary[d.name] && deptHas(d, id)).map(d => glossary[d.name]);
      const terms = new Map();
      for (const g of sets) for (const k in g.terms) if (!terms.has(k)) terms.set(k, g.terms[k]);
      for (const g of sets) for (const k in g.notes[id] || {}) terms.set(k, g.notes[id][k]);
      const patterns = sets.flatMap(g => g.patterns);
      const keys = [...terms.keys()].sort((a, b) => b.length - a.length).map(k => k.replace(/[.*+?^${}()|[\]\\\/]/g, '\\$&'));
      const re = keys.length ? new RegExp(`(?:${patterns.map(p => p[0]).concat(keys).join('|')})(?![A-Za-z0-9₀-₉])`, 'g') : null;
      Object.assign(abbrIndex, { note: id, data: glossary, re, terms, patterns });
    }
    return abbrIndex;
  }

  // The abbreviation under the pointer: { word, info: [English, Chinese, more], range, block }, or null.
  function abbrAt(e) {
    const page = document.getElementById('notePage');
    if (!currentNote || !e.target.closest || !page.contains(e.target) || e.target.closest('a, button, input, .img-container, .img-dropzone')) return null;
    const { re, terms, patterns } = abbrTerms();
    if (!re) return null;
    let node, offset;
    if (document.caretPositionFromPoint) {
      const c = document.caretPositionFromPoint(e.clientX, e.clientY);
      if (c) ({ offsetNode: node, offset } = c);
    } else if (document.caretRangeFromPoint) {
      const r = document.caretRangeFromPoint(e.clientX, e.clientY);
      if (r) ({ startContainer: node, startOffset: offset } = r);
    }
    if (!node || node.nodeType !== Node.TEXT_NODE || !page.contains(node)) return null;
    let block = node.parentElement;
    // Source tags stand side by side without a space between them.
    while (block !== page && !block.matches('.source-tag') && getComputedStyle(block).display === 'inline') block = block.parentElement;
    const { flat, pieces } = flattenText(block);
    const at = flatOffset(pieces, node, offset);
    re.lastIndex = 0;
    for (let m; (m = re.exec(flat)) && m.index <= at;) {
      if (m.index && /[A-Za-z0-9]/.test(flat[m.index - 1])) { re.lastIndex = m.index + 1; continue; }
      const end = m.index + m[0].length;
      if (at > end) continue;
      const range = textRange(pieces, m.index, end);
      // The caret is the nearest one, which may be far from a pointer in empty space.
      const on = [...range.getClientRects()].some(r => e.clientX >= r.left - 1 && e.clientX <= r.right + 1 && e.clientY >= r.top - 2 && e.clientY <= r.bottom + 2);
      if (on) return { word: m[0], info: terms.get(m[0]) || patterns.find(p => new RegExp(`^(?:${p[0]})$`).test(m[0])).slice(1), range, block };
    }
    return null;
  }

  // Some entries carry the words before them to tell two meanings apart, e.g. 結核、MAC; only the abbreviation is shown.
  function abbrHtml({ word, info: [en, zh, more] }) {
    return `<div class="ann-item abbr-item"><div><b>${esc(word.replace(/^.*[（：、]/, ''))}</b>${esc(en)}</div><div class="abbr-zh">${esc(zh)}</div>` +
      (more ? `<div class="abbr-more">${esc(more)}</div>` : '') +
      '<div class="ann-foot"><span></span><button type="button" data-act="add">加註解</button></div></div>';
  }

  async function annotateAbbr(hit) {
    const range = hit.range.cloneRange();
    const anchor = getTextAnchor({ getRangeAt: () => range, toString: () => range.toString() });
    if (!userName) await promptUserName();
    addAnnotationFromSelection(anchor, range);
  }

  // A light background while the mouse is on a word that can be explained.
  function setupAbbrHover() {
    if (!(window.CSS && CSS.highlights && window.Highlight)) return;
    const page = document.getElementById('notePage');
    let last = null, frame = 0;
    const show = hit => {
      page.classList.toggle('on-abbr', !!hit);
      if (hit) CSS.highlights.set('mn-abbr', new Highlight(hit.range)); else CSS.highlights.delete('mn-abbr');
    };
    page.addEventListener('pointermove', e => {
      if (e.pointerType !== 'mouse') return;
      last = e;
      if (!frame) frame = requestAnimationFrame(() => { frame = 0; if (last) show(last.buttons ? null : abbrAt(last)); });
    });
    page.addEventListener('pointerleave', () => { last = null; show(null); });
  }

  function setupAnnotations() {
    // All annotations on the clicked words, including one that covers a longer phrase around them.
    const idsAt = mark => {
      const ids = [];
      for (let m = mark; m; m = m.parentElement.closest('.ann-mark')) ids.unshift(m.dataset.ann);
      return ids;
    };
    // Is the box open for exactly these words?
    const sameSpot = (ids, hit) => !!(ids.length || hit) && !annPop().hidden && !writing && ids.join() === popIds &&
      (hit ? !!popAbbr && !hit.range.compareBoundaryPoints(Range.START_TO_START, popAbbr.range) : !popAbbr);
    document.addEventListener('pointerdown', e => {
      const p = document.getElementById('annPop');
      if (!p || p.hidden || p.contains(e.target) || e.target.closest('#hlToast')) return;
      if (sameSpot(idsAt(e.target.closest('.ann-mark')), abbrAt(e))) return;   // the click below closes it
      closePop();
    });
    document.getElementById('notePage').addEventListener('click', e => {
      const mark = e.target.closest('.ann-mark'), hit = abbrAt(e);
      if ((!mark && !hit) || !window.getSelection().isCollapsed) return;
      if (e.target.closest('summary')) e.preventDefault();
      const ids = idsAt(mark);
      if (sameSpot(ids, hit)) hidePop(); else openAnn(ids, mark || hit.block, hit);
    });
    document.getElementById('annotationPanel').addEventListener('click', e => {
      const card = e.target.closest('.ann-card');
      if (card) goToAnnotation(Number(card.dataset.id));
    });
    annPop().addEventListener('click', e => {
      const btn = e.target.closest('[data-act]');
      if (!btn) return;
      const id = Number(btn.dataset.id);
      if (btn.dataset.act === 'edit') editAnnotation(id);
      else if (btn.dataset.act === 'add') annotateAbbr(popAbbr);
      else if (btn.dataset.act === 'delete') { btn.disabled = true; deleteAnnotation(id).finally(() => { btn.disabled = false; }); }
      else if (btn.dataset.act === 'save') saveAnnotation();
      else { dropDraft(); hidePop(); }
    });
    document.addEventListener('keydown', e => {
      if (e.isComposing || e.keyCode === 229) return;      // Enter / Esc belong to the input method
      const p = document.getElementById('annPop');
      if (e.key === 'Escape' && p && !p.hidden) closePop(true);
      else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && writing && p.contains(e.target)) { e.preventDefault(); saveAnnotation(); }
      else if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('.ann-mark, .ann-card')) { e.preventDefault(); e.target.click(); }
    });
    // Images that load late move the text, so the box follows it.
    const follow = () => { if (!annPop().hidden) placePop(); };
    window.addEventListener('resize', follow);
    new ResizeObserver(follow).observe(document.getElementById('notePage'));
  }

  init();
})();
