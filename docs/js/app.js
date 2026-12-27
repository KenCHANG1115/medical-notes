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
    { key: 'zhaoAnatomy', merge: '老趙解剖學' },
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
    if (note.video_id) html += `<span><a href="https://www.youtube.com/watch?v=${encodeURIComponent(note.video_id)}" target="_blank" rel="noopener">▶ YouTube 影片</a></span>`;
    html += '</div>';
    if (note.sections && note.sections[0] && /^讀前說明/.test(note.sections[0].title)) html += legendHtml(note);
    if (window.MNQuiz) html += window.MNQuiz.noteButton(note.id);
    html += '</div>';

    note.sections.forEach((sec, idx) => {
      html += `<div class="note-section" data-sec="${idx}" id="sec-${idx}">`;
      html += `<h2>${esc(sec.title)}</h2>`;
      html += renderContent(sec.content);
      html += `<div class="img-container" id="img-sec-${idx}"></div>`;
      html += `<div class="img-dropzone" data-sec="${idx}">Drag & drop image here</div>`;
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
    tocKey = key;
    const toc = document.getElementById('noteToc');
    toc.querySelectorAll('.toc-link').forEach(l => l.classList.toggle('active', Number(l.dataset.sec) === secIdx));
    toc.querySelectorAll('.toc-sub').forEach(s => s.classList.toggle('show', Number(s.dataset.sec) === secIdx));
    toc.querySelectorAll('.toc-sublink').forEach(l => l.classList.toggle('active', l.dataset.target === subId));
    const el = toc.querySelector('.toc-sublink.active') || toc.querySelector('.toc-link.active');
    const panel = document.getElementById('rightPanel');
    if (!el || !panel.clientHeight) return;
    const r = el.getBoundingClientRect(), p = panel.getBoundingClientRect();
    if (r.top < p.top + 40 || r.bottom > p.bottom - 40) panel.scrollTop += r.top - p.top - p.height / 3;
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
    // Video notes: 〔mm:ss〕/〔h:mm:ss〕 → link to that second of the YouTube video.
    if (currentNote && currentNote.video_id) {
      const vid = encodeURIComponent(currentNote.video_id);
      s = s.replace(/〔((?:\d+:)?\d{1,2}:\d{2})〕/g, (m, ts) => {
        const sec = ts.split(':').reduce((acc, p) => acc * 60 + Number(p), 0);
        return `<a class="video-ts" href="https://www.youtube.com/watch?v=${vid}&t=${sec}s" target="_blank" rel="noopener">${m}</a>`;
      });
    }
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
      zone.addEventListener('click', () => {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = 'image/*';
        input.multiple = true;
        input.addEventListener('change', async () => {
          if (!input.files.length) return;
          if (!userName) await promptUserName();
          const secIdx = parseInt(zone.dataset.sec);
          for (const file of input.files) {
            await uploadImage(file, secIdx);
          }
        });
        input.click();
      });
    });
  }

  async function uploadImage(file, secIdx) {
    if (!supabaseClient || !currentNote) return;
    const ext = file.name.split('.').pop() || 'png';
    const path = `${currentNote.id}/${secIdx}/${Date.now()}.${ext}`;

    const zone = document.querySelector(`.img-dropzone[data-sec="${secIdx}"]`);
    if (zone) { zone.textContent = 'Uploading...'; zone.classList.add('uploading'); }

    const { error: uploadErr } = await supabaseClient.storage
      .from(IMAGE_BUCKET)
      .upload(path, file, { contentType: file.type });

    if (uploadErr) {
      if (zone) { zone.textContent = 'Upload failed'; zone.classList.remove('uploading'); }
      setTimeout(() => { if (zone) zone.textContent = 'Drag & drop image here'; }, 2000);
      return;
    }

    const caption = '';
    await supabaseClient.from('note_images').insert({
      note_id: currentNote.id,
      section_idx: secIdx,
      storage_path: path,
      caption: caption,
      user_name: userName,
    });

    if (zone) { zone.textContent = 'Drag & drop image here'; zone.classList.remove('uploading'); }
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
          if (!userName) await promptUserName();
          await addAnnotationFromSelection(anchor);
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

  function showToast(message) {
    let toast = document.getElementById('hlToast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'hlToast';
      toast.className = 'hl-toast';
      document.body.appendChild(toast);
    }
    toast.textContent = message;
    toast.classList.add('show');
    clearTimeout(toast.hideTimer);
    toast.hideTimer = setTimeout(() => toast.classList.remove('show'), 2500);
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
    const text = sel.toString().trim();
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
    if (selStart === -1) return { text, prefix: '', suffix: '', secIdx };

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

  // Wrap the occurrence of key.text whose surrounding text best matches the saved
  // prefix/suffix. Returns true if the text exists in root (even if it was already
  // highlighted), so the caller doesn't go looking elsewhere in the note.
  function highlightTextInNode(root, key, color, user) {
    const { flat, pieces } = flattenText(root);
    const text = key.text;
    const prefix = normContext(key.prefix), suffix = normContext(key.suffix);
    let found = false, bestIdx = -1, bestScore = -1;
    for (let i = flat.indexOf(text); i !== -1; i = flat.indexOf(text, i + 1)) {
      found = true;
      const before = normContext(flat.slice(Math.max(0, i - 80), i));
      const after = normContext(flat.slice(i + text.length, i + text.length + 80));
      // Exact adjacent match dominates; pair overlap breaks ties and handles edited text.
      const exact = commonSuffixLen(before, prefix) + commonPrefixLen(after, suffix);
      const fuzzy = bigramOverlap(before.slice(-(prefix.length + 10)), prefix) +
        bigramOverlap(after.slice(0, suffix.length + 10), suffix);
      const score = exact * 2 + fuzzy;
      if (score > bestScore) { bestScore = score; bestIdx = i; }
    }
    if (bestIdx === -1) return found;
    // The right spot is already covered (an old overlapping highlight): leave it rather
    // than moving this one to another occurrence of the same words.
    if (occurrenceHighlighted(pieces, bestIdx, bestIdx + text.length)) return true;

    const end = bestIdx + text.length;
    for (const p of pieces) {
      const len = p.node.textContent.length;
      const s = Math.max(bestIdx, p.start), e = Math.min(end, p.start + len);
      if (s >= e || !p.node.textContent.slice(s - p.start, e - p.start).trim()) continue;
      const range = document.createRange();
      range.setStart(p.node, s - p.start);
      range.setEnd(p.node, e - p.start);
      range.surroundContents(makeHighlightSpan(color, user, key));
    }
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

  // ── Annotation System (right sidebar) ──
  function showAnnotationInput(quoteText) {
    return new Promise(resolve => {
      const overlay = document.createElement('div');
      overlay.className = 'user-prompt-overlay';
      overlay.innerHTML = `<div class="user-prompt-box">
        <h2>Add Note</h2>
        <p style="font-style:italic;color:var(--text-muted);font-size:0.8rem;max-height:2.4em;overflow:hidden;margin-bottom:0.5rem;">"${esc(quoteText.slice(0, 80))}"</p>
        <textarea id="annInput" rows="3" placeholder="Your note..." style="width:100%;padding:0.5rem 0.75rem;border:1px solid var(--border);border-radius:4px;font-size:0.9rem;font-family:var(--font-sans);resize:vertical;margin-bottom:0.75rem;"></textarea>
        <br><button id="annSaveBtn" style="padding:0.5rem 1.5rem;border:none;border-radius:4px;background:var(--accent);color:#fff;cursor:pointer;font-size:0.9rem;margin-right:0.5rem;">Save</button>
        <button id="annCancelBtn" style="padding:0.5rem 1.5rem;border:1px solid var(--border);border-radius:4px;background:var(--bg-card);cursor:pointer;font-size:0.9rem;">Cancel</button>
      </div>`;
      document.body.appendChild(overlay);
      const input = document.getElementById('annInput');
      input.focus();
      document.getElementById('annSaveBtn').addEventListener('click', () => {
        const val = input.value.trim();
        overlay.remove();
        resolve(val || null);
      });
      document.getElementById('annCancelBtn').addEventListener('click', () => {
        overlay.remove();
        resolve(null);
      });
    });
  }

  async function addAnnotationFromSelection(anchor) {
    if (!anchor || anchor.secIdx < 0) return;

    const body = await showAnnotationInput(anchor.text);
    if (!body) return;

    if (supabaseClient) {
      await supabaseClient.from('annotations').insert({
        note_id: currentNote.id,
        section_idx: anchor.secIdx,
        anchor_text: anchor.text.slice(0, 500),
        anchor_prefix: anchor.prefix.slice(0, 100),
        anchor_suffix: anchor.suffix.slice(0, 100),
        body: body.trim(),
        user_name: userName,
      });
    }
    await loadAndShowAnnotations();
  }

  async function loadAndShowAnnotations() {
    const panel = document.getElementById('annotationPanel');
    if (!supabaseClient || !currentNote) {
      panel.innerHTML = '';
      return;
    }

    try {
      const { data } = await supabaseClient.from('annotations')
        .select('*')
        .eq('note_id', currentNote.id)
        .order('created_at', { ascending: true });

      // Nothing is shown until the note has annotations.
      let html = '';
      if (data && data.length) {
        html = `<h3>註解（${data.length}）</h3>`;
        for (const ann of data) {
          html += `<div class="ann-card" data-sec="${ann.section_idx}" data-anchor="${esc(ann.anchor_text.slice(0, 200))}" onclick="scrollToAnchor(this)">`;
          if (userName === ann.user_name) {
            html += `<button class="ann-delete" onclick="event.stopPropagation();deleteAnnotation(${ann.id})" title="Delete">&times;</button>`;
          }
          html += `<div class="ann-quote">${esc(ann.anchor_text.slice(0, 80))}</div>`;
          html += `<div class="ann-body">${esc(ann.body)}</div>`;
          html += `<div class="ann-meta">${esc(ann.user_name)} &middot; ${new Date(ann.created_at).toLocaleDateString()}</div>`;
          html += '</div>';
        }
      }
      panel.innerHTML = html;
    } catch {
      panel.innerHTML = '<h3>註解</h3><p style="font-size:0.78rem;color:var(--text-muted);">註解載入失敗，重新整理頁面可再試一次。</p>';
    }
  }

  window.scrollToAnchor = function(cardEl) {
    const secIdx = cardEl.dataset.sec;
    const anchor = cardEl.dataset.anchor;
    const sec = document.querySelector(`.note-section[data-sec="${secIdx}"]`);
    const findIn = root => {
      if (!root || !anchor) return null;
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      let node;
      while (node = walker.nextNode()) {
        if (node.textContent.indexOf(anchor.slice(0, 60)) !== -1) return node.parentElement;
      }
      return null;
    };

    let target = findIn(sec) || findIn(document.getElementById('notePage')) || sec;
    if (!target) return;

    document.body.classList.remove('toc-open');
    const top = target.getBoundingClientRect().top + window.scrollY - jumpOffset() - 12;
    window.scrollTo(0, top);
    window.dispatchEvent(new Event('scroll'));

    if (target !== sec) {
      target.classList.add('ann-flash');
      setTimeout(() => target.classList.remove('ann-flash'), 1500);
    }
  };

  window.deleteAnnotation = async function(annId) {
    if (!supabaseClient) return;
    await supabaseClient.from('annotations').delete().eq('id', annId);
    await loadAndShowAnnotations();
  };

  init();
})();
