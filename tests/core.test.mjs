import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..'), txt = p => readFileSync(join(root, p), 'utf8'), J = p => JSON.parse(txt(p));
const K = await import('data:text/javascript;base64,' + Buffer.from(txt('assets/core.js')).toString('base64'));
const S = id => K.makeSeries(J(`data/coins/${id}.json`)), near = (a, b, t = 1e-6) => assert.ok(Math.abs(a / b - 1) < t, `${a} is not ${b}`);
const flat = (start, n, f = i => i + 1) => K.makeSeries({ id: 'x', start, p: Array.from({ length: n }, (_, i) => f(i)) });

test('slots and month-days round trip over all 366 days', () => {
  for (let s = 0; s < 366; s++) assert.equal(K.slotOf(K.mdOf(s)), s);
  assert.equal(K.mdOf(59), '02-29'); assert.equal(K.mdOf(365), '12-31'); assert.equal(K.mdOf(-1), '12-31');
});
test('reference closes for 24 December', () => {
  const ref = { btc: { 2017: 14026.3, 2018: 4040.05, 2021: 50783.8, 2022: 16837.6, 2023: 43097.8, 2024: 98637.7, 2025: 87625.7 }, avax: { 2020: 3.09566, 2021: 114.825, 2022: 11.6693, 2023: 47.8024, 2024: 41.1989, 2025: 12.1038 } };
  for (const c in ref) { const rows = K.yearRows(S(c), { md: '12-24' }); for (const y in ref[c]) near(rows.find(r => r.y === +y).p, ref[c][y], 1e-4); }
});
test('29 February: leap years only, or 28 February when asked, never a filled value', () => {
  const b = S('btc'), leap = K.yearRows(b, { md: '02-29' }), all = K.yearRows(b, { md: '02-29', feb28: true });
  assert.deepEqual(leap.map(r => r.y), [2012, 2016, 2020, 2024]); assert.equal(leap[1].vs, 2012);
  assert.equal(all.find(r => r.y === 2023).date, '2023-02-28'); assert.equal(all.find(r => r.y === 2024).date, '2024-02-29');
  assert.match(K.headline('BTC', leap, '29 February'), /on the leap day before/);
});
test('launch date: the first close counts, the day before does not exist', () => {
  const a = S('avax'); assert.equal(K.iso(a.start), '2020-09-23');
  assert.equal(K.yearRows(a, { md: '09-23' })[0].y, 2020); assert.equal(K.yearRows(a, { md: '09-22' })[0].y, 2021);
  assert.equal(K.yearRows(a, { md: '09-23' })[0].chg, undefined);
});
test('today: a live price is marked and stays out of the counts and the results', () => {
  const s = flat('2024-01-01', 700), live = { n: s.end + 1, p: 5000, t: 1 }, sel = { md: K.iso(live.n).slice(5) }, rows = K.yearRows(s, sel, live), r = rows[rows.length - 1];
  assert.equal(r.live, true); assert.equal(r.fromAth, 0); assert.ok(r.chg > 0);
  assert.equal(K.countMoves(rows).n, rows.length - 2); assert.ok(K.ifBought(s, rows).each.every(e => e.y !== r.y));
  assert.equal(K.yearRows(s, sel).length, rows.length - 1);
});
test('year boundary: 31 December and 1 January stay in their own years', () => {
  const s = flat('2021-12-30', 800), a = K.yearRows(s, { md: '12-31' }), b = K.yearRows(s, { md: '01-01' });
  assert.equal(a[0].date, '2021-12-31'); assert.equal(a[0].p, 2); assert.equal(b[0].date, '2022-01-01'); assert.equal(b[0].p, 3); assert.equal(a[1].p, 367);
});
test('a gap stays a gap: no price, no change, no result', () => {
  const s = flat('2022-01-01', 1200, i => (i === 365 ? null : 10)), rows = K.yearRows(s, { md: '01-01' });
  assert.equal(rows[1].gap, true); assert.equal(rows[1].p, null); assert.equal(rows[2].chg, undefined); assert.equal(K.ifBought(s, rows).each.length, 3);
});
test('a coin about one year old gives raw values and no median', () => {
  const s = flat('2025-12-01', 380), h = K.heat(s), o = K.overlay(s, { md: '12-10' }, 90);
  assert.ok(h.every(c => c.med === null)); assert.equal(o.mid, null); assert.equal(o.full, 1);
  assert.match(K.headline('NEW', K.yearRows(s, { md: '12-10' }), '10 December'), /in 1 of 1 year$/);
  assert.match(K.headline('NEW', K.yearRows(s, { md: '03-10' }), '10 March'), /one close on record/);
});
test('a coin that lost over 99 percent never shows 100 percent or $0.00', () => {
  const s = S('lunc'), rows = K.yearRows(s, { md: '04-05' }), r22 = rows.find(r => r.y === 2022), r23 = rows.find(r => r.y === 2023);
  assert.ok(r22.p > 100 && r23.p < .001); const t = K.pct(r23.chg); assert.notEqual(t, '-100.0%'); assert.match(t, /99\.9/); assert.match(K.price(r23.p), /^\$0\.000[1-9]/);
  assert.match(K.usd(K.ifBought(s, rows).worst.value), /^\$0\.0*[1-9]/);
});
test('number formats keep four significant digits at any size', () => {
  assert.equal(K.price(0.00000008964547), '$0.00000008965'); assert.equal(K.price(4040.046), '$4,040.05'); assert.equal(K.price(98637.73), '$98,638'); assert.equal(K.price(3.09566), '$3.096');
  assert.equal(K.price(0.0006328, 'BTC'), '0.0006328 BTC'); assert.equal(K.price(null), 'no data'); assert.equal(K.times(0.0005912), '0.00059x'); assert.equal(K.pct(-0.99999), '->99.99%'); assert.equal(K.usd(18950000), '$18.95M');
  for (let e = -12; e < 8; e++) assert.doesNotMatch(K.price(3.3 * 10 ** e), /^\$0\.?0*$/);
});
test('headline follows the data, ties included', () => {
  const mk = a => a.map((c, i) => ({ y: 2020 + i, p: 1, chg: c, vs: 2019 + i }));
  assert.match(K.headline('X', mk([undefined, .1, .1, -.1]), 'D'), /higher on D than a year earlier in 2 of 3 years/); assert.match(K.headline('X', mk([undefined, -.1, -.1]), 'D'), /lower .* in all 2 years/);
  assert.match(K.headline('X', mk([undefined, .1, -.1]), 'D'), /split on D: higher than a year earlier in 1 of 2 years, lower in 1/); assert.match(K.headline('X', mk([undefined, .1, .2]), 'Eid', true), /than on the one before/);
});
test('compare never re-bases a coin that started later', () => {
  const r = K.compare([S('btc'), S('avax')], { md: '12-24' }, 2015); assert.equal(r.start, 2020); assert.ok(r.lines.every(l => l.pts[0].x === 1 && l.pts[0].y === 2020));
  assert.equal(K.compare([S('matic'), S('luna2')], { md: '12-24' }).common.length > 0, true); assert.equal(K.compare([flat('2015-01-01', 100), flat('2020-01-01', 100)], { md: '02-01' }).start, null);
});
test('other units exist only where both prices exist', () => {
  const a = S('avax'), u = K.inUnit(a, S('btc')), n = K.dn('2023-12-24'); near(u.get(n), 47.8024 / 43097.8, 1e-5); assert.equal(u.start, a.start); assert.equal(K.inUnit(flat('2010-01-01', 50), a), null);
});
test('moving occasions use the table, at most one date a year, inside the right season', () => {
  const o = J('data/occasions.json'), by = Object.fromEntries(o.moving.map(m => [m.id, m]));
  for (const m of o.moving) { assert.match(m.url, /^https:/); for (const y in m.dates) assert.equal(m.dates[y].slice(0, 4), y); }
  assert.equal(by['eid-al-fitr'].dates[2024], '2024-04-10'); assert.equal(by.nowruz.dates[2024], '2024-03-20'); assert.equal(by['lunar-new-year'].dates[2023], '2023-01-22'); assert.equal(by['black-friday'].dates[2024], '2024-11-29'); assert.equal(by['oman-national-day'].dates[2025], '2025-11-20');
  const r = K.yearRows(S('btc'), { dates: by['black-friday'].dates }); assert.equal(r.find(x => x.y === 2021).date, '2021-11-26');
});
test('published files agree with each other', () => {
  const reg = J('data/registry.json').coins, list = J('data/coins.json').coins, last = J('data/last.json'); assert.equal(reg.length, list.length); assert.ok(reg.length >= 150);
  assert.equal(readdirSync(join(root, 'data/days')).length, 366); assert.equal(new Set(reg.map(c => c.llamaId)).size, reg.length);
  for (const c of reg) { const f = J(`data/coins/${c.id}.json`); assert.equal(f.start, c.first); const s = K.makeSeries(f); assert.equal(K.iso(s.end), c.last); assert.equal(last.p[c.id][1], s.get(s.end)); assert.ok(f.p.every(p => p === null || p > 0), c.id); }
  const d = J('data/days/12-24.json'); assert.equal(d.avax[0], 2020); near(d.avax[2], 114.825, 1e-4);
});
test('LUNC and the new LUNA are separate histories', () => { assert.equal(K.iso(S('luna2').start), '2022-05-28'); assert.ok(S('lunc').get(K.dn('2022-04-05')) > 100); assert.ok(S('lunc').get(K.dn('2022-06-05')) < .001); });
test('every event has a day, a year, a sentence and a link', () => { for (const e of J('data/events.json')) { assert.match(e.md, /^\d\d-\d\d$/); assert.ok(e.y >= 2008 && e.text.length > 15); assert.match(e.url, /^https:/); } });
test('public text has no long dashes and no exclamation marks', () => {
  for (const f of ['index.html', 'README.md', 'docs/DECISIONS.md', 'docs/DATE_RULE.md', 'data/events.json', 'data/occasions.json', 'data/coins.json', ...readdirSync(join(root, 'assets')).filter(x => x.endsWith('.js')).map(x => 'assets/' + x)]) if (existsSync(join(root, f))) assert.doesNotMatch(txt(f), /[\u2013\u2014]/, f);
  assert.doesNotMatch(txt('index.html').replace(/<!doctype/i, ''), /!(?=[\s<"])/);
});
