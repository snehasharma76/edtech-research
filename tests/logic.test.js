// Run with: node tests/logic.test.js
const assert = require('assert');
const L = require('../tracker/logic.js');
const { PAPERS, DEFAULTS } = require('../tracker/papers.js');
const { b64enc, b64dec } = require('../tracker/sync.js');

const S = Object.assign({}, DEFAULTS, { pages: {}, pre: {} });
let ran = 0;
const test = (name, fn) => { fn(); ran++; console.log('ok  ' + name); };

test('papers have unique ids and note files', () => {
  assert.strictEqual(new Set(PAPERS.map(p => p.id)).size, PAPERS.length);
  assert.strictEqual(new Set(PAPERS.map(p => p.f)).size, PAPERS.length);
  const fs = require('fs');
  for (const p of PAPERS) assert.ok(fs.existsSync(__dirname + '/../notes/papers/' + p.f + '.md'), p.f);
});

test('Kestin comes before Bastani', () => {
  assert.ok(PAPERS.findIndex(p => p.id === 'kestin') < PAPERS.findIndex(p => p.id === 'bastani'));
});

test('pages spill over to the next paper', () => {
  const a = L.allocate(S, {}, 20, 'auto');
  assert.deepStrictEqual(a.out, [{ p: 'bloom', n: 13 }, { p: 'kestin', n: 7 }]);
  assert.strictEqual(a.left, 0);
});

test('a chosen paper goes first', () => {
  const a = L.allocate(S, {}, 5, 'bastani');
  assert.deepStrictEqual(a.out, [{ p: 'bastani', n: 5 }]);
});

test('finish dates at 10 and 20 pages a day', () => {
  const rm = L.readMap({}, {});
  const req = PAPERS.filter(p => !p.opt).reduce((s, p) => s + p.p, 0);
  assert.strictEqual(L.projection(S, rm, '2026-12-19', 10).days, Math.ceil(req / 10));
  assert.strictEqual(L.projection(S, rm, '2026-12-19', 20).days, Math.ceil(req / 20));
});

test('streak counts days at or above the minimum', () => {
  const logs = { '2026-12-16': { total: 10 }, '2026-12-17': { total: 12 }, '2026-12-18': { total: 3 }, '2026-12-19': { total: 10 }, '2026-12-20': { total: 11 } };
  assert.deepStrictEqual(L.streaks(logs, 10, '2026-12-20'), { cur: 2, best: 2, atRisk: false });
  assert.deepStrictEqual(L.streaks(logs, 10, '2026-12-21'), { cur: 2, best: 2, atRisk: true });
});

test('two devices that log the same day keep both entries', () => {
  const phone = { S: { u: 1 }, L: { '2026-12-20': { date: '2026-12-20', total: 10, events: [{ p: 'bloom', n: 10, t: 100 }], removed: [], u: 100 } } };
  const laptop = { S: { u: 2 }, L: { '2026-12-20': { date: '2026-12-20', total: 5, events: [{ p: 'bloom', n: 3, t: 200 }, { p: 'kestin', n: 2, t: 200 }], removed: [], u: 200 } } };
  const m = L.mergeProgress(phone, laptop);
  assert.strictEqual(m.L['2026-12-20'].total, 15);
  assert.strictEqual(m.S.u, 2);
});

test('an undone entry stays undone after a merge', () => {
  const a = { date: 'd', total: 10, events: [{ p: 'bloom', n: 10, t: 100 }], removed: [], u: 100 };
  const b = { date: 'd', total: 0, events: [], removed: ['100|bloom'], u: 300 };
  const m = L.mergeDay(a, b);
  assert.strictEqual(m.total, 0);
  assert.strictEqual(m.events.length, 0);
});

test('merging the same data twice changes nothing', () => {
  const x = { S: { u: 5 }, L: { d1: { date: 'd1', total: 4, events: [{ p: 'bloom', n: 4, t: 1 }], removed: [], u: 1 } }, M: { 'dec:bloom': { v: 'x', u: 3 } } };
  assert.deepStrictEqual(L.mergeProgress(x, x), x);
});

test('GitHub file content round-trips with non-ASCII text', () => {
  const s = JSON.stringify({ t: 'Tutor — "CoPilot" é' });
  assert.strictEqual(b64dec(b64enc(s)), s);
});


// ---- feature 1: reading ranges ----
test('F1: ranges show exact pages and spill into the next paper', () => {
  const rm = { bloom: 10 };
  assert.deepStrictEqual(L.rangesFor(S, rm, 10, 'auto'), [{ p: 'bloom', from: 11, to: 13 }, { p: 'kestin', from: 1, to: 7 }]);
  assert.deepStrictEqual(L.rangesFor(S, {}, 10, 'auto'), [{ p: 'bloom', from: 1, to: 10 }]);
});

