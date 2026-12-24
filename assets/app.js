import * as K from './core.js';
import { Dial } from './dial.js';
import { h, svg, sparkPath } from './charts.js';

const $ = id => document.getElementById(id);
const cache = new Map();
const once = u => fetch(u).then(r => { if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); });
const get = u => { if (!cache.has(u)) cache.set(u, once(u).catch(() => new Promise(r => setTimeout(r, 700)).then(() => once(u))).catch(e => { cache.delete(u); throw e; })); return cache.get(u); };
const icon = n => { const s = svg('svg', { class: 'i', 'aria-hidden': 'true' }); s.append(svg('use', { href: '#i-' + n })); return s; };
const nowDay = () => Math.floor(Date.now() / 864e5);
const UNITS = { btc: 'BTC', eth: 'ETH', avax: 'AVAX' };

// ---------- state ----------
const q = new URLSearchParams(location.search), num = (v, d) => (v && isFinite(+v) ? +v : d);
export const S = {
  c: (q.get('c') || 'avax').toLowerCase(), slot: K.slotOf(K.iso(nowDay()).slice(5)), occ: q.get('o') || '', unit: UNITS[q.get('u')] ? q.get('u') : '',
  log: q.get('log') === '1', vs: q.has('vs') ? q.get('vs').split(',').filter(Boolean).slice(0, 3) : null, from: num(q.get('from'), null), hz: [30, 90, 365].includes(+q.get('hz')) ? +q.get('hz') : 90,
  f28: q.get('f28') === '1', n: num(q.get('n'), null), g: q.get('g') === 'avalanche' ? 'avalanche' : 'all', mark: null,
};
const d0 = q.get('d'); if (d0 && /^\d\d-\d\d$/.test(d0) && +d0.slice(0, 2) >= 1 && +d0.slice(0, 2) <= 12 && +d0.slice(3) >= 1 && +d0.slice(3) <= K.MLEN[+d0.slice(0, 2) - 1]) S.slot = K.slotOf(d0);

export const D = { coins: [], by: {}, live: {}, asOf: '', occ: { moving: [], fixed: [] }, series: {} };
export const md = () => K.mdOf(S.slot);
export const today = nowDay;
const occOf = () => D.occ.moving.find(o => o.id === S.occ);
export const sel = () => { const o = occOf(); return o ? { md: md(), dates: o.dates } : { md: md(), feb28: S.f28 }; };
export const dayText = () => { const o = occOf(); return (o ? o.name : K.dayName(md())).replace(/ /g, '\u00A0'); };   // never split over two lines
export const coin = id => D.by[id];
export async function series(id) { if (!D.series[id]) D.series[id] = K.makeSeries(await get(`data/coins/${id}.json`)); return D.series[id]; }
export const load = get;

function liveOf(id, unit) {
  const a = D.live[id]; if (!a) return null;
  let p = a[0], t = a[1];
  if (unit) { const b = D.live[unit]; if (!b) return null; p /= b[0]; t = Math.min(t, b[1]); }
  return { n: Math.floor(t / 86400), p, t };
}
export { liveOf };
export const cur = () => { const s = D.series[S.c], u = S.unit && S.unit !== S.c ? D.series[S.unit] : null; return { s: u ? K.inUnit(s, u) : s, usd: s, live: liveOf(S.c, u ? S.unit : ''), unit: u ? UNITS[S.unit] : '$' }; };
export const rowsNow = () => { const c = cur(); return c.s ? K.yearRows(c.s, sel(), c.live && c.live.n > c.s.end ? c.live : null) : []; };
const clock = t => new Date(t * 1000).toISOString().slice(11, 16) + ' UTC';

export function link(full = true) {
  const p = new URLSearchParams(); p.set('c', S.c); p.set('d', md());
  if (S.occ) p.set('o', S.occ); if (S.unit) p.set('u', S.unit); if (S.log) p.set('log', '1'); if (S.f28 && md() === '02-29') p.set('f28', '1');
  if (S.vs) p.set('vs', S.vs.join(',')); if (S.from) p.set('from', S.from); if (S.hz !== 90) p.set('hz', S.hz); if (S.n) p.set('n', S.n); if (S.g !== 'all') p.set('g', S.g);
  const t = '?' + p.toString().replace(/%2C/g, ',');
  return full ? location.origin + location.pathname + t : t;
}
export function toast(t) { const e = $('toast'); e.textContent = t; e.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('show'), 2600); }

