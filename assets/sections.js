// Sections below the first view. Each one draws only when it is near the screen, and again when the state changes.
import * as K from './core.js';
import { h, lineChart, table } from './charts.js';
import { S, D, set, sel, md, dayText, coin, series, load, cur, rowsNow, liveOf, pickCoin, turnTo, openPicker, icon, move, today } from './app.js';

const $ = id => document.getElementById(id);
// Four validated hues. A coin keeps its hue wherever it appears next to the usual partners.
const HUES = ['#D9472B', '#A86A00', '#1557C0', '#0E8F72'], HOME = { avax: 0, btc: 1, eth: 2, sol: 3 };
export function hues(ids) { const out = {}, free = new Set([0, 1, 2, 3]); for (const i of ids) if (i in HOME) { out[i] = HUES[HOME[i]]; free.delete(HOME[i]); } for (const i of ids) if (!out[i]) { const k = [...free][0]; free.delete(k); out[i] = HUES[k]; } return out; }
const yrs = n => `${n} ${n === 1 ? 'year' : 'years'}`;
const btn = (text, on, fn, extra = {}) => h('button', { type: 'button', 'aria-pressed': String(on), onclick: fn, ...extra }, text);
const seg = (label, ...b) => h('div', { class: 'seg', role: 'group', 'aria-label': label }, ...b);
const drop = (label, value, opts, fn) => { const s = h('select', { onchange: e => fn(e.target.value) }, opts.map(([v, t]) => h('option', { value: v }, t))); s.value = value; return h('label', {}, label + ' ', s); };
const on = () => (S.occ ? dayText() : K.dayName(md()));
const seen = new Map();

// ---------- price by year ----------
let mainChart = null;
async function chart(el) {
  const c = cur(), sy = coin(S.c)[1], rows = rowsNow(), ok = rows.filter(r => r.p !== null), y0 = rows.length ? rows[0].y : 2020, y1 = rows.length ? rows[rows.length - 1].y : 2026;
  const box = h('div'), log = S.log;
  const pts = rows.map(r => [r.y, r.p]), hi = ok.reduce((a, r) => (!a || r.p > a.p ? r : a), null), lo = ok.reduce((a, r) => (!a || r.p < a.p ? r : a), null);
  const lab = ok.length <= 8 ? ok : [...new Set([ok[0], hi, lo, ok[ok.length - 1]])].sort((a, b) => a.y - b.y);
  mainChart = () => lineChart(box, {
    label: `${sy} price on ${on()} by year`, height: 340, log, x: [y0 - .3, y1 + .3], xticks: Array.from({ length: y1 - y0 + 1 }, (_, i) => [y0 + i, String(y0 + i)]), fmt: v => K.price(v, c.unit).replace(/\.0+(?=$| )/, ''), mark: S.mark,
    series: [{ name: sy, color: '#161A2B', width: 2, pts, dots: true, open: rows.filter(r => r.live).map(r => r.y) }], labels: lab.map(r => { const i = ok.indexOf(r), a = ok[i - 1], b = ok[i + 1]; return [r.y, r.p, K.price(r.p, c.unit), (!a || a.p > r.p) && (!b || b.p > r.p) && ok.length > 1]; }),
    tip: y => { const r = rows.find(x => x.y === y); return r && [K.niceDate(r.date), (r.live ? 'Latest price ' : 'Close ') + K.price(r.p, c.unit), r.chg === undefined ? 'No close a year earlier' : `${K.pct(r.chg)} against ${r.vs}`, r.fromAth === 0 ? 'Highest close so far' : `${K.pct(r.fromAth, false)} below its high then`]; },
  });
  const [fng, ev] = await Promise.all([load('data/fng.json').catch(() => null), load('data/events.json').catch(() => [])]);
  const mood = [];
  if (fng) { const f0 = K.dn(fng.start), dates = K.datesFor(sel(), 2018, +K.iso(today()).slice(0, 4)); for (const y in dates) { const v = fng.v[K.dn(dates[y]) - f0]; if (v !== null && v !== undefined) mood.push([y, v]); } }
  const today_ = ev.filter(e => e.md === md());
  el.replaceChildren(
    h('h2', {}, `${sy} on ${on()}, year by year`),
    h('div', { class: 'ctl' }, seg('Scale', btn('Linear', !log, () => set({ log: false })), btn('Log', log, () => set({ log: true }))), rows.some(r => r.live) ? h('span', { class: 'fine', style: 'margin:0' }, 'The hollow dot is the latest price, not a close') : null),
    h('div', { class: 'two' }, h('div', {}, box, table(['Date', 'Price', 'Change on year', 'Below high then'], rows.map(r => [K.niceDate(r.date) + (r.live ? ' (latest)' : ''), r.p === null ? 'no price' : K.price(r.p, c.unit), r.chg === undefined ? '' : K.pct(r.chg), r.fromAth === undefined ? '' : K.pct(r.fromAth)]))),
      h('div', { class: 'aside' },
        h('div', {}, h('h3', {}, 'On this day in crypto'), today_.length ? h('ul', { class: 'ev' }, today_.map(e => h('li', {}, h('b', {}, String(e.y)), h('span', {}, e.text + ' ', h('a', { href: e.url }, 'Source'))))) : h('p', { class: 'fine' }, 'No verified event on file for this day. Red dots on the wheel mark the days that have one.')),
        h('div', {}, h('h3', {}, 'Fear and Greed Index on this day'), mood.length ? h('ul', { class: 'mood' }, mood.map(([y, v]) => h('li', {}, h('b', {}, y), h('span', { class: 'trk' }, h('i', { style: `width:${v}%` })), h('span', {}, `${v} ${K.fgLabel(v).toLowerCase()}`)))) : h('p', { class: 'fine' }, 'No value for this day'), h('p', { class: 'fine' }, 'Source: ', h('a', { href: 'https://alternative.me/crypto/fear-and-greed-index/' }, 'alternative.me'), ', since February 2018. It rates the Bitcoin market from 0, extreme fear, to 100, extreme greed.')))));
  mainChart();
}
export const mark = () => { if (mainChart && seen.get('s-chart') === 'fresh') { const c = mainChart; c.redraw ? c.redraw() : c(); } };

