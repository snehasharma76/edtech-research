// Pure helpers for the reading tracker. No page access, so they run in the browser and in Node tests.
// Data shapes:
//   settings S = {startDate, minPages, plannedPace, includeOptional, readTime, pages:{id:n}, pre:{id:n}, u:ms}
//   logs L     = {'YYYY-MM-DD': {date, total, events:[{p,n,t}], removed:[key], u:ms}}
//   notes M    = {key: {v, u}}  small records, each merged on its own by newest u
//     dec:<paperId>        the product decision for a finished paper
//     rev:<paperId>:<3|14> recall check result: 'done', or a YYYY-MM-DD date it was pushed to
//     build:<phase>        outcome of the build task for a phase
//     skip:<YYYY-MM-DD>    1 when that day was used as the weekly rest day
//     week:<monday date>   what I plan to build or test next week
//   event key  = t + '|' + p   (tells devices which entries were undone)

const _lib = () => (typeof PAPERS !== 'undefined' ? { PAPERS, BUILDS } : require('./papers.js'));
const _papers = () => _lib().PAPERS;

const pad = n => String(n).padStart(2, '0');
const fmt = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const parse = s => { const a = s.split('-').map(Number); return new Date(a[0], a[1] - 1, a[2]); };
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return fmt(d); };
const daysBetween = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);
const totalOf = (S, p) => { const v = S.pages && S.pages[p.id]; return v > 0 ? v : p.p; };
const eventKey = e => e.t + '|' + e.p;
const weekStart = d => addDays(d, -((parse(d).getDay() + 6) % 7)); // Monday
const dateOfStamp = u => fmt(new Date(u));

function readMap(logs, pre) {
  const m = {};
  for (const id in (pre || {})) m[id] = pre[id] || 0;
  for (const d in logs) for (const e of (logs[d].events || [])) m[e.p] = (m[e.p] || 0) + e.n;
  return m;
}

// Split n pages over the papers in order. `pref` puts one paper first.
function allocate(S, rm, n, pref) {
  const order = _papers().slice();
  if (pref && pref !== 'auto') {
    const i = order.findIndex(p => p.id === pref);
    if (i > 0) order.unshift(order.splice(i, 1)[0]);
  }
  const out = [];
  let left = n;
  for (const p of order) {
    if (left <= 0) break;
    const r = Math.max(0, totalOf(S, p) - (rm[p.id] || 0));
    const take = Math.min(r, left);
    if (take > 0) { out.push({ p: p.id, n: take }); left -= take; }
  }
  return { out, left };
}

// Feature 1: the exact page ranges to read for n pages, for example bloom 11 to 13, then kestin 1 to 7.
function rangesFor(S, rm, n, pref) {
  return allocate(S, rm, n, pref).out.map(e => {
    const from = (rm[e.p] || 0) + 1;
    return { p: e.p, from, to: from + e.n - 1 };
  });
}

// Streak. A rest day neither adds to the streak nor breaks it.
function streaks(logs, min, today, skips) {
  const tot = d => (logs[d] && logs[d].total) || 0;
  const sk = d => !!(skips && skips[d]);
  const keys = Object.keys(logs).concat(Object.keys(skips || {})).filter(k => k <= today).sort();
  if (!keys.length) return { cur: 0, best: 0, atRisk: true };
  let run = 0, best = 0;
  for (let d = keys[0]; d < today; d = addDays(d, 1)) {
    if (tot(d) >= min) { run++; if (run > best) best = run; }
    else if (!sk(d)) run = 0;
  }
  let atRisk = false;
  if (tot(today) >= min) { run++; if (run > best) best = run; }
  else if (!sk(today)) atRisk = true;
  return { cur: run, best, atRisk };
}

const counted = S => _papers().filter(p => !p.opt || S.includeOptional);

function projection(S, rm, today, pace) {
  let rem = 0;
  for (const p of counted(S)) rem += Math.max(0, totalOf(S, p) - (rm[p.id] || 0));
  if (rem <= 0) return { rem: 0, days: 0, date: null };
  const days = Math.ceil(rem / pace);
  return { rem, days, date: addDays(today, days - 1) };
}

function dueDates(S) {
  const out = {};
  let cum = 0;
  for (const p of _papers()) {
    if (p.opt && !S.includeOptional) { out[p.id] = null; continue; }
    cum += totalOf(S, p);
    out[p.id] = addDays(S.startDate, Math.max(0, Math.ceil(cum / S.plannedPace) - 1));
  }
  return out;
}

function planGap(S, rm, today) {
  let total = 0, read = 0;
  for (const p of counted(S)) { total += totalOf(S, p); read += Math.min(totalOf(S, p), rm[p.id] || 0); }
  const dayN = Math.max(0, daysBetween(S.startDate, today) + 1);
  const expected = Math.min(total, dayN * S.plannedPace);
  return { total, read, expected, diff: read - expected, notStarted: dayN === 0 };
}

// ---- notes: decisions, recall checks, build tasks, rest days, weekly plans ----

const getM = (M, k) => (M && M[k]) || null;
const hasDecision = (M, id) => { const r = getM(M, 'dec:' + id); return !!(r && r.v); };