// ---------- first view ----------
const cards = new Map();
function card(y) {
  if (cards.has(y)) return cards.get(y);
  const e = { cd: h('span'), cp: h('div', { class: 'cp' }), cc: h('div', { class: 'cc' }), ca: h('div', { class: 'ca' }), line: svg('path', {}), dot: svg('path', { style: `stroke:var(--red);stroke-width:9;stroke-linecap:round` }) };
  e.el = h('li', { class: 'card' }, h('div', { class: 'cy' }, h('b', {}, String(y)), e.cd), e.cp, e.cc, svg('svg', { viewBox: '0 0 120 44', preserveAspectRatio: 'none', 'aria-hidden': 'true' }, svg('line', { x1: 60, x2: 60, y1: 0, y2: 44 }), e.line, e.dot), e.ca);
  cards.set(y, e); return e;
}
export const move = (c, vs) => h('span', { class: c > 0 ? 'up' : c < 0 ? 'down' : '' }, c > 0 ? '\u25B2 ' : c < 0 ? '\u25BC ' : '', K.pct(c, false), vs ? h('span', {}, ` vs ${vs}`) : null);

let lastSet = '';
function fast() {
  const c = cur(), sy = coin(S.c)[1], name = c.unit === '$' ? sy : `${sy} in ${c.unit}`, rows = rowsNow(), m = md();
  $('dsel').value = +m.slice(3); $('msel').value = +m.slice(0, 2);
  $('miniDay').textContent = `${+m.slice(3)} ${K.MONTHS[+m.slice(0, 2) - 1].slice(0, 3)}`;
  if (!playing) {
    $('find').textContent = c.s ? K.headline(name, rows, dayText(), !!occOf()) : `${sy} and ${c.unit} have no shared price history`;
    $('fact').textContent = factLine();
  }
  const list = [...rows], y = +K.iso(today()).slice(0, 4), date = K.datesFor(sel(), y, y)[y];
  if (date && !list.some(r => r.y === y) && K.dn(date) >= today()) list.push({ y, date, wait: K.dn(date) - today() });
  const set = S.c + S.unit + list.map(r => r.y).join();
  if (set !== lastSet) { $('cards').replaceChildren(...list.map(r => card(r.y).el)); $('cards').classList.toggle('few', list.length <= 4); }
  for (const r of list) {
    const e = card(r.y); e.el.className = 'card' + (r.live ? ' live' : '') + (r.wait !== undefined || r.gap ? ' none' : '');
    e.cd.textContent = K.niceDate(r.date).slice(0, -5);
    if (r.wait !== undefined) { e.cp.textContent = r.wait === 0 ? 'Latest price is not in yet' : 'Not reached yet'; e.cc.textContent = ''; e.ca.textContent = r.wait === 0 ? 'Open day' : `In ${r.wait} ${r.wait === 1 ? 'day' : 'days'}`; continue; }
    if (r.gap) { e.cp.textContent = 'No price'; e.cc.textContent = ''; e.ca.textContent = c.usd.mark(r.n) === 'w' ? 'Left out: sources disagree' : 'No close on record'; continue; }
    const t = K.price(r.p, c.unit); e.cp.textContent = t + (c.usd.mark(r.n) === 'f' ? '*' : ''); e.cp.classList.toggle('long', t.length > 9); e.cp.classList.toggle('xl', t.length > 12);
    e.cc.replaceChildren(r.chg === undefined ? h('span', {}, 'No close a year earlier') : move(r.chg, r.vs));
    const k = sparkPath(r.mini, 120, 44); e.line.setAttribute('d', k.d); e.dot.setAttribute('d', k.y === null ? '' : `M60 ${k.y.toFixed(1)}h.01`);
    e.ca.textContent = r.live ? `Latest, ${clock(r.t)}` : r.fromAth === 0 ? 'Highest close so far' : `${K.pct(r.fromAth, false)} below its high`;
  }
  if (set !== lastSet) { lastSet = set; const b = $('cards'); b.scrollLeft = b.scrollWidth; }
}
function factLine() {
  const b = K.ifBought(D.series[S.c], K.yearRows(D.series[S.c], sel())); if (!b) return '';
  const on = occOf() ? `on ${dayText()}` : 'on this day';
  if (b.each.length === 1) return `$100 bought ${on} in ${b.best.y} was worth ${K.usd(b.best.value)} at the last close`;
  return `$100 bought ${on} in ${b.best.y} was worth ${K.usd(b.best.value)} at the last close. Bought in ${b.worst.y}, ${K.usd(b.worst.value)}.`;
}
function notes() {
  const c = coin(S.c), o = occOf(), s = D.series[S.c], out = [], rows = rowsNow();
  $('occnote').hidden = !o; if (o) $('occnote').replaceChildren(`${o.name}: the actual date in each year. Reference: ${o.ref}. `, h('a', { href: o.url, style: 'color:#fff' }, 'Source'));
  out.push(h('p', {}, `Prices are UTC daily closes from ${c[7] === 'C' ? 'Coin Metrics' : 'DefiLlama'}. Each small chart shows the 15 days before and after. "Below its high" uses the highest close known on that date. First close on record: ${K.niceDate(K.iso(s.start))}.`));
  if (c[4] !== 'active' || c[11]) out.push(h('p', {}, h('b', {}, c[4] === 'active' ? 'Note: ' : c[4][0].toUpperCase() + c[4].slice(1) + ': '), c[11] || ''));
  if (c[9] && rows.some(r => r.date < c[9])) out.push(h('p', {}, `Before ${K.niceDate(c[9])} there is only one source for ${c[1]}. Markets were thin then, so treat early prices as rough.`));
  if (rows.some(r => r.p !== null && s.mark(r.n) === 'f')) out.push(h('p', {}, '* The second source differs by 10 to 25 percent on this date.'));
  if (S.slot === 59 && !o) out.push(h('p', {}, S.f28 ? 'Showing 28 February in years without a leap day. ' : 'Leap years only. ', h('button', { type: 'button', class: 'btn dark', onclick: () => set({ f28: !S.f28 }) }, S.f28 ? 'Show leap years only' : 'Add 28 February for other years')));
  $('notes').replaceChildren(...out);
}