// ---------- if you bought ----------
async function bought(el) {
  const s = D.series[S.c], sy = coin(S.c)[1], b = K.ifBought(s, K.yearRows(s, sel())), title = h('h2', {}, `If you bought $100 of ${sy} on ${on()}`);
  if (!b) { el.replaceChildren(title, h('p', { class: 'empty' }, 'No completed year for this day yet')); return; }
  const lx = b.each.map(e => Math.log10(e.x)), lo = Math.min(0, ...lx), hi = Math.max(0, ...lx), span = hi - lo || 1, z = -lo / span * 100;
  const stat = (t, v, n) => h('div', {}, h('dt', {}, t), h('dd', {}, v, h('small', {}, n)));
  el.replaceChildren(title,
    h('p', { class: 'sub' }, `Value of each $100 at the last complete close, ${K.niceDate(b.lastDate)} (${K.price(b.last)}). ${b.wins} of ${yrs(b.each.length)} ended above $100.`),
    h('dl', { class: 'stats' }, stat('Best year to buy', K.usd(b.best.value), `bought ${K.niceDate(b.best.date)} at ${K.price(b.best.p)}`), stat('Worst year to buy', K.usd(b.worst.value), `bought ${K.niceDate(b.worst.date)} at ${K.price(b.worst.p)}`), stat(`$100 every year, ${K.usd(b.invested).replace(".00", "")} in`, K.usd(b.value), `${times(b.x)} the money, over ${yrs(b.each.length)}`), stat('Median year', K.usd(b.median), `average ${K.usd(b.mean)}`)),
    h('ul', { class: 'bars', style: `--z:${z}%` }, b.each.map((e, i) => { const x = (lx[i] - lo) / span * 100; return h('li', {}, h('b', {}, String(e.y)), h('span', { class: 'trk' }, h('i', { class: e.x < 1 ? 'neg' : '', style: `left:${Math.min(x, z)}%;width:max(2px, ${Math.abs(x - z)}%)` })), h('span', { class: 'v' }, K.usd(e.value) + ' ', h('small', {}, (e.x > 1 ? '\u25B2 ' : e.x < 1 ? '\u25BC ' : '') + times(e.x)))); })),
    h('p', { class: 'fine' }, 'The vertical line is $100, break even. Bars use a log scale. Fees, taxes and staking rewards are left out. One early year can dominate the average, so read the median beside it.'));
}
const times = K.times;

