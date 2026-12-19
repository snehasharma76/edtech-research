// Pure helpers for the reading tracker. No page access, so they run in the browser and in Node tests.
// Data shapes:
//   settings S = {startDate, minPages, plannedPace, includeOptional, pages:{id:n}, pre:{id:n}, u:ms}
//   logs L     = {'YYYY-MM-DD': {date, total, events:[{p,n,t}], removed:[key], u:ms}}
//   event key  = t + '|' + p   (used to tell devices which entries were undone)

const _papers = () => (typeof PAPERS !== 'undefined' ? PAPERS : require('./papers.js').PAPERS);

const pad = n => String(n).padStart(2, '0');
const fmt = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const parse = s => { const a = s.split('-').map(Number); return new Date(a[0], a[1] - 1, a[2]); };
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return fmt(d); };
const daysBetween = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);
const totalOf = (S, p) => { const v = S.pages && S.pages[p.id]; return v > 0 ? v : p.p; };
const eventKey = e => e.t + '|' + e.p;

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

function streaks(logs, min, today) {
  const tot = d => (logs[d] && logs[d].total) || 0;
  let cur = 0, d = today, atRisk = false;
  if (tot(today) < min) { atRisk = true; d = addDays(today, -1); }
  while (tot(d) >= min) { cur++; d = addDays(d, -1); }
  let best = 0, run = 0, prev = null;
  for (const x of Object.keys(logs).sort()) {
    if (tot(x) >= min) { run = (prev && daysBetween(prev, x) === 1) ? run + 1 : 1; prev = x; if (run > best) best = run; }
  }
  return { cur, best: Math.max(best, cur), atRisk };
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

// Settings: the most recently changed copy wins. Days: merged one by one.
function mergeProgress(local, remote) {
  if (!remote) return local;
  const S = (remote.S && (remote.S.u || 0) > ((local.S && local.S.u) || 0)) ? remote.S : local.S;
  const L = {};
  const dates = new Set([...Object.keys(local.L || {}), ...Object.keys(remote.L || {})]);
  for (const d of dates) L[d] = mergeDay((local.L || {})[d], (remote.L || {})[d]);
  return { S, L };
}

if (typeof module !== 'undefined') {
  module.exports = { pad, fmt, parse, addDays, daysBetween, totalOf, eventKey, readMap, allocate, streaks, counted, projection, dueDates, planGap, mergeDay, mergeProgress };
}