// ---------- everything below the first view is drawn on demand ----------
let sec = null, secWait = null;
const later = () => { if (sec) sec.refresh(); else if (!secWait) secWait = import('./sections.js').then(m => { sec = m; m.start(); }); };
function settled() {
  notes(); $('say').textContent = $('find').textContent + '. ' + $('fact').textContent;
  history.replaceState(null, '', link(false)); later();
}
function heads() {
  const c = coin(S.c);
  $('coin').firstElementChild.textContent = c[1]; $('coin').children[1].textContent = c[2]; $('coin').setAttribute('aria-label', `${c[1]} ${c[2]}, change coin`); $('miniCoin').textContent = c[1]; $('miniCoin').setAttribute('aria-label', `${c[1]}, change coin`);
  $('quick').replaceChildren(...['btc', 'eth', 'sol', 'avax'].filter(i => i !== S.c).slice(0, 3).map(i => h('button', { type: 'button', class: 'btn', onclick: () => pickCoin(i) }, coin(i)[1])));
  $('unit').replaceChildren(...['', 'btc', 'eth', 'avax'].map(u => h('button', { type: 'button', 'aria-pressed': String(S.unit === u), disabled: u === S.c, title: u === S.c ? 'Same coin' : null, onclick: () => set({ unit: u }) }, u ? UNITS[u] : 'USD')));
  $('occ').value = S.occ || (D.occ.fixed.some(f => f.md === md()) ? 'f' + md() : '');
}
// Change any part of the state and redraw. Data is loaded before anything on screen changes.
// Quick clicks are merged and only the newest one draws. The day is never touched here, because the wheel may turn meanwhile.
let ask = {}, asked = 0;
export async function set(p) {
  stopPlay();
  const my = ++asked; ask = { ...ask, ...p };
  const next = { ...S, ...ask };
  if (next.unit === next.c) ask.unit = next.unit = '';
  try { await Promise.all([series(next.c), next.unit && series(next.unit)]); } catch { if (my === asked) { ask = {}; toast('That coin could not be loaded. Check the connection and try again'); } return; }
  if (my !== asked) return;
  Object.assign(S, ask); ask = {}; fetchLive(); heads(); fast(); settled();
}
export const pickCoin = (id, extra = {}) => set({ c: id, ...(S.vs && S.vs.includes(id) ? { vs: S.vs.filter(x => x !== id) } : {}), ...extra });
let dial, wantOcc = null;      // the occasion the wheel is on its way to
export function turnTo(slot, ms) { stopPlay(); wantOcc = null; S.occ = ''; dial.to(slot, ms); }