// ---------- compare ----------
const vsList = () => (S.vs || ['btc', 'eth', 'sol'].filter(i => i !== S.c).slice(0, 2));
export async function multiples(el, ids, from, opts = {}) {
  const list = await Promise.all(ids.map(series)), r = K.compare(list, sel(), from);
  if (!r.common.length) { el.replaceChildren(h('p', { class: 'empty' }, 'These coins share no year with a close on this day')); return r; }
  const yN = Math.max(...r.lines.flatMap(l => l.pts.map(p => p.y))), nowX = +K.iso(K.dn(D.asOf)).slice(0, 4) + (K.dn(D.asOf) - K.dn(D.asOf.slice(0, 4) + '-01-01')) / 366 - S.slot / 366;
  const tint = hues(ids), lines = r.lines.map(l => { const m = new Map(l.pts.map(p => [p.y, p.x])), pts = []; for (let y = r.start; y <= yN; y++) pts.push([y, m.has(y) ? m.get(y) : null]); const live = l.nowDate === D.asOf && nowX > yN + .02; if (live) pts.push([nowX, l.now]); return { id: l.id, pts, now: l.now, live, color: tint[l.id], name: coin(l.id)[1], date: l.nowDate }; });
  const box = h('div'); el.replaceChildren(box);
  lineChart(box, {
    label: `Multiples since ${on()} ${r.start}`, height: opts.height || 340, log: true, x: [r.start, Math.max(yN, nowX) || r.start + 1], xticks: Array.from({ length: yN - r.start + 1 }, (_, i) => [r.start + i, String(r.start + i)]), fmt: v => times(v).replace(/\.0+x/, 'x').replace(/(\.\d*?)0+x/, '$1x'), ref: { v: 1 },
    series: lines.map(l => ({ name: l.name, color: l.color, pts: l.pts, dots: true, open: l.live ? [nowX] : [], end: `${l.name} ${times(l.pts.filter(p => p[1] !== null).pop()[1])}` })),
    tip: x => [x === nowX ? `Last close, ${K.niceDate(D.asOf)}` : `${on()} ${x}`, ...lines.map(l => { const p = l.pts.find(q => q[0] === x); return `${l.name} ${p && p[1] !== null ? times(p[1]) : 'no price'}`; })],
  });
  el.append(table(['Coin', ...Array.from({ length: yN - r.start + 1 }, (_, i) => String(r.start + i)), 'Last close'], lines.map(l => [l.name, ...l.pts.filter(p => Number.isInteger(p[0])).map(p => (p[1] === null ? 'no price' : times(p[1]))), times(l.now)])));
  return r;
}
async function compare(el) {
  const vs = vsList(), ids = [S.c, ...vs], box = h('div'), ctl = h('div', { class: 'ctl' });
  const keys = h('div', { class: 'legend' }, ids.map((id, i) => h('span', { class: 'key' }, h('i', { style: `background:${hues(ids)[id]}` }), coin(id)[1], i ? h('button', { type: 'button', 'aria-label': `Remove ${coin(id)[1]}`, onclick: () => set({ vs: vs.filter(x => x !== id) }) }, icon('x')) : null)), ids.length < 4 ? h('button', { type: 'button', class: 'btn', onclick: () => openPicker(id => set({ vs: [...vs, id] }), ids) }, icon('plus'), 'Add a coin') : null);
  const r = await multiples(box, ids, S.from || 0);
  if (r.common.length) ctl.append(keys, drop('Start in', String(r.start), r.common.map(y => [y, y]), v => set({ from: +v }))); else ctl.append(keys);
  el.replaceChildren(h('h2', {}, `Compare coins from ${on()}${r.start ? ' ' + r.start : ''}`), h('p', { class: 'sub' }, r.start ? `Each line starts at 1x at the close of ${on()} ${r.start}, a year in which every coin here has a price. 2x means the price doubled. In USD, log scale.` : 'Pick coins that were trading in the same years.'), ctl, box, r.common.length ? h('p', { class: 'fine' }, `First shared year: ${r.common[0]}. Hollow dots show the last complete close, ${K.niceDate(D.asOf)}.`) : null);
}