// ---- feature 2 and 5: decisions and recall checks ----
const day = (s, n) => new Date(s + 'T12:00:00').getTime() + n * 864e5;
test('F2: a paper needs a non-empty decision', () => {
  assert.strictEqual(L.hasDecision({ 'dec:bloom': { v: 'Use guided hints', u: 1 } }, 'bloom'), true);
  assert.strictEqual(L.hasDecision({ 'dec:bloom': { v: '', u: 1 } }, 'bloom'), false);
  assert.strictEqual(L.hasDecision({}, 'bloom'), false);
});
test('F5: recall checks come due at 3 and 14 days', () => {
  const M = { 'dec:bloom': { v: 'x', u: day('2026-12-19', 0) } };
  assert.deepStrictEqual(L.reviewsDue(M, '2026-12-21'), []);
  assert.deepStrictEqual(L.reviewsDue(M, '2026-12-22').map(r => r.step), [3]);
  assert.deepStrictEqual(L.reviewsDue(M, '2027-01-02').map(r => r.step), [3, 14]);
});
test('F5: a finished check disappears and a pushed one waits', () => {
  const u = day('2026-12-19', 0);
  const M = { 'dec:bloom': { v: 'x', u }, 'rev:bloom:3': { v: 'done', u } };
  assert.deepStrictEqual(L.reviewsDue(M, '2026-12-23'), []);
  const M2 = { 'dec:bloom': { v: 'x', u }, 'rev:bloom:3': { v: '2026-12-25', u } };
  assert.deepStrictEqual(L.reviewsDue(M2, '2026-12-24'), []);
  assert.deepStrictEqual(L.reviewsDue(M2, '2026-12-25').map(r => r.step), [3]);
});

// ---- feature 4: focused reads ----
test('F4: focused reads point at real papers and are shorter than the full paper', () => {
  const { FOCUS } = require('../tracker/papers.js');
  for (const id in FOCUS) {
    const p = PAPERS.find(x => x.id === id);
    assert.ok(p, id);
    assert.ok(FOCUS[id].p < p.p, id + ' focus should be shorter');
    assert.ok(FOCUS[id].t.length > 20);
  }
  const S2 = Object.assign({}, S, { pages: { bastani: 25 } });
  assert.strictEqual(L.totalOf(S2, PAPERS.find(p => p.id === 'bastani')), 25);
});

// ---- feature 3: build tasks ----
test('F3: phases 1 to 3 have a build task, phase 4 has none', () => {
  const { BUILDS } = require('../tracker/papers.js');
  assert.ok(BUILDS[1] && BUILDS[2] && BUILDS[3]);
  assert.strictEqual(BUILDS[4], undefined);
});

// ---- feature 7: rest day and catch-up ----
test('F7: a rest day keeps the streak alive without adding to it', () => {
  const logs = { '2026-12-14': { total: 10 }, '2026-12-15': { total: 12 }, '2026-12-17': { total: 11 } };
  const skips = { '2026-12-16': true };
  assert.deepStrictEqual(L.streaks(logs, 10, '2026-12-17', skips), { cur: 3, best: 3, atRisk: false });
  assert.deepStrictEqual(L.streaks(logs, 10, '2026-12-17', {}), { cur: 1, best: 2, atRisk: false });
});
test('F7: a rest day today is not at risk', () => {
  const logs = { '2026-12-15': { total: 10 } };
  assert.deepStrictEqual(L.streaks(logs, 10, '2026-12-16', { '2026-12-16': true }), { cur: 1, best: 1, atRisk: false });
  assert.strictEqual(L.streaks(logs, 10, '2026-12-16', {}).atRisk, true);
});
test('F7: only one rest day per week', () => {
  const M = { 'skip:2026-12-16': { v: 1, u: 1 } }; // Wednesday
  assert.strictEqual(L.restDayThisWeek(M, '2026-12-18'), '2026-12-16');
  assert.strictEqual(L.restDayThisWeek(M, '2026-12-21'), null); // next Monday
  assert.strictEqual(L.restDayThisWeek({ 'skip:2026-12-16': { v: 0, u: 2 } }, '2026-12-18'), null);
});
test('F7: catch-up appears only when a full planned day behind, with two options', () => {
  const S3 = Object.assign({}, S, { startDate: '2026-12-10' });
  assert.strictEqual(L.catchUp(S3, { bloom: 13 }, '2026-12-10'), null);
  const c = L.catchUp(S3, { bloom: 13 }, '2026-12-14');
  assert.ok(c && c.behind >= 20 && c.paceNeeded > 20 && c.slipDate > c.end);
});
test('F7: re-planning from today removes the shortfall', () => {
  const S3 = Object.assign({}, S, { startDate: '2026-12-01' });
  const rm = { bloom: 13, kestin: 12, bastani: 30 }; // 55 pages read
  const start = L.replanStart(S3, rm, '2026-12-19');
  const gap = L.planGap(Object.assign({}, S3, { startDate: start }), rm, '2026-12-19');
  assert.ok(gap.diff >= 0 && gap.diff < 20, JSON.stringify(gap));
});

// ---- feature 8: weekly review ----
test('F8: week stats count this week only', () => {
  const logs = { '2026-12-13': { total: 50 }, '2026-12-14': { total: 12 }, '2026-12-15': { total: 5 }, '2026-12-16': { total: 20 } };
  const M = { 'dec:bloom': { v: 'Use hints', u: day('2026-12-15', 0) }, 'dec:kestin': { v: 'old', u: day('2026-12-08', 0) }, 'week:2026-12-14': { v: 'Run the eval', u: 1 } };
  const w = L.weekStats(S, logs, M, '2026-12-16');
  assert.strictEqual(w.start, '2026-12-14');
  assert.strictEqual(w.pages, 37);
  assert.strictEqual(w.daysHit, 2);
  assert.strictEqual(w.days, 3);
  assert.deepStrictEqual(w.decisions.map(d => d.id), ['bloom']);
  assert.strictEqual(w.nextPlan, 'Run the eval');
});

test('notes merge one record at a time, newest wins', () => {
  const m = L.mergeMap({ a: { v: 1, u: 1 }, b: { v: 'old', u: 1 } }, { b: { v: 'new', u: 2 }, c: { v: 3, u: 1 } });
  assert.deepStrictEqual(m, { a: { v: 1, u: 1 }, b: { v: 'new', u: 2 }, c: { v: 3, u: 1 } });
});

console.log('\n' + ran + ' tests passed');
