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
  let M = {};
  const drafts = {};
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
    o.readTime = /^([01]\d|2[0-3]):[0-5]\d$/.test(o.readTime) ? o.readTime : DEFAULTS.readTime;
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
  const MAP_KEY = /^(dec:[a-z0-9]+|rev:[a-z0-9]+:(3|14)|build:[1-4]|skip:\d{4}-\d{2}-\d{2}|week:\d{4}-\d{2}-\d{2})$/;
  function cleanMap(x) {
    const out = {}, ids = new Set(PAPERS.map(p => p.id));
    for (const k in (x || {})) {
      if (!MAP_KEY.test(k)) continue;
      if ((k.startsWith('dec:') || k.startsWith('rev:')) && !ids.has(k.split(':')[1])) continue;
      const r = x[k]; if (!r || typeof r !== 'object') continue;
      const v = typeof r.v === 'string' ? r.v.slice(0, 600) : (r.v === 1 || r.v === 0 ? r.v : null);
      if (v === null) continue;
      out[k] = { v, u: Number(r.u) || 0 };
    }
    return out;
  }
  function putM(k, v) { M[k] = { v, u: Date.now() }; persist(); render(); }
  function loadLocal() {
    try {
      const raw = localStorage.getItem(LS);
      if (raw) { const j = JSON.parse(raw); S = cleanSettings(j.S); L = cleanLogs(j.L); M = cleanMap(j.M); }
    } catch (e) { /* start fresh */ }
  }
  function saveLocal() {
    try { localStorage.setItem(LS, JSON.stringify({ S, L, M })); return true; }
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
        const remote = r.data ? { S: cleanSettings(r.data.S), L: cleanLogs(r.data.L), M: cleanMap(r.data.M) } : null;
        const merged = mergeProgress({ S, L, M }, remote);
        S = cleanSettings(merged.S); L = cleanLogs(merged.L); M = cleanMap(merged.M);
        saveLocal();
        if (remote && stable({ S: remote.S, L: remote.L, M: remote.M }) === stable({ S, L, M })) break;
        try {
          await syncPush(cfg, { v: 1, S, L, M, savedAt: new Date().toISOString() }, r.sha);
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
  const logDate = () => { const v = $('log-date').value; return /^\d{4}-\d{2}-\d{2}$/.test(v) && v <= todayStr() ? v : todayStr(); };
  function logPages(n, pref) {
    n = Math.floor(Number(n));
    if (!(n >= 1 && n <= 500)) { say('toast', 'Enter a whole number of pages from 1 to 500.', true); return; }
    const t = logDate(), now = Date.now();
    // When you pick a paper, the pages go to that paper only. "Next unfinished paper" may continue into the next one.
    const chosen = pref && pref !== 'auto';
    let a = allocate(S, readMap(L, S.pre), n, pref);
    if (chosen) {
      const only = a.out.filter(e => e.p === pref);
      const got = only.reduce((x, e) => x + e.n, 0);
      a = { out: only, left: n - got };
    }
    if (!a.out.length) { say('toast', chosen ? 'That paper is already finished. Pick another one.' : 'Every paper is finished. Nothing left to log.', true); return; }
    const day = L[t] || { date: t, total: 0, events: [], removed: [], u: 0 };
    for (const e of a.out) day.events.push({ p: e.p, n: e.n, t: now });
    day.total = day.events.reduce((s2, e) => s2 + e.n, 0);
    day.u = now;
    L[t] = day;
    persist(); render();
    const got = a.out.reduce((s2, e) => s2 + e.n, 0);
    const first = PAPERS.find(p => p.id === a.out[0].p).t;
    let m = 'Logged ' + got + ' page' + (got === 1 ? '' : 's') + ' to ' + first + (a.out.length > 1 ? ' and ' + (a.out.length - 1) + ' more' : '') + (t === todayStr() ? '' : ' on ' + nice(t)) + '.';
    if (a.left > 0) m += ' ' + a.left + ' extra did not fit' + (chosen ? ' in that paper. Log them to the next paper.' : ': every paper is finished.');
    say('toast', m);
    $('pages-in').value = '';
  }
  function undo() {
    const t = logDate(), d = L[t];
    if (!d || !d.events.length) return;
    // One tap can spill over two papers, so undo removes every entry made by that tap.
    const last = d.events[d.events.length - 1].t;
    const gone = d.events.filter(e => e.t === last);
    d.events = d.events.filter(e => e.t !== last);
    d.removed = (d.removed || []).concat(gone.map(eventKey));
    d.total = d.events.reduce((s2, x) => s2 + x.n, 0);
    d.u = Date.now();
    const n = gone.reduce((s2, x) => s2 + x.n, 0);
    persist(); render();
    say('toast', 'Removed ' + n + ' page' + (n === 1 ? '' : 's') + (t === todayStr() ? ' from today.' : ' from ' + nice(t) + '.'));
  }
  function removeEntry(date, key) {
    const d = L[date]; if (!d) return;
    const gone = d.events.filter(e => eventKey(e) === key);
    if (!gone.length) return;
    d.events = d.events.filter(e => eventKey(e) !== key);
    d.removed = (d.removed || []).concat(key);
    d.total = d.events.reduce((s2, x) => s2 + x.n, 0);
    d.u = Date.now();
    persist(); render();
    say('toast', 'Removed ' + gone[0].n + ' page' + (gone[0].n === 1 ? '' : 's') + ' from ' + (date === todayStr() ? 'today' : nice(date)) + '.');
  }
  function renderEntries(date) {
    const box = $('ents'), d = L[date];
    box.textContent = '';
    for (const id in (S.pre || {})) {
      const n = S.pre[id]; if (!(n > 0)) continue;
      const w = el('div', 'undated');
      w.append(el('span', null, n + ' page' + (n === 1 ? '' : 's') + ' of ' + SHORT[id] + ' have no date, so they do not count for your streak.'));
      const b = el('button', 'small', 'Count them on ' + (date === todayStr() ? 'today' : nice(date)));
      b.addEventListener('click', () => {
        const now = Date.now(), day = L[date] || { date, total: 0, events: [], removed: [], u: 0 };
        day.events.push({ p: id, n, t: now });
        day.total = day.events.reduce((x, e) => x + e.n, 0); day.u = now; L[date] = day;
        delete S.pre[id]; S.u = now; persist(); render();
        say('toast', n + ' pages of ' + SHORT[id] + ' now count on ' + (date === todayStr() ? 'today' : nice(date)) + '.');
      });
      w.append(b); box.append(w);
    }
    if (!d || !d.events.length) return;
    box.append(el('div', 'eyebrow', 'Logged ' + (date === todayStr() ? 'today' : 'on ' + nice(date))));
    for (const e of d.events) {
      const p = PAPERS.find(x => x.id === e.p), row = el('div', 'ent');
      row.append(el('span', null, e.n + ' page' + (e.n === 1 ? '' : 's') + ', ' + (p ? SHORT[p.id] : e.p)));
      const b = el('button', 'small', 'Remove'); b.setAttribute('aria-label', 'Remove ' + e.n + ' pages from ' + (p ? p.t : e.p));
      b.addEventListener('click', () => removeEntry(date, eventKey(e)));
      row.append(b); box.append(row);
    }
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

  function rangeText(list) {
    return list.map(r => SHORT[r.p] + ' ' + (r.from === r.to ? 'page ' + r.from : 'pages ' + r.from + ' to ' + r.to)).join(', then ');
  }
  function textarea(key, label, ph, saveLabel, onSave) {
    const w = el('div', 'decide');
    const lb = el('label', null, label); lb.htmlFor = 'ta-' + key;
    const ta = document.createElement('textarea');
    ta.id = 'ta-' + key; ta.maxLength = 600; ta.placeholder = ph; ta.value = drafts[key] != null ? drafts[key] : '';
    ta.addEventListener('input', () => { drafts[key] = ta.value; });
    const b = el('button', 'small', saveLabel);
    b.addEventListener('click', () => { const v = ta.value.trim(); if (!v) { ta.focus(); return; } delete drafts[key]; onSave(v); });
    const row = el('div', 'row'); row.append(b);
    w.append(lb, ta, row);
    return w;
  }

  function buildCard(ph, rm) {
    if (!BUILDS[ph]) return null;
    const need = PAPERS.filter(p => p.ph === ph && !p.opt);
    const ready = need.every(p => (rm[p.id] || 0) >= totalOf(S, p));
    const rec = M['build:' + ph], saved = rec && rec.v;
    const c = el('div', 'build' + (saved ? ' done' : ''));
    c.append(el('div', 'eyebrow', 'Build task, end of phase ' + ph), el('p', null, BUILDS[ph]));
    if (saved) {
      c.append(el('p', 'meta', 'Outcome: ' + saved));
    } else if (!ready) {
      c.append(el('p', 'meta', 'Unlocks when you finish the papers in this phase.'));
    } else {
      c.append(textarea('build' + ph, 'What happened? One or two lines.', 'e.g. Three rules written, saved in notes/', 'Save outcome', v => putM('build:' + ph, v)));
    }
    return c;
  }

  function renderRecall(t) {
    const box = $('recall'), due = reviewsDue(M, t).slice(0, 3);
    box.textContent = '';
    box.hidden = !due.length;
    if (!due.length) return;
    box.append(el('div', 'eyebrow', 'Recall check'), el('h2', null, 'Two minutes: what do you still remember?'));
    for (const r of due) {
      const p = PAPERS.find(x => x.id === r.id), d = el('div', 'rev');
      const a = el('a', null, p.t); a.href = p.u; a.target = '_blank'; a.rel = 'noopener';
      const h = el('div'); h.append(el('b', null, r.step + '-day check: '), a);
      const ul = el('ul'); for (const q of REVIEW_PROMPTS) ul.append(el('li', null, q));
      d.append(h, ul, el('div', 'why', 'Your decision was: ' + M['dec:' + r.id].v));
      const row = el('div', 'quick');
      const ok = el('button', 'primary small', 'I remembered it'); ok.addEventListener('click', () => putM('rev:' + r.id + ':' + r.step, 'done'));
      const no = el('button', 'small', 'Need to reread, ask again in 2 days'); no.addEventListener('click', () => putM('rev:' + r.id + ':' + r.step, addDays(t, 2)));
      row.append(ok, no); d.append(row); box.append(d);
    }
  }

  function renderCatch(rm, t) {
    const box = $('catchup'), c = catchUp(S, rm, t);
    box.textContent = '';
    box.hidden = !c;
    if (!c) return;
    box.append(el('h2', null, 'You are ' + c.behind + ' pages behind plan. That is fine.'));
    box.append(el('p', null, 'Pick one. Keeping only your ' + S.minPages + '-page minimum finishes on ' + niceY(projection(S, rm, t, S.minPages).date || t) + '.'));
    box.append(el('p', null, 'Keeping ' + S.plannedPace + ' pages a day from now finishes on ' + niceY(c.slipDate || t) + ', ' + Math.max(0, daysBetween(c.end, c.slipDate || c.end)) + ' days after the original ' + nice(c.end) + '.'));
    const row = el('div', 'quick');
    const a = el('button', 'primary small', 'Re-plan from today');
    a.addEventListener('click', () => setting(() => { S.startDate = replanStart(S, rm, t); }));
    row.append(a);
    if (c.paceNeeded && c.paceNeeded <= 60) {
      const b = el('button', 'small', 'Read ' + c.paceNeeded + ' a day to keep ' + nice(c.end));
      b.addEventListener('click', () => setting(() => { S.plannedPace = c.paceNeeded; }));
      row.append(b);
    }
    box.append(row);
  }

  function weekMarkdown(w) {
    const lines = ['# Weekly review, ' + nice(w.start) + ' to ' + nice(w.end), '',
      '- Pages read: ' + w.pages + ' (plan ' + w.target + ')',
      '- Days at or above minimum: ' + w.daysHit + ' of ' + w.days, '', '## Decisions this week'];
    if (w.decisions.length) for (const d of w.decisions) lines.push('- ' + SHORT[d.id] + ': ' + d.text); else lines.push('- None yet');
    lines.push('', '## Build tasks this week');
    if (w.builds.length) for (const b of w.builds) lines.push('- Phase ' + b.phase + ': ' + b.text); else lines.push('- None yet');
    lines.push('', '## Build or test next week', w.nextPlan || '-');
    return lines.join('\n');
  }
  function renderWeek(t) {
    const box = $('week'), w = weekStats(S, L, M, t);
    box.textContent = '';
    const grid = el('div', 'wk');
    const cell = (b, s2) => { const d = el('div'); d.append(el('b', null, b), el('small', null, s2)); grid.append(d); };
    cell(w.pages + ' / ' + w.target, 'pages read this week');
    cell(w.daysHit + ' of ' + w.days, 'days at or above minimum');
    cell(String(w.decisions.length), 'decisions written');
    box.append(grid);
    if (w.decisions.length) { const ul = el('ul', 'wk-list'); for (const d of w.decisions) ul.append(el('li', null, SHORT[d.id] + ': ' + d.text)); box.append(ul); }
    const key = 'week:' + w.start;
    if (drafts[key] == null && w.nextPlan) drafts[key] = w.nextPlan;
    box.append(textarea(key, 'What will you build or test next week?', 'e.g. Run 20 tutor replies through the rubric', 'Save plan', v => putM(key, v)));
    const row = el('div', 'quick'), cp = el('button', 'small', 'Copy review as markdown');
    cp.addEventListener('click', async () => {
      const txt = weekMarkdown(weekStats(S, L, M, todayStr()));
      try { await navigator.clipboard.writeText(txt); cp.textContent = 'Copied'; } catch (e) { cp.textContent = 'Copy failed'; }
      setTimeout(() => { cp.textContent = 'Copy review as markdown'; }, 2000);
    });
    row.append(cp); box.append(row);
  }

  function render() {
    const t = todayStr();
    const rm = readMap(L, S.pre);
    const skips = skipSet(M);
    const sk = streaks(L, S.minPages, t, skips);
    const todayN = (L[t] && L[t].total) || 0;
    const min = S.minPages, plan = Math.max(S.plannedPace, min);
    const restToday = !!skips[t];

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
    else if (restToday) { msg.className = 'msg safe'; msg.textContent = 'Rest day. Your streak is safe, and any pages you read still count.'; }
    else { msg.className = 'msg risk'; const need = min - todayN; msg.textContent = need + ' more page' + (need === 1 ? '' : 's') + ' keeps your ' + (sk.cur ? sk.cur + '-day ' : '') + 'streak.'; }
    $('log-min').textContent = 'Busy day: log ' + min + ' pages';
    const pref = $('paper-sel').value;
    const rg = $('range'); rg.textContent = '';
    const rMin = rangesFor(S, rm, Math.max(1, min - todayN), pref), rPlan = rangesFor(S, rm, Math.max(1, plan - todayN), pref);
    if (rMin.length && todayN < min) { const d = el('div'); d.append('To keep the streak: ', el('b', null, rangeText(rMin))); rg.append(d); }
    if (rPlan.length && todayN < plan && plan > min) { const d = el('div'); d.append('To hit your plan: ', el('b', null, rangeText(rPlan))); rg.append(d); }
    const cur = PAPERS.find(p => (rm[p.id] || 0) < totalOf(S, p));
    const now = $('now'); if (now) { now.textContent = ''; if (cur) now.append('Currently reading ', el('b', null, cur.t), ' (page ' + Math.min(rm[cur.id] || 0, totalOf(S, cur)) + ' of ' + totalOf(S, cur) + ').'); else now.textContent = 'Every paper is finished. Well done.'; }
    if (!rMin.length && !rPlan.length) rg.append(el('div', null, 'Every paper is finished. Well done.'));

    const gap = planGap(S, rm, t);
    const pct = gap.total ? Math.round(gap.read / gap.total * 100) : 0;
    const cnt = counted(S), doneN = cnt.filter(p => (rm[p.id] || 0) >= totalOf(S, p)).length;
    const decN = PAPERS.filter(p => hasDecision(M, p.id)).length;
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
    tile('Product decisions', decN + ' of ' + cnt.length, 'One for each finished paper');
    let sched, pill = null;
    if (gap.notStarted) sched = 'Starts ' + nice(S.startDate);
    else if (gap.diff >= 0) { sched = gap.diff === 0 ? 'On plan' : gap.diff + ' pages ahead'; pill = ['Ahead or on plan', 'good']; }
    else { sched = (-gap.diff) + ' pages behind'; pill = ['Catch up when you can', 'late']; }
    tile('Against your plan', sched, gap.notStarted ? 'Plan: ' + S.plannedPace + ' pages a day' : gap.expected + ' pages expected by today', pill);

    renderCatch(rm, t);
    renderRecall(t);

    const heat = $('heat'); heat.textContent = '';
    const dow = (parse(t).getDay() + 6) % 7, startMon = addDays(t, -dow - 49);
    for (let i = 0; i < 56; i++) {
      const d = addDays(startMon, i), n = (L[d] && L[d].total) || 0, c = el('div', 'cell');
      if (d > t) c.classList.add('fut');
      else if (n >= plan) c.classList.add('l3');
      else if (n >= min) c.classList.add('l2');
      else if (n > 0) c.classList.add('l1');
      else if (skips[d]) c.classList.add('skip');
      if (d === t) c.classList.add('tod');
      c.title = nice(d) + ': ' + n + ' page' + (n === 1 ? '' : 's') + (skips[d] ? ', rest day' : '');
      heat.append(c);
    }

    const due = dueDates(S), base = repoBase();
    const list = $('list'); list.textContent = '';
    let nextIdx = -1;
    PAPERS.forEach((p, i) => { if (nextIdx < 0 && (rm[p.id] || 0) < totalOf(S, p)) nextIdx = i; });
    const sel = $('paper-sel'), keep = sel.value;
    sel.textContent = '';
    const auto = el('option', null, 'Next unfinished paper (automatic)'); auto.value = 'auto'; sel.append(auto);
    let phase = 0, ol = null;
    const closePhase = () => { if (phase) { const b = buildCard(phase, rm); if (b) list.append(b); } };
    PAPERS.forEach((p, i) => {
      if (p.ph !== phase) {
        closePhase();
        phase = p.ph;
        const h = el('div', 'phase'); h.append(el('h3', null, 'Phase ' + phase + ': ' + PHASES[phase][0]), el('span', null, PHASES[phase][1]));
        list.append(h); ol = el('ol', 'papers'); list.append(ol);
      }
      const total = totalOf(S, p), read = Math.min(total, rm[p.id] || 0), done = read >= total;
      const decided = hasDecision(M, p.id);
      { const o = el('option', null, (i + 1) + '. ' + p.t + (done ? ' (finished)' : '')); o.value = p.id; if (done) o.disabled = true; sel.append(o); }
      const li = el('li', 'paper' + (done ? ' done' : '') + (i === nextIdx ? ' cur' : '') + (p.opt && !S.includeOptional ? ' off' : ''));
      li.append(el('div', 'num', done ? '\u2713' : String(i + 1)));
      const main = el('div');
      const ttl = el('div', 'ttl'), a = el('a', null, p.t); a.href = p.u; a.target = '_blank'; a.rel = 'noopener'; ttl.append(a);
      if (p.opt) ttl.append(el('span', 'tag', 'Optional'));
      const meta = el('div', 'meta', p.a + '. ' + p.w + ' ');
      if (base) { const n = el('a', null, 'Notes'); n.href = base + '/blob/main/notes/papers/' + p.f + '.md'; n.target = '_blank'; n.rel = 'noopener'; meta.append(n); }
      main.append(ttl, meta);
      const bar = el('div', 'bar'), f = el('i'); f.style.width = (total ? read / total * 100 : 0) + '%'; bar.append(f); main.append(bar);
      if (!done && read > 0) main.append(el('div', 'meta', 'Resume at page ' + (read + 1) + '.'));
      li.append(main);
      const side = el('div', 'side'), pg = el('div', 'pg');
      pg.append(el('b', null, String(read)), el('span', null, '/'));
      const inp = document.createElement('input');
      inp.type = 'number'; inp.min = '1'; inp.max = '999'; inp.value = total; inp.id = 'pg-' + p.id; inp.setAttribute('aria-label', 'Total pages in ' + p.t);
      inp.addEventListener('change', () => { const v = Math.floor(Number(inp.value)); if (v >= 1 && v <= 999) setting(() => { S.pages[p.id] = v; }); else inp.value = total; });
      pg.append(inp, el('span', null, p.est && !(S.pages && S.pages[p.id]) ? 'pages (~)' : 'pages')); side.append(pg);
      const st = el('div');
      if (done && !decided) st.append(el('span', 'pill need', 'Needs decision'));
      else if (done) st.append(el('span', 'pill good', 'Done'));
      else if (i === nextIdx) st.append(el('span', 'pill', read > 0 ? 'Reading' : 'Up next'));
      else if (read > 0) st.append(el('span', 'pill', 'In progress'));
      side.append(st);
      side.append(el('div', null, done ? '' : (due[p.id] ? 'Plan: finish by ' + nice(due[p.id]) : '')));
      if (!done) { const b = el('button', 'small', 'Read before I started'); b.addEventListener('click', () => setting(() => { S.pre[p.id] = (S.pre[p.id] || 0) + (total - read); })); side.append(b); }
      li.append(side);
      const fo = FOCUS[p.id];
      if (fo && !done) {
        const on = !!(S.pages && S.pages[p.id] === fo.p), w = el('div', 'focus');
        const b = el('button', 'small', on ? 'Read the full paper (' + p.p + ' pages)' : 'Focused read (' + fo.p + ' pages)');
        b.addEventListener('click', () => setting(() => { if (on) delete S.pages[p.id]; else S.pages[p.id] = fo.p; }));
        w.append(b, el('span', null, on ? fo.t : 'Long paper? Read only the parts that matter for your product.'));
        li.append(w);
      }
      if (done && decided && drafts['dec-edit-' + p.id] == null) {
        const w = el('div', 'decided'); w.append(el('b', null, 'Decision:'), el('span', null, M['dec:' + p.id].v));
        const e = el('button', 'small', 'Edit'); e.addEventListener('click', () => { drafts['dec-edit-' + p.id] = ''; drafts['dec' + p.id] = M['dec:' + p.id].v; render(); });
        w.append(e); li.append(w);
      } else if (done) {
        li.append(textarea('dec' + p.id, 'What will you change, test or build because of this paper?', 'e.g. Tutor never gives the final answer, it asks a guiding question first', 'Save decision', v => { delete drafts['dec-edit-' + p.id]; putM('dec:' + p.id, v); }));
      }
      ol.append(li);
    });
    closePhase();
    if ([...sel.options].some(o => o.value === keep)) sel.value = keep;
    list.append(el('p', 'foot', 'Plan dates assume ' + S.plannedPace + ' pages a day from ' + niceY(S.startDate) + '. Your daily minimum of ' + min + ' pages is what protects the streak.'));
    renderEntries(logDate());
    const ld = logDate(); $('undo').disabled = !(L[ld] && L[ld].events.length);
    $('undo').textContent = ld === t ? 'Undo last entry today' : 'Undo last entry on ' + nice(ld);
    const rd = restDayThisWeek(M, t), rb = $('rest');
    if (rd === t) { rb.textContent = 'Undo rest day'; rb.disabled = false; $('rest-note').textContent = 'Today is your rest day this week.'; }
    else if (rd) { rb.textContent = 'Use my rest day'; rb.disabled = true; $('rest-note').textContent = 'Rest day already used this week on ' + nice(rd) + '. It resets on Monday.'; }
    else { rb.textContent = 'Use my rest day'; rb.disabled = false; $('rest-note').textContent = 'One rest day a week keeps your streak without reading.'; }
    renderWeek(t);
  }

  function toggleRest() {
    const t = todayStr(), rd = restDayThisWeek(M, t);
    if (rd === t) putM('skip:' + t, 0);
    else if (!rd) putM('skip:' + t, 1);
  }

  function downloadIcs() {
    const [hh, mm] = (S.readTime || '08:00').split(':'), t = todayStr();
    const ymd = t.replace(/-/g, ''), start = ymd + 'T' + hh + mm + '00';
    const endMin = (Number(hh) * 60 + Number(mm) + 30) % 1440, end = ymd + 'T' + pad(Math.floor(endMin / 60)) + pad(endMin % 60) + '00';
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
    const url = location.href.split('#')[0];
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//edtech-research//reading tracker//EN', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT',
      'UID:reading-' + ymd + '@edtech-research', 'DTSTAMP:' + stamp, 'DTSTART:' + start, 'DTEND:' + end, 'RRULE:FREQ=DAILY',
      'SUMMARY:Read ' + S.minPages + ' pages (AI in education)', 'DESCRIPTION:Open the tracker and log your pages: ' + url, 'URL:' + url,
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Time to read', 'TRIGGER:-PT0M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'];
    const blob = new Blob([lines.join('\r\n') + '\r\n'], { type: 'text/calendar' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'reading-reminder.ics';
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    say('ics-toast', 'Downloaded. Open the file to add a daily reminder at ' + S.readTime + '.');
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
    const txt = JSON.stringify({ v: 1, S, L, M });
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
    M = mergeMap(M, cleanMap(j.M));
    S = cleanSettings(j.S); S.u = Date.now();
    initForm(); persist(); render();
    const n = Object.keys(R).length;
    say('bk-toast', n + ' day' + (n === 1 ? '' : 's') + ' and ' + Object.keys(cleanMap(j.M)).length + ' notes restored.');
  }

  // ---------- wiring ----------
  function initForm() {
    $('s-start').value = S.startDate; $('s-min').value = S.minPages; $('s-plan').value = S.plannedPace; $('s-opt').checked = !!S.includeOptional; $('s-time').value = S.readTime;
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
    $('rest').addEventListener('click', toggleRest);
    $('ics').addEventListener('click', downloadIcs);
    $('s-time').addEventListener('change', () => { const v = $('s-time').value; if (/^\d{2}:\d{2}$/.test(v)) setting(() => { S.readTime = v; }); else $('s-time').value = S.readTime; });
    $('paper-sel').addEventListener('change', render);
    $('log-date').addEventListener('change', () => { if (!$('log-date').value) $('log-date').value = todayStr(); render(); });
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

  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol) && location.hostname !== 'localhost') navigator.serviceWorker.register('sw.js').catch(() => {});
  if ((new Date().getDay() + 6) % 7 >= 4) { const wb = document.getElementById('week-box'); if (wb) wb.open = true; }
  $('log-date').value = todayStr(); $('log-date').max = todayStr(); $('log-date').min = addDays(todayStr(), -90);
  loadLocal(); initForm(); fillSyncForm(); renderResources(); bind(); render();
  if (Sync.ready()) syncNow(); else setSave('warn', 'Saved on this device only');
})();