// ---------- overlay ----------
let focusYear = null;
async function next(el) {
  const s = D.series[S.c], sy = coin(S.c)[1], o = K.overlay(s, sel(), S.hz), box = h('div'), leg = h('div', { class: 'legend' });
  const title = h('h2', {}, `What ${sy} did in the ${S.hz} days after ${on()}`);
  if (!o.lines.length) { el.replaceChildren(title, h('p', { class: 'empty' }, 'No completed days after this date yet')); return; }
  if (!o.lines.some(l => l.y === focusYear)) focusYear = o.lines[o.lines.length - 1].y;
  const ends = o.lines.filter(l => l.done && l.end !== null).map(l => l.end), up = ends.filter(e => e > 100).length;
  const draw = () => {
    const f = o.lines.find(l => l.y === focusYear), pts = l => l.v.map((v, k) => [k, v]);
    lineChart(box, {
      label: `${sy} indexed to 100 on ${on()}, next ${S.hz} days`, height: 360, log: true, x: [0, S.hz], xticks: (S.hz === 365 ? [0, 60, 120, 180, 240, 300, 365] : S.hz === 90 ? [0, 15, 30, 45, 60, 75, 90] : [0, 5, 10, 15, 20, 25, 30]).map(d => [d, d ? `+${d}` : 'day 0']), fmt: v => K.price(v, '').trim().replace(/\.0+$/, ''), ref: { v: 100 },
      series: [...o.lines.filter(l => l !== f).map(l => ({ name: l.y, color: '#8A8FA3', width: 1.25, fade: .7, dash: l.done ? null : '4 4', pts: pts(l) })), ...(o.mid ? [{ name: 'Median', color: '#161A2B', width: 2.5, pts: o.mid.map((v, k) => [k, v]), end: 'Median' }] : []), { name: f.y, color: '#D9472B', width: 2.5, dash: f.done ? null : '5 4', pts: pts(f), end: String(f.y) }],
      tip: k => { const d = K.iso(K.dn(f.date) + k), v = f.v[k]; return [`Day ${k}`, `${f.y}: ${v === undefined || v === null ? 'no close yet' : `${v.toFixed(1)} (${K.niceDate(d)})`}`, ...(o.mid && o.mid[k] !== null ? [`Median of ${yrs(o.full)}: ${o.mid[k].toFixed(1)}`] : [])]; },
    });
    leg.replaceChildren(...o.lines.map(l => h('button', { type: 'button', class: 'btn' + (l.y === focusYear ? ' on' : ''), 'aria-pressed': String(l.y === focusYear), onclick: () => { focusYear = l.y; draw(); } }, l.y + (l.done ? '' : ' unfinished'))));
  };
  el.replaceChildren(title,
    h('p', { class: 'sub' }, `Every year set to 100 at the close of the day. ${o.full >= 5 ? `${up} of ${yrs(o.full)} ended higher. Median result ${K.pct(K.median(ends) / 100 - 1)}, average ${K.pct(K.mean(ends) / 100 - 1)}.` : `Only ${yrs(o.full)} finished, too few for a typical pattern, so each year stands on its own.`}`),
    h('div', { class: 'ctl' }, seg('Days after', ...[30, 90, 365].map(d => btn(`${d} days`, S.hz === d, () => set({ hz: d })))), leg), box,
    h('p', { class: 'fine' }, 'Log scale. Dashed lines are years that are not finished. Past paths do not say what the next one will be.'),
    table(['Year', 'Date', `After ${S.hz} days`, 'Status'], o.lines.map(l => [l.y, K.niceDate(l.date), l.lastV === undefined ? '' : K.pct(l.lastV / 100 - 1), l.done ? (l.end === null ? 'no close on the last day' : 'finished') : `day ${l.v.length - 1} of ${S.hz}`])));
  draw();
}

