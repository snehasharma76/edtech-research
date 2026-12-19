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
  const x = { S: { u: 5 }, L: { d1: { date: 'd1', total: 4, events: [{ p: 'bloom', n: 4, t: 1 }], removed: [], u: 1 } } };
  assert.deepStrictEqual(L.mergeProgress(x, x), x);
});

test('GitHub file content round-trips with non-ASCII text', () => {
  const s = JSON.stringify({ t: 'Tutor — "CoPilot" é' });
  assert.strictEqual(b64dec(b64enc(s)), s);
});

console.log('\n' + ran + ' tests passed');