// ---------- latest price ----------
let liveAt = {};
async function fetchLive() {
  const ids = [...new Set([S.c, S.unit].filter(Boolean))].filter(i => !(Date.now() - (liveAt[i] || 0) < 12e4) && coin(i)[6] >= D.asOf);
  if (!ids.length) return;
  ids.forEach(i => { liveAt[i] = Date.now(); });
  try {
    const r = await fetch('https://coins.llama.fi/prices/current/' + ids.map(i => 'coingecko:' + coin(i)[8]).join(',')).then(x => x.json());
    for (const i of ids) { const v = r.coins['coingecko:' + coin(i)[8]]; if (v && v.price > 0 && Date.now() / 1000 - v.timestamp < 7200) D.live[i] = [v.price, v.timestamp]; }
    if (!playing) { fast(); later(); }
  } catch { /* the daily snapshot in data/live.json stays in use, with its own time */ }
}

// ---------- time travel ----------
let playing = null;
export function stopPlay() {
  if (!playing) return; clearTimeout(playing.t); playing = null; S.mark = null; $('cards').classList.remove('playing');
  for (const c of cards.values()) c.el.classList.remove('now', 'seen');
  $('play').replaceChildren(icon('play'), h('span', {}, 'Play the years')); fast(); if (sec) sec.mark();
}
function play() {
  if (playing) return stopPlay();
  const rows = rowsNow().filter(r => r.p !== null), c = cur(); if (!rows.length) return;
  $('cards').classList.add('playing'); $('play').replaceChildren(icon('stop'), h('span', {}, 'Stop'));
  playing = { i: 0, t: 0 };
  const step = () => {
    const r = rows[playing.i];
    if (!r) { playing.t = setTimeout(stopPlay, 1600); return; }
    if (playing.i) card(rows[playing.i - 1].y).el.classList.replace('now', 'seen');
    const el = card(r.y).el, box = $('cards'); el.classList.add('now');
    if (box.scrollWidth > box.clientWidth) box.scrollTo({ left: el.offsetLeft - box.offsetLeft - box.clientWidth / 2 + el.offsetWidth / 2, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    $('find').textContent = `${r.y}: ${coin(S.c)[1]} at ${K.price(r.p, c.unit)}`;
    $('fact').textContent = r.chg === undefined ? 'The first year on record for this day' : `${r.chg >= 0 ? 'Up' : 'Down'} ${K.pct(r.chg, false)} on ${r.vs}${r.live ? ', using the latest price' : ''}`;
    S.mark = r.y; if (sec) sec.mark(); playing.i++; playing.t = setTimeout(step, 1250);
  };
  step();
}

// ---------- coin picker ----------
export function openPicker(onpick, skip = []) {
  const dlg = $('picker'), box = h('div', { class: 'plist' }), input = h('input', { type: 'search', placeholder: 'Search by name or symbol', 'aria-label': 'Search coins', autocomplete: 'off', spellcheck: 'false' });
  const row = c => h('button', { type: 'button', onclick: () => { dlg.close(); onpick(c[0]); } }, h('b', {}, c[1]), h('span', {}, c[2]), h('small', {}, c[4] === 'active' ? 'since ' + c[5].slice(0, 4) : c[4]));
  const draw = () => {
    const t = input.value.trim().toLowerCase(), ok = D.coins.filter(c => !skip.includes(c[0]));
    if (t) {
      const rank = c => { const a = c[1].toLowerCase(), b = c[2].toLowerCase(); return a === t ? 0 : a.startsWith(t) ? 1 : b.startsWith(t) ? 2 : (a + ' ' + b).includes(t) ? 3 : 9; };
      const f = ok.map(c => [rank(c), c]).filter(x => x[0] < 9).sort((a, b) => a[0] - b[0]).map(x => x[1]);
      box.replaceChildren(...(f.length ? f.map(row) : [h('p', { class: 'empty', style: 'padding:24px 8px' }, 'No coin matches. Only coins that passed every check are listed')]));
    } else {
      const av = ok.filter(c => c[3] === 'avalanche'), rest = ok.filter(c => c[3] !== 'avalanche');
      box.replaceChildren(h('h3', {}, 'Avalanche'), ...av.map(row), h('h3', {}, 'All other coins'), ...rest.map(row));
    }
  };
  input.addEventListener('input', draw);
  dlg.onkeydown = e => {
    const b = [...box.querySelectorAll('button')], i = b.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); (b[i + 1] || b[0])?.focus(); } else if (e.key === 'ArrowUp') { e.preventDefault(); (i <= 0 ? input : b[i - 1]).focus(); } else if (e.key === 'Enter' && document.activeElement === input && b[0]) { e.preventDefault(); b[0].click(); }
  };
  draw(); dlg.replaceChildren(h('div', { class: 'dh' }, input, h('button', { type: 'button', class: 'btn sq', 'aria-label': 'Close', onclick: () => dlg.close() }, icon('x'))), box); dlg.showModal(); dlg.scrollTop = 0; input.focus();
}
export function modal(title, ...body) {
  const m = $('modal'); m.setAttribute('aria-label', title);
  m.replaceChildren(h('div', { class: 'dh' }, h('h2', {}, title), h('button', { type: 'button', class: 'btn sq', 'aria-label': 'Close', onclick: () => m.close() }, icon('x'))), h('div', { class: 'dbody' }, ...body));
  if (!m.open) m.showModal(); return m;
}
export { icon };
for (const id of ['picker', 'modal']) $(id).addEventListener('click', e => { if (e.target.id === id) e.target.close(); });