// ---------- heatmap ----------
const STEPS = [[-.3, '#B93A22', '#fff', 'under -30%'], [-.15, '#E8917B', '#161A2B', '-30 to -15'], [-.05, '#F7D3C8', '#161A2B', '-15 to -5'], [.05, '#ECEBE3', '#161A2B', '-5 to +5'], [.15, '#C6D8F6', '#161A2B', '+5 to +15'], [.3, '#86ADEB', '#161A2B', '+15 to +30'], [9e9, '#1F5BBD', '#fff', 'over +30%']];
const heats = new Map();
async function heat(el) {
  const s = D.series[S.c], sy = coin(S.c)[1], id = S.c; if (!heats.has(id)) heats.set(id, K.heat(s));
  const cells = heats.get(id), wide = innerWidth > 760, grid = h('div', { class: 'heat', role: 'group', 'aria-label': 'Median return over the next 30 days for each calendar day', style: wide ? 'grid-template-columns:32px repeat(31,minmax(0,1fr))' : 'grid-template-columns:20px repeat(12,minmax(0,1fr))' }), detail = h('div', { class: 'detail', 'aria-live': 'polite' });
  const lab = t => h('span', { class: 'lab', 'aria-hidden': 'true' }, t), show = c => { const raw = c.raw.map(x => `${x.y}: ${K.pct(x.r)}`).join(', '); detail.replaceChildren(h('b', {}, K.dayName(c.md)), h('p', {}, c.n >= 5 ? `Median ${K.pct(c.med)} over the next 30 days, average ${K.pct(c.mean)}, from ${yrs(c.n)}. ` : c.n ? `${yrs(c.n)} on record, too few for a median. ` : 'No year with both closes. ', raw)); };
  const make = (m, d) => {
    if (d >= K.MLEN[m]) return h('span');
    const c = cells[K.slotOf(K.pad(m + 1) + '-' + K.pad(d + 1))], st = c.med === null ? null : STEPS.find(x => c.med < x[0]), here = c.md === md();
    const b = h('button', { type: 'button', tabindex: here ? 0 : -1, class: here ? 'sel' : null, 'data-s': K.slotOf(c.md), style: st ? `background:${st[1]};color:${st[2]}` : 'background:repeating-linear-gradient(45deg,#ECEBE3 0 3px,#FDFDF8 3px 6px);color:#494E63', 'aria-label': `${K.dayName(c.md)}: ${c.med === null ? `${yrs(c.n)}, no median` : `median ${K.pct(c.med)}, ${yrs(c.n)}`}` }, c.med === null ? '' : (Math.abs(c.med) < .005 ? '0' : (c.med > 0 ? '+' : '-') + Math.round(Math.abs(c.med) * 100)));
    b.onpointerenter = b.onfocus = () => show(c); b.onclick = () => turnTo(K.slotOf(c.md)); return b;
  };
  if (wide) { grid.append(lab(''), ...Array.from({ length: 31 }, (_, d) => lab(d + 1))); for (let m = 0; m < 12; m++) grid.append(lab(K.MONTHS[m].slice(0, 3)), ...Array.from({ length: 31 }, (_, d) => make(m, d))); }
  else { grid.append(lab(''), ...K.MONTHS.map(m => lab(m.slice(0, 1)))); for (let d = 0; d < 31; d++) grid.append(lab(d + 1), ...K.MONTHS.map((_, m) => make(m, d))); }
  grid.onkeydown = e => { const b = e.target.closest('[data-s]'); if (!b) return; const s0 = +b.dataset.s, m = +K.mdOf(s0).slice(0, 2), d = +K.mdOf(s0).slice(3), mon = k => { const n = (m - 1 + k + 12) % 12; return K.slotOf(K.pad(n + 1) + '-' + K.pad(Math.min(d, K.MLEN[n]))); }; const day = { prev: (s0 + 365) % 366, next: (s0 + 1) % 366 }, to = wide ? { ArrowLeft: day.prev, ArrowRight: day.next, ArrowUp: mon(-1), ArrowDown: mon(1) }[e.key] : { ArrowUp: day.prev, ArrowDown: day.next, ArrowLeft: mon(-1), ArrowRight: mon(1) }[e.key]; if (to === undefined) return; e.preventDefault(); grid.querySelector(`[data-s="${to}"]`).focus(); };
  const ns = cells.map(c => c.n);
  el.replaceChildren(h('h2', {}, `${sy}: the 30 days after every calendar day`), h('p', { class: 'sub' }, `Each cell is one start day. The number is the median return in percent over the next 30 days, from ${Math.min(...ns)} to ${yrs(Math.max(...ns))} of history. Cells with fewer than 5 years are hatched and show raw values only. This is history, not a signal.`), grid,
    h('div', { class: 'scale', 'aria-label': 'Colour scale in percent' }, STEPS.map(x => h('i', { style: `background:${x[1]};color:${x[2]};width:auto;padding:0 8px` }, x[3]))), detail);
  show(cells[S.slot]);
}

