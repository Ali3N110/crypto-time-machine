// Runs the page's own maths (assets/core.js) on the published files. Reads [{id, md}] from stdin, prints results as JSON.
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = readFileSync(join(root, 'assets/core.js'), 'utf8');
const K = await import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'));
const J = p => JSON.parse(readFileSync(join(root, 'data', p), 'utf8')), S = {}, get = id => S[id] ||= K.makeSeries(J(`coins/${id}.json`));
const last = J('last.json'), H = {};
const L = Object.fromEntries(Object.entries(last.p).map(([k, v]) => [k, { d: v[0], p: v[1] }]));

const out = JSON.parse(readFileSync(0, 'utf8')).map(({ id, md, feb28 }) => {
  const s = get(id), sel = { md, feb28 }, rows = K.yearRows(s, sel), b = K.ifBought(s, rows), o = K.overlay(s, sel, 90), c = K.compare([s, get('btc')], sel), cell = (H[id] ||= K.heat(s))[K.slotOf(md)];
  const day = J(`days/${md}.json`), un = Object.fromEntries(Object.entries(day).map(([k, v]) => [k, Object.fromEntries(v.slice(1).map((p, i) => [v[0] + i, p]))]));
  const y = 2023, lb = K.leaderboard(un, L, [id], y, last.asOf)[0], usd = K.inUnit(s, get('btc')), ur = usd && id !== 'btc' ? K.yearRows(usd, sel).map(r => [r.y, r.p]) : null;
  return {
    id, md, feb28, rows: rows.map(r => ({ y: r.y, p: r.p, chg: r.chg, fromAth: r.fromAth })), moves: K.countMoves(rows), head: K.headline(id, rows, md), mult: lb ? lb.x : null, inBtc: ur,
    bought: b && { value: b.value, invested: b.invested, median: b.median, mean: b.mean, best: b.best.y, worst: b.worst.y, wins: b.wins }, next90: o.lines.map(l => [l.y, l.done, l.end]), heat: { n: cell.n, med: cell.med },
    vsBtc: c.start ? { start: c.start, now: c.lines[0].now, pts: c.lines[0].pts.map(p => [p.y, p.x]) } : null,
  };
});
console.log(JSON.stringify(out));