export async function copy(text, msg) { try { await navigator.clipboard.writeText(text); toast(msg); } catch { modal('Copy this', h('textarea', { rows: 4, style: 'width:100%', readonly: true }, text)); } }

async function saveCard() {
  const b = $('save'); b.disabled = true;
  try {
    const { cardCanvas } = await import('./card.js'), c = cur(), can = await cardCanvas({ coin: coin(S.c), rows: rowsNow(), unit: c.unit, usd: c.usd, sel: sel(), dayText: dayText(), moving: !!occOf(), slot: S.slot });
    const blob = await new Promise(r => can.toBlob(r, 'image/png')), url = URL.createObjectURL(blob), name = `${S.c}-${S.occ || md()}.png`;
    const dl = () => { const a = h('a', { href: url, download: name }); document.body.append(a); a.click(); a.remove(); };
    dl();
    const file = new File([blob], name, { type: 'image/png' }), can2 = navigator.canShare && navigator.canShare({ files: [file] });
    modal('Your card is saved', h('img', { src: url, alt: `Share card. ${$('find').textContent}`, width: 1600, height: 900 }), h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn ink', onclick: dl }, icon('down'), 'Save again'), h('button', { type: 'button', class: 'btn', onclick: () => copy(link(), 'Link copied') }, icon('link'), 'Copy link'), can2 ? h('button', { type: 'button', class: 'btn', onclick: () => navigator.share({ files: [file], text: $('find').textContent }).catch(() => {}) }, 'Share') : null));
  } catch (e) { console.warn(e); toast('The card could not be made. Try again'); }
  b.disabled = false;
}

// ---------- start ----------
async function start() {
  $('dsel').append(...Array.from({ length: 31 }, (_, i) => h('option', { value: i + 1 }, i + 1))); $('msel').append(...K.MONTHS.map((m, i) => h('option', { value: i + 1 }, m)));
  const need = i => get(`data/coins/${i}.json`).then(f => { D.series[i] = K.makeSeries(f); });
  const [list, liveFile, occ] = await Promise.all([get('data/coins.json'), get('data/live.json').catch(() => ({})), get('data/occasions.json').catch(() => D.occ), need(S.c).catch(() => null), S.unit && need(S.unit).catch(() => null)]);
  D.coins = list.coins; D.asOf = list.asOf; D.by = Object.fromEntries(list.coins.map(c => [c[0], c])); D.live = liveFile; D.occ = occ;
  if (!D.by[S.c]) { S.c = 'avax'; await need('avax'); }
  if (S.unit && !D.series[S.unit]) S.unit = '';
  if (S.vs) S.vs = S.vs.filter(i => D.by[i] && i !== S.c);
  const o = occOf(); if (!o) S.occ = ''; else S.slot = K.slotOf(recent(o).slice(5));
  $('occ').append(h('optgroup', { label: 'Date moves each year' }, occ.moving.map(m => h('option', { value: m.id }, m.name))), h('optgroup', { label: 'Same date each year' }, occ.fixed.map(f => h('option', { value: 'f' + f.md }, `${f.name}, ${K.dayName(f.md)}`))));
  dial = new Dial($('dial'), $('rim'), S.slot, s => { S.slot = s; if (S.occ) { S.occ = ''; } fast(); }, slot => { if (wantOcc && wantOcc.slot === slot) { S.occ = wantOcc.id; fast(); } wantOcc = null; heads(); settled(); });
  heads(); fast(); notes(); bind(); fetchLive();
  requestAnimationFrame(() => setTimeout(() => { later(); }, 60));
  get('data/health.json').then(x => {
    const age = today() - K.dn(x.last_close);
    if (x.status !== 'ok' || age > 2) { $('stale').hidden = false; $('stale').textContent = `This data is stale. The last complete daily close is ${K.niceDate(x.last_close)}. The latest refresh did not pass its checks or did not run.`; }
  }).catch(() => {});
  get('data/events.json').then(e => { dial.dots = new Set(e.map(x => x.md)); dial.draw(); }).catch(() => {});
}
const recent = o => { const t = K.iso(today()), a = Object.values(o.dates).filter(d => d <= t).sort(); return a[a.length - 1] || Object.values(o.dates)[0]; };
export function pickOcc(v) {
  if (v[0] === 'f' && /^f\d\d-\d\d$/.test(v)) return turnTo(K.slotOf(v.slice(1)));
  const o = D.occ.moving.find(m => m.id === v); if (!o) return;
  stopPlay(); S.occ = ''; wantOcc = { id: v, slot: K.slotOf(recent(o).slice(5)) };
  dial.to(wantOcc.slot);
}
function bind() {
  $('coin').onclick = $('miniCoin').onclick = () => openPicker(pickCoin, [S.c]);
  document.querySelectorAll('[data-turn]').forEach(b => { b.onclick = () => turnTo(S.slot + +b.dataset.turn, 120); });
  const go = () => { const m = +$('msel').value, d = Math.min(+$('dsel').value, K.MLEN[m - 1]); turnTo(K.slotOf(K.pad(m) + '-' + K.pad(d))); };
  $('dsel').onchange = go; $('msel').onchange = go;
  $('today').onclick = () => turnTo(K.slotOf(K.iso(today()).slice(5)));
  $('surprise').onclick = async () => {
    const pool = D.coins.filter(c => c[4] !== 'migrated' && c[5] < K.iso(today() - 4 * 366) && c[10] !== 'staked'), c = pool[Math.floor(Math.random() * pool.length)];
    await pickCoin(c[0]); turnTo(Math.floor(Math.random() * 366), 1000);
  };
  $('play').onclick = play; $('occ').onchange = e => pickOcc(e.target.value);
  $('copy').onclick = () => copy(link(), 'Link copied'); $('save').onclick = saveCard;
  $('bday').onclick = () => import('./extras.js').then(m => m.birthday());
  new IntersectionObserver(([e]) => { const on = !e.isIntersecting; $('mini').classList.toggle('show', on); $('mini').inert = !on; $('bar').classList.toggle('stuck', on); }, { rootMargin: '-56px 0px 0px 0px' }).observe($('hero'));
  addEventListener('popstate', () => location.reload());
}
start().catch(e => { console.error(e); $('find').textContent = 'The price data could not be loaded'; $('fact').textContent = 'Check the connection and reload the page'; });