// ---------- leaderboard ----------
export async function board(ids, year) {
  const day = await load(`data/days/${md()}.json`), last = await load('data/last.json'), by = {}, l = {};
  for (const i of ids) { if (day[i]) by[i] = Object.fromEntries(day[i].slice(1).map((p, k) => [day[i][0] + k, p])); if (last.p[i]) l[i] = { d: last.p[i][0], p: last.p[i][1] }; }
  return K.leaderboard(by, l, ids, year, last.asOf);
}
const who = id => { const c = coin(id); return [h('button', { type: 'button', class: 'who', onclick: () => { pickCoin(id); scrollTo({ top: 0 }); }, 'aria-label': `Open ${c[2]}` }, c[1]), c[4] !== 'active' ? h('span', { class: 'tag' }, c[4]) : c[10] ? h('span', { class: 'tag' }, c[10]) : null]; };
const boardTable = (rows, first, cap) => h('table', { class: 'rank' }, h('caption', { class: 'vh' }, cap), h('thead', {}, h('tr', {}, ['Rank', 'Coin', 'Then', 'Last close', 'Change'].map(t => h('th', { scope: 'col', style: t === 'Coin' ? 'text-align:left' : null }, t)))), h('tbody', {}, rows.map((r, i) => h('tr', {}, h('td', {}, String(first + i)), h('th', { scope: 'row', style: 'text-align:left' }, who(r.id)), h('td', {}, K.price(r.from)), h('td', {}, K.price(r.to)), h('td', {}, move(r.x - 1))))));
async function leaders(el) {
  const y1 = +D.asOf.slice(0, 4), ref = K.dn(D.asOf), sd = md() === '02-29' ? null : md(), ys = [];
  for (let y = y1; y >= 2013; y--) { if (md() === '02-29' && !K.isLeap(y)) continue; if (K.dn(`${y}-${sd || '02-29'}`) <= ref - 300) ys.push(y); }
  const y = S.n && ys.includes(y1 - S.n) ? y1 - S.n : ys.find(v => v <= y1 - 5) || ys[0];
  const ids = D.coins.filter(c => (S.g === 'all' ? c[10] !== 'staked' : c[3] === 'avalanche')).map(c => c[0]), rows = await board(ids, y), k = Math.min(10, Math.floor(rows.length / 2)), up = rows.filter(r => r.x > 1).length;
  el.replaceChildren(h('h2', {}, `Best and worst since ${K.dayName(md())} ${y}`),
    h('p', { class: 'sub' }, rows.length ? `${up} of ${rows.length} coins with a close on both dates are higher at the last close, ${K.niceDate(D.asOf)}. Median change ${K.pct(K.median(rows.map(r => r.x)) - 1)}.` : 'No coin here has a close on that date.'),
    h('div', { class: 'ctl' }, drop('Since', String(y1 - y), ys.map(v => [y1 - v, `${v}, ${yrs(y1 - v)} back`]), v => set({ n: +v })), seg('Group', btn('All coins', S.g === 'all', () => set({ g: 'all' })), btn('Avalanche group', S.g !== 'all', () => set({ g: 'avalanche' })))),
    rows.length ? h('div', { class: 'lists' }, h('div', {}, h('h3', {}, 'Strongest'), h('div', { class: 'scroll' }, boardTable(rows.slice(0, k || 1), 1, 'Strongest coins'))), rows.length > 1 ? h('div', {}, h('h3', {}, 'Weakest'), h('div', { class: 'scroll' }, boardTable(rows.slice(-k), rows.length - k + 1, 'Weakest coins'))) : null) : null,
    h('p', { class: 'fine' }, 'Survivorship bias: this ranks coins that are still tracked today. Many coins from that year died and are not here, so the real picture was worse. Stablecoins, wrapped tokens and tokenized stocks are left out.' + (S.occ ? ` For ${dayText()} this table uses ${K.dayName(md())}.` : '')));
}

