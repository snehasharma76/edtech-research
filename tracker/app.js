// Reading tracker UI. Needs papers.js, logic.js and sync.js to be loaded first.
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const todayStr = () => fmt(new Date());
  const nice = s => parse(s).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  const niceY = s => parse(s).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  const clone = o => JSON.parse(JSON.stringify(o));
  const LS = 'edtech-research-progress-v1';

  let S = Object.assign(clone(DEFAULTS), { pages: {}, pre: {}, u: 0 });
  let L = {};
  let armed = false, syncing = false, again = false, lastSync = 0, timer = null;

  function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function say(id, text, bad) { const t = $(id); t.textContent = text; t.className = 'toast' + (bad ? ' bad' : ''); }
  function setSave(kind, text) { $('save').className = 'save ' + kind; $('save-t').textContent = text; }

  // ---------- storage on this device ----------
  function num(v, lo, hi, d) { v = Math.floor(Number(v)); return v >= lo && v <= hi ? v : d; }
  function cleanSettings(x) {
    const o = Object.assign(clone(DEFAULTS), { pages: {}, pre: {}, u: 0 }, clone(x || {}));
    o.minPages = num(o.minPages, 1, 200, DEFAULTS.minPages);
    o.plannedPace = num(o.plannedPace, 1, 300, DEFAULTS.plannedPace);
    o.startDate = /^\d{4}-\d{2}-\d{2}$/.test(o.startDate) ? o.startDate : DEFAULTS.startDate;
    o.includeOptional = !!o.includeOptional;
    const pg = {}, pr = {};
    for (const p of PAPERS) {
      const a = num(o.pages && o.pages[p.id], 1, 999, 0); if (a) pg[p.id] = a;
      const b = num(o.pre && o.pre[p.id], 1, 999, 0); if (b) pr[p.id] = b;
    }
    o.pages = pg; o.pre = pr; o.u = Number(o.u) || 0;
    return o;
  }
  function cleanLogs(x) {
    const out = {}, ids = new Set(PAPERS.map(p => p.id));
    for (const d in (x || {})) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) continue;
      const src = x[d] || {}, events = [];
      for (const e of (src.events || [])) {
        const n = num(e.n, 1, 500, 0);
        if (ids.has(e.p) && n) events.push({ p: e.p, n, t: Number(e.t) || 0 });
      }
      const removed = (src.removed || []).filter(k => typeof k === 'string').slice(0, 500);
      out[d] = { date: d, total: events.reduce((s, e) => s + e.n, 0), events, removed, u: Number(src.u) || 0 };
    }
    return out;
  }
  function loadLocal() {
    try {
      const raw = localStorage.getItem(LS);
      if (raw) { const j = JSON.parse(raw); S = cleanSettings(j.S); L = cleanLogs(j.L); }
    } catch (e) { /* start fresh */ }
  }
  function saveLocal() {
    try { localStorage.setItem(LS, JSON.stringify({ S, L })); return true; }
    catch (e) { setSave('bad', 'Could not save on this device'); return false; }
  }
  function persist() {
    if (saveLocal() && !Sync.ready()) setSave('warn', 'Saved on this device only');
    scheduleSync();
  }

  // ---------- sync ----------
  function stable(o) {
    if (Array.isArray(o)) return '[' + o.map(stable).join(',') + ']';
    if (o && typeof o === 'object') return '{' + Object.keys(o).sort().map(k => JSON.stringify(k) + ':' + stable(o[k])).join(',') + '}';
    return JSON.stringify(o);
  }
  function scheduleSync() {
    if (!Sync.ready()) return;
    clearTimeout(timer);
    timer = setTimeout(syncNow, 1500);
  }
  async function syncNow() {
    if (!Sync.ready()) return;
    if (syncing) { again = true; return; }
    syncing = true;
    setSave('warn', 'Syncing');
    try {
      const cfg = Sync.get();
      for (let attempt = 0; attempt < 2; attempt++) {
        const r = await syncPull(cfg);
        const remote = r.data ? { S: cleanSettings(r.data.S), L: cleanLogs(r.data.L) } : null;
        const merged = mergeProgress({ S, L }, remote);
        S = cleanSettings(merged.S); L = cleanLogs(merged.L);
        saveLocal();
        if (remote && stable({ S: remote.S, L: remote.L }) === stable({ S, L })) break;
        try {
          await syncPush(cfg, { v: 1, S, L, savedAt: new Date().toISOString() }, r.sha);
          break;
        } catch (e) {
          if ((e.status === 409 || e.status === 422) && attempt === 0) continue;
          throw e;
        }
      }
      lastSync = Date.now();
      render();
      setSave('ok', 'Synced ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
      say('y-toast', 'Synced with ' + cfg.repo + '.');
    } catch (e) {
      setSave('bad', 'Sync failed. Progress is safe on this device.');
      say('y-toast', e.message || 'Sync failed.', true);
    } finally {
      syncing = false;
      if (again) { again = false; scheduleSync(); }
    }
  }
  function fillSyncForm() {
    const c = Sync.get();
    if (!c) return;
    $('y-repo').value = c.repo || ''; $('y-branch').value = c.branch || 'progress'; $('y-path').value = c.path || 'progress.json';
    $('y-token').placeholder = 'Saved on this device';
  }
  function connect() {
    const old = Sync.get() || {};
    const repo = $('y-repo').value.trim().replace(/^https:\/\/github\.com\//, '').replace(/\.git$/, '').replace(/\/$/, '');
    const branch = $('y-branch').value.trim() || 'progress';
    const path = $('y-path').value.trim() || 'progress.json';
    const token = $('y-token').value.trim() || old.token || '';
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) { say('y-toast', 'Enter the repo as owner/name, for example your-name/edtech-research.', true); return; }
    if (!token) { say('y-toast', 'Paste your token first.', true); return; }
    if (!/^[\w.\/-]+$/.test(path) || path.startsWith('/') || path.includes('..')) { say('y-toast', 'Use a simple file path such as progress.json.', true); return; }
    Sync.set({ repo, branch, path, token });
    $('y-token').value = '';
    fillSyncForm();
    say('y-toast', 'Connecting');
    syncNow();
  }
  function disconnect() {
    Sync.clear();
    $('y-token').value = ''; $('y-token').placeholder = 'github_pat_...';
    say('y-toast', 'Disconnected. Your progress stays on this device.');
    setSave('warn', 'Saved on this device only');
  }

  // ---------- actions ----------
  function logPages(n, pref) {
    n = Math.floor(Number(n));
    if (!(n >= 1 && n <= 500)) { say('toast', 'Enter a whole number of pages from 1 to 500.', true); return; }
    const a = allocate(S, readMap(L, S.pre), n, pref);
    if (!a.out.length) { say('toast', 'Every paper is finished. Nothing left to log.', true); return; }
    const t = todayStr(), now = Date.now();
    const day = L[t] || { date: t, total: 0, events: [], removed: [], u: 0 };
    for (const e of a.out) day.events.push({ p: e.p, n: e.n, t: now });
    day.total = day.events.reduce((s, e) => s + e.n, 0);
    day.u = now;
    L[t] = day;
    persist(); render();
    const got = a.out.reduce((s, e) => s + e.n, 0);
    const first = PAPERS.find(p => p.id === a.out[0].p).t;
    let m = 'Logged ' + got + ' page' + (got === 1 ? '' : 's') + ' to ' + first + (a.out.length > 1 ? ' and ' + (a.out.length - 1) + ' more' : '') + '.';
    if (a.left > 0) m += ' ' + a.left + ' extra did not fit: every paper is finished.';
    say('toast', m);
    $('pages-in').value = '';
  }
  function undo() {
    const t = todayStr(), d = L[t];
    if (!d || !d.events.length) return;
    // One tap can spill over two papers, so undo removes every entry made by that tap.
    const last = d.events[d.events.length - 1].t;
    const gone = d.events.filter(e => e.t === last);
    d.events = d.events.filter(e => e.t !== last);
    d.removed = (d.removed || []).concat(gone.map(eventKey));
    d.total = d.events.reduce((s, x) => s + x.n, 0);
    d.u = Date.now();
    const n = gone.reduce((s, x) => s + x.n, 0);
    persist(); render();
    say('toast', 'Removed ' + n + ' page' + (n === 1 ? '' : 's') + ' from today.');
  }
  function setting(fn) { fn(); S.u = Date.now(); persist(); render(); }

  // ---------- render ----------
  function repoBase() {
    const c = Sync.get();
    if (c && c.repo) return 'https://github.com/' + c.repo;
    const h = location.hostname;
    if (h.endsWith('.github.io')) { const r = location.pathname.split('/')[1]; if (r) return 'https://github.com/' + h.split('.')[0] + '/' + r; }
    return null;
  }

  function render() {
    const t = todayStr();
    const rm = readMap(L, S.pre);
    const sk = streaks(L, S.minPages, t);
    const todayN = (L[t] && L[t].total) || 0;
    const min = S.minPages, plan = Math.max(S.plannedPace, min);

    $('today-n').textContent = todayN;
    $('today-of').textContent = 'of ' + min + ' pages minimum';
    const scale = Math.max(plan, todayN, 1);
    $('fill').style.width = Math.min(100, todayN / scale * 100) + '%';
    $('meter').className = 'meter' + (todayN >= min ? ' hit' : '');
    $('tick-min').style.left = (min / scale * 100) + '%'; $('tick-min-l').textContent = 'Min ' + min;
    const tp = $('tick-plan');
    if (plan > min) { tp.style.display = ''; tp.style.left = (plan / scale * 100) + '%'; $('tick-plan-l').textContent = 'Plan ' + plan; $('tick-plan-l').style.transform = plan / scale > 0.85 ? 'translateX(-100%)' : 'translateX(-50%)'; } else tp.style.display = 'none';
    const msg = $('msg');
    if (todayN >= plan && plan > min) { msg.className = 'msg safe'; msg.textContent = 'Planned pace reached. Streak safe.'; }
    else if (todayN >= min) { msg.className = 'msg safe'; msg.textContent = 'Minimum done. Streak safe for today.'; }
    else { msg.className = 'msg risk'; const need = min - todayN; msg.textContent = need + ' more page' + (need === 1 ? '' : 's') + ' keeps your ' + (sk.cur ? sk.cur + '-day ' : '') + 'streak.'; }
    $('log-min').textContent = 'Busy day: log ' + min + ' pages';
    const cur = PAPERS.find(p => (rm[p.id] || 0) < totalOf(S, p));
    const now = $('now'); now.textContent = '';
    if (cur) now.append('Currently reading ', el('b', null, cur.t), ' (page ' + Math.min(rm[cur.id] || 0, totalOf(S, cur)) + ' of ' + totalOf(S, cur) + ').');
    else now.textContent = 'Every paper is finished. Well done.';

    const gap = planGap(S, rm, t);
    const pct = gap.total ? Math.round(gap.read / gap.total * 100) : 0;
    const cnt = counted(S), doneN = cnt.filter(p => (rm[p.id] || 0) >= totalOf(S, p)).length;
    const pm = projection(S, rm, t, S.minPages), pp = projection(S, rm, t, S.plannedPace);
    const tiles = $('tiles'); tiles.textContent = '';
    const tile = (label, big, sub, pill) => {
      const d = el('div', 'tile'); d.append(el('small', null, label), el('b', null, big), el('small', null, sub));
      if (pill) d.append(el('span', 'pill ' + pill[1], pill[0]));
      tiles.append(d);
    };
    tile('Overall', pct + '%', gap.read + ' of ' + gap.total + ' pages, ' + doneN + ' of ' + cnt.length + ' papers');
    tile('Finish at ' + min + ' pages a day', pm.date ? niceY(pm.date) : 'Done', pm.date ? pm.days + ' reading days left' : 'No pages left');
    tile('Finish at ' + S.plannedPace + ' pages a day', pp.date ? niceY(pp.date) : 'Done', pp.date ? pp.days + ' reading days left' : 'No pages left');
    tile('Streak', sk.cur + (sk.cur === 1 ? ' day' : ' days'), 'Best: ' + sk.best + (sk.best === 1 ? ' day' : ' days'), sk.atRisk && sk.cur > 0 ? ['Log today to keep it', 'late'] : null);
    let sched, pill = null;
    if (gap.notStarted) sched = 'Starts ' + nice(S.startDate);
    else if (gap.diff >= 0) { sched = gap.diff === 0 ? 'On plan' : gap.diff + ' pages ahead'; pill = ['Ahead or on plan', 'good']; }
    else { sched = (-gap.diff) + ' pages behind'; pill = ['Catch up when you can', 'late']; }
    tile('Against your plan', sched, gap.notStarted ? 'Plan: ' + S.plannedPace + ' pages a day' : gap.expected + ' pages expected by today', pill);

    const heat = $('heat'); heat.textContent = '';
    const dow = (parse(t).getDay() + 6) % 7, startMon = addDays(t, -dow - 49);
    for (let i = 0; i < 56; i++) {
      const d = addDays(startMon, i), n = (L[d] && L[d].total) || 0, c = el('div', 'cell');
      if (d > t) c.classList.add('fut');
      else if (n >= plan) c.classList.add('l3');
      else if (n >= min) c.classList.add('l2');
      else if (n > 0) c.classList.add('l1');
      if (d === t) c.classList.add('tod');
      c.title = nice(d) + ': ' + n + ' page' + (n === 1 ? '' : 's');
      heat.append(c);
    }

    const due = dueDates(S), base = repoBase();
    const list = $('list'); list.textContent = '';
    let nextIdx = -1;
    PAPERS.forEach((p, i) => { if (nextIdx < 0 && (rm[p.id] || 0) < totalOf(S, p)) nextIdx = i; });
    const sel = $('paper-sel'), keep = sel.value;
    sel.textContent = '';
    const auto = el('option', null, 'Next unfinished paper'); auto.value = 'auto'; sel.append(auto);
    let phase = 0, ol = null;
    PAPERS.forEach((p, i) => {
      if (p.ph !== phase) {
        phase = p.ph;
        const h = el('div', 'phase'); h.append(el('h3', null, 'Phase ' + phase + ': ' + PHASES[phase][0]), el('span', null, PHASES[phase][1]));
        list.append(h); ol = el('ol', 'papers'); list.append(ol);
      }
      const total = totalOf(S, p), read = Math.min(total, rm[p.id] || 0), done = read >= total;
      if (!done) { const o = el('option', null, (i + 1) + '. ' + p.t); o.value = p.id; sel.append(o); }
      const li = el('li', 'paper' + (done ? ' done' : '') + (i === nextIdx ? ' cur' : '') + (p.opt && !S.includeOptional ? ' off' : ''));
      li.append(el('div', 'num', done ? '\u2713' : String(i + 1)));
      const main = el('div');
      const ttl = el('div', 'ttl'), a = el('a', null, p.t); a.href = p.u; a.target = '_blank'; a.rel = 'noopener'; ttl.append(a);
      if (p.opt) ttl.append(el('span', 'tag', 'Optional'));
      const meta = el('div', 'meta', p.a + '. ' + p.w + ' ');
      if (base) { const n = el('a', null, 'Notes'); n.href = base + '/blob/main/notes/papers/' + p.f + '.md'; n.target = '_blank'; n.rel = 'noopener'; meta.append(n); }
      main.append(ttl, meta);
      const bar = el('div', 'bar'), f = el('i'); f.style.width = (total ? read / total * 100 : 0) + '%'; bar.append(f); main.append(bar);
      li.append(main);
      const side = el('div', 'side'), pg = el('div', 'pg');
      pg.append(el('b', null, String(read)), el('span', null, '/'));
      const inp = document.createElement('input');
      inp.type = 'number'; inp.min = '1'; inp.max = '999'; inp.value = total; inp.id = 'pg-' + p.id; inp.setAttribute('aria-label', 'Total pages in ' + p.t);
      inp.addEventListener('change', () => { const v = Math.floor(Number(inp.value)); if (v >= 1 && v <= 999) setting(() => { S.pages[p.id] = v; }); else inp.value = total; });
      pg.append(inp, el('span', null, p.est && !(S.pages && S.pages[p.id]) ? 'pages (~)' : 'pages')); side.append(pg);
      const st = el('div');
      if (done) st.append(el('span', 'pill good', 'Done'));
      else if (i === nextIdx) st.append(el('span', 'pill', read > 0 ? 'Reading' : 'Up next'));
      else if (read > 0) st.append(el('span', 'pill', 'In progress'));
      side.append(st);
      side.append(el('div', null, done ? '' : (due[p.id] ? 'Plan: finish by ' + nice(due[p.id]) : '')));
      if (!done) { const b = el('button', 'small', 'Already read'); b.addEventListener('click', () => setting(() => { S.pre[p.id] = (S.pre[p.id] || 0) + (total - read); })); side.append(b); }
      li.append(side); ol.append(li);
    });
    if ([...sel.options].some(o => o.value === keep)) sel.value = keep;
    list.append(el('p', 'foot', 'Plan dates assume ' + S.plannedPace + ' pages a day from ' + niceY(S.startDate) + '. Your daily minimum of ' + min + ' pages is what protects the streak.'));
    $('undo').disabled = !(L[t] && L[t].events.length);
  }

  function renderResources() {
    const ul = $('res');
    for (const r of RESOURCES) {
      const li = el('li'), a = el('a', null, r.t); a.href = r.u; a.target = '_blank'; a.rel = 'noopener';
      li.append(a, el('span', null, r.w)); ul.append(li);
    }
  }

  // ---------- backup box ----------
  async function copyProgress() {
    const txt = JSON.stringify({ v: 1, S, L });
    $('bk-text').value = txt;
    try { await navigator.clipboard.writeText(txt); say('bk-toast', 'Copied. Paste it into a note and keep it safe.'); }
    catch (e) { $('bk-text').focus(); $('bk-text').select(); say('bk-toast', 'Select the text in the box and copy it yourself.'); }
  }
  function restoreProgress() {
    let j;
    try { j = JSON.parse($('bk-text').value); if (!j || typeof j !== 'object' || !j.S || !j.L) throw 0; }
    catch (e) { armed = false; say('bk-toast', 'That text is not a progress backup. Paste the text you copied with Copy my progress.', true); return; }
    if (!armed) { armed = true; say('bk-toast', 'This adds the backed-up days and replaces your settings. Click Restore from text again to confirm.'); return; }
    armed = false;
    const R = cleanLogs(j.L);
    for (const d in R) L[d] = mergeDay(L[d], R[d]);
    S = cleanSettings(j.S); S.u = Date.now();
    initForm(); persist(); render();
    const n = Object.keys(R).length;
    say('bk-toast', n + ' day' + (n === 1 ? '' : 's') + ' restored.');
  }

  // ---------- wiring ----------
  function initForm() {
    $('s-start').value = S.startDate; $('s-min').value = S.minPages; $('s-plan').value = S.plannedPace; $('s-opt').checked = !!S.includeOptional;
  }
  function bind() {
    const pref = () => $('paper-sel').value;
    $('log-min').addEventListener('click', () => logPages(S.minPages, pref()));
    $('log-5').addEventListener('click', () => logPages(5, pref()));
    $('log-15').addEventListener('click', () => logPages(15, pref()));
    $('log-25').addEventListener('click', () => logPages(25, pref()));
    $('log-custom').addEventListener('click', () => logPages($('pages-in').value, pref()));
    $('pages-in').addEventListener('keydown', e => { if (e.key === 'Enter') logPages($('pages-in').value, pref()); });
    $('undo').addEventListener('click', undo);
    const nb = (id, key, lo, hi) => $(id).addEventListener('change', () => { const v = Math.floor(Number($(id).value)); if (v >= lo && v <= hi) setting(() => { S[key] = v; }); else $(id).value = S[key]; });
    nb('s-min', 'minPages', 1, 200); nb('s-plan', 'plannedPace', 1, 300);
    $('s-start').addEventListener('change', () => { const v = $('s-start').value; if (/^\d{4}-\d{2}-\d{2}$/.test(v)) setting(() => { S.startDate = v; }); else $('s-start').value = S.startDate; });
    $('s-opt').addEventListener('change', () => setting(() => { S.includeOptional = $('s-opt').checked; }));
    $('y-connect').addEventListener('click', connect);
    $('y-now').addEventListener('click', () => { if (!Sync.ready()) say('y-toast', 'Connect first.', true); else syncNow(); });
    $('y-off').addEventListener('click', disconnect);
    $('bk-copy').addEventListener('click', copyProgress);
    $('bk-restore').addEventListener('click', restoreProgress);
    $('bk-text').addEventListener('input', () => { armed = false; });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Sync.ready() && Date.now() - lastSync > 30000) syncNow(); });
  }

  loadLocal(); initForm(); fillSyncForm(); renderResources(); bind(); render();
  if (Sync.ready()) syncNow(); else setSave('warn', 'Saved on this device only');
})();