// Feature 5: recall checks come due 3 and 14 days after the decision was written.
const REVIEW_STEPS = [3, 14];
function reviewsDue(M, today) {
  const out = [];
  for (const k in (M || {})) {
    if (k.indexOf('dec:') !== 0 || !M[k].v) continue;
    const id = k.slice(4), finished = dateOfStamp(M[k].u);
    for (const step of REVIEW_STEPS) {
      const r = getM(M, 'rev:' + id + ':' + step);
      if (r && r.v === 'done') continue;
      const due = r && /^\d{4}-\d{2}-\d{2}$/.test(r.v) ? r.v : addDays(finished, step);
      if (due <= today) out.push({ id, step, due });
    }
  }
  return out.sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : a.step - b.step));
}

// Feature 7: one rest day per Monday-to-Sunday week.
function skipSet(M) {
  const s = {};
  for (const k in (M || {})) if (k.indexOf('skip:') === 0 && M[k].v === 1) s[k.slice(5)] = true;
  return s;
}
function restDayThisWeek(M, today) {
  const ws = weekStart(today), sk = skipSet(M);
  for (let i = 0; i < 7; i++) { const d = addDays(ws, i); if (sk[d]) return d; }
  return null;
}

// Feature 7: what to do when behind plan. Only shown when a full planned day behind.
function catchUp(S, rm, today) {
  const gap = planGap(S, rm, today);
  if (gap.notStarted || gap.diff > -S.plannedPace) return null;
  const rem = gap.total - gap.read;
  const dues = dueDates(S), list = counted(S);
  const end = dues[list[list.length - 1].id];
  const daysLeft = daysBetween(today, end) + 1;
  return {
    behind: -gap.diff,
    end,
    daysLeft,
    paceNeeded: daysLeft > 0 ? Math.ceil(rem / daysLeft) : null,
    slipDate: projection(S, rm, today, S.plannedPace).date
  };
}
// Move the start date so that today's plan matches the pages already read.
function replanStart(S, rm, today) {
  const read = planGap(S, rm, today).read;
  const dayN = Math.floor(read / S.plannedPace);
  return dayN <= 0 ? addDays(today, 1) : addDays(today, -(dayN - 1));
}

// Feature 8: the week so far.
function weekStats(S, L, M, today) {
  const ws = weekStart(today), we = addDays(ws, 6);
  let pages = 0, daysHit = 0, days = 0;
  for (let i = 0; i < 7; i++) {
    const d = addDays(ws, i);
    if (d > today) break;
    days++;
    const t = (L[d] && L[d].total) || 0;
    pages += t;
    if (t >= S.minPages) daysHit++;
  }
  const decisions = [], builds = [];
  for (const k in (M || {})) {
    const r = M[k];
    if (!r || !r.v) continue;
    const d = dateOfStamp(r.u);
    if (d < ws || d > we) continue;
    if (k.indexOf('dec:') === 0) decisions.push({ id: k.slice(4), text: r.v });
    if (k.indexOf('build:') === 0) builds.push({ phase: Number(k.slice(6)), text: r.v });
  }
  const plan = getM(M, 'week:' + ws);
  return { start: ws, end: we, pages, daysHit, days, target: S.plannedPace * 7, decisions, builds, nextPlan: plan ? plan.v : '' };
}

// ---- merging progress from two devices ----

// Combine the entries of one day from two devices. Undone entries stay undone.
function mergeDay(a, b) {
  if (!a) return b;
  if (!b) return a;
  const removed = new Set([...(a.removed || []), ...(b.removed || [])]);
  const seen = new Set();
  const events = [];
  for (const e of [...(a.events || []), ...(b.events || [])]) {
    const k = eventKey(e);
    if (removed.has(k) || seen.has(k)) continue;
    seen.add(k);
    events.push(e);
  }
  events.sort((x, y) => x.t - y.t);
  return {
    date: a.date || b.date,
    total: events.reduce((s, e) => s + e.n, 0),
    events,
    removed: [...removed],
    u: Math.max(a.u || 0, b.u || 0)
  };
}

// Notes merge one record at a time, newest wins.
function mergeMap(a, b) {
  const out = {};
  const keys = new Set([...Object.keys(a || {}), ...Object.keys(b || {})]);
  for (const k of keys) {
    const x = a && a[k], y = b && b[k];
    out[k] = !x ? y : !y ? x : ((y.u || 0) > (x.u || 0) ? y : x);
  }
  return out;
}

// Settings: the most recently changed copy wins. Days and notes are merged piece by piece.
function mergeProgress(local, remote) {
  if (!remote) return { S: local.S, L: local.L || {}, M: local.M || {} };
  const S = (remote.S && (remote.S.u || 0) > ((local.S && local.S.u) || 0)) ? remote.S : local.S;
  const L = {};
  const dates = new Set([...Object.keys(local.L || {}), ...Object.keys(remote.L || {})]);
  for (const d of dates) L[d] = mergeDay((local.L || {})[d], (remote.L || {})[d]);
  return { S, L, M: mergeMap(local.M, remote.M) };
}

if (typeof module !== 'undefined') {
  module.exports = { pad, fmt, parse, addDays, daysBetween, totalOf, eventKey, weekStart, dateOfStamp, readMap, allocate, rangesFor, streaks, counted, projection, dueDates, planGap, hasDecision, reviewsDue, REVIEW_STEPS, skipSet, restDayThisWeek, catchUp, replanStart, weekStats, mergeDay, mergeMap, mergeProgress };
}