// ---------- Avalanche ----------
async function avax(el) {
  const s = await series('avax'), lv = liveOf('avax', ''), rows = K.yearRows(s, sel(), lv && lv.n > s.end ? lv : null), box = h('div'), ids = D.coins.filter(c => c[3] === 'avalanche').map(c => c[0]);
  const r = await multiples(box, ['avax', 'btc', 'eth', 'sol'], 0, { height: 300 }), yb = +D.asOf.slice(0, 4), opts = []; for (let y = yb; y >= 2020; y--) if (md() !== '02-29' || K.isLeap(y)) if (K.dn(`${y}-${md()}`) <= K.dn(D.asOf) - 300) opts.push(y);
  const y = opts.find(v => v <= yb - 3) || opts[opts.length - 1], b = y ? await board(ids, y) : [];
  el.replaceChildren(h('h2', {}, `Avalanche on ${on()}`), h('p', { class: 'sub' }, `${K.headline('AVAX', rows, on(), !!S.occ)}. First close on record: ${K.niceDate(K.iso(s.start))}.`),
    h('div', { class: 'scroll', style: 'margin-top:16px' }, h('table', {}, h('caption', { class: 'vh' }, 'AVAX in every year'), h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'AVAX'), rows.map(x => h('th', { scope: 'col' }, x.y + (x.live ? ' latest' : ''))))), h('tbody', {}, h('tr', {}, h('th', { scope: 'row' }, 'Price'), rows.map(x => h('td', {}, x.p === null ? 'no price' : K.price(x.p)))), h('tr', {}, h('th', { scope: 'row' }, 'On the year'), rows.map(x => h('td', {}, x.chg === undefined ? '' : move(x.chg))))))),
    h('div', { class: 'two spot', style: 'margin-top:40px' }, h('div', {}, h('h3', {}, `AVAX against BTC, ETH and SOL${r.start ? ` since ${on()} ${r.start}` : ''}`), h('p', { class: 'fine', style: 'margin:4px 0 8px' }, 'Multiples in USD from the first year all four have a price, log scale'), box),
      h('div', {}, h('h3', {}, y ? `Avalanche group since ${K.dayName(md())} ${y}` : 'Avalanche group'), b.length ? h('div', { class: 'scroll' }, boardTable(b, 1, 'Avalanche group')) : h('p', { class: 'empty' }, 'No closes on that date'), h('p', { class: 'fine' }, `Tokens native to Avalanche or best known there. ${ids.length - b.length} of ${ids.length} had no close on that date. sAVAX is a staking token and collects rewards.`))));
}

// ---------- scheduling ----------
const PARTS = { 's-chart': chart, 's-bought': bought, 's-compare': compare, 's-next': next, 's-heat': heat, 's-board': leaders, 's-avax': avax, 's-play': el => import('./extras.js').then(m => m.games(el)) };
const near = new Set(); let run = 0;
async function draw(id) {
  if (seen.get(id) === 'fresh' || seen.get(id) === run) return;
  const mine = run; seen.set(id, mine);
  try { const el = $(id); await PARTS[id](el); if (mine === run) seen.set(id, 'fresh'); else if (near.has(id)) { seen.delete(id); draw(id); } } catch (e) { console.warn(id, e); $(id).append(h('p', { class: 'empty' }, 'This part could not be drawn. Reload to try again')); }
}
export function refresh() { run++; for (const id in PARTS) if (id !== 's-play') seen.delete(id); near.forEach(draw); }
export function start() {
  const all = new URLSearchParams(location.search).has('all');
  const io = new IntersectionObserver(es => es.forEach(e => { const id = e.target.id; if (e.isIntersecting) { near.add(id); draw(id); } else near.delete(id); }), { rootMargin: '500px 0px' });
  for (const id in PARTS) if (all) { near.add(id); draw(id); } else io.observe($(id));      // ?all=1 draws everything at once, for tests
  load('data/validation.json').then(v => {
    const c = v.checks.filter(x => x.status === 'pass').length, a = v.full_audit ? v.full_audit.dates_compared : 0;
    $('checks').replaceChildren(`Last refresh: ${c} of ${v.checks.length} hard checks passed for the close of ${K.niceDate(v.last_close)}. ${D.coins.length} coins are published.${a ? ` ${a.toLocaleString('en-US')} daily closes were compared with a second source.` : ''} `, h('a', { href: 'data/validation.json' }, 'Full results'), '.');
  }).catch(() => {});
}
