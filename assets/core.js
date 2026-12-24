// Pure maths for the Time Machine. No DOM. Used by the page, the share cards and the tests.
// A "day number" is whole days since 1970-01-01 UTC. The price of day D is its UTC daily close.
// A missing price is null and stays null: nothing here fills or interpolates.

export const dn = iso => Math.round(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 864e5);
export const iso = n => new Date(n * 864e5).toISOString().slice(0, 10);
export const isLeap = y => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
export const pad = n => String(n).padStart(2, '0');
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const MLEN = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

// 366 slots, 0 = 1 January, 59 = 29 February, 365 = 31 December
export const slotOf = md => { let s = +md.slice(3) - 1; for (let i = 0; i < +md.slice(0, 2) - 1; i++) s += MLEN[i]; return s; };
export const mdOf = slot => { let s = ((slot % 366) + 366) % 366, m = 0; while (s >= MLEN[m]) s -= MLEN[m++]; return pad(m + 1) + '-' + pad(s + 1); };
export const dayName = md => `${+md.slice(3)} ${MONTHS[+md.slice(0, 2) - 1]}`;
export const niceDate = d => `${+d.slice(8)} ${MONTHS[+d.slice(5, 7) - 1].slice(0, 3)} ${d.slice(0, 4)}`;

export function makeSeries(file) {
  const start = dn(file.start), p = file.p;
  const ath = new Array(p.length);
  let hi = -Infinity;
  for (let i = 0; i < p.length; i++) { if (p[i] !== null && p[i] > hi) hi = p[i]; ath[i] = hi; }
  let last = p.length - 1;
  while (last > 0 && p[last] === null) last--;
  const odd = new Set(file.f || []), held = new Set(file.w || []);
  return {
    id: file.id, start, end: start + last, p,
    // 'f': second source differs by 10 to 25%, 'w': withheld because the sources disagree by more
    mark(n) { const i = n - start; return odd.has(i) ? 'f' : held.has(i) ? 'w' : ''; },
    get(n) { const i = n - start; return i >= 0 && i <= last ? p[i] : null; },
    athAt(n) { const i = n - start; return i >= 0 && i <= last && ath[i] > 0 ? ath[i] : null; },
  };
}

// Price of one asset measured in another. Only days where both closes exist.
export function inUnit(s, u) {
  if (!u) return s;
  const from = Math.max(s.start, u.start), to = Math.min(s.end, u.end);
  if (to < from) return null;
  const p = [];
  for (let n = from; n <= to; n++) { const a = s.get(n), b = u.get(n); p.push(a === null || b === null ? null : a / b); }
  const k = p.findIndex(x => x !== null);
  if (k < 0) return null;
  return makeSeries({ id: s.id, start: iso(from + k), p: p.slice(k) });
}

// Which ISO date stands for the selected day in each year.
//   fixed day: same month and day. 29 February exists only in leap years unless feb28 is on.
//   moving occasion: dates come from the sourced table {year: ISO date}.
export function datesFor(sel, y0, y1) {
  const out = {};
  if (sel.dates) {
    for (const y in sel.dates) if (+y >= y0 && +y <= y1) out[y] = sel.dates[y];
    return out;
  }
  for (let y = y0; y <= y1; y++) {
    if (sel.md === '02-29' && !isLeap(y)) { if (sel.feb28) out[y] = y + '-02-28'; continue; }
    out[y] = y + '-' + sel.md;
  }
  return out;
}

// One row per year. live = {n, p, t}: the latest price for the still open UTC day.
export function yearRows(s, sel, live) {
  const y0 = +iso(s.start).slice(0, 4), y1 = +iso(Math.max(s.end, live ? live.n : 0)).slice(0, 4);
  const dates = datesFor(sel, y0, y1), rows = [];
  for (const y of Object.keys(dates).map(Number).sort((a, b) => a - b)) {
    const n = dn(dates[y]);
    if (n < s.start) continue;
    if (n > s.end) {
      if (live && n === live.n) rows.push({ y, n, date: dates[y], p: live.p, live: true, t: live.t });
      continue;
    }
    const p = s.get(n);
    rows.push(p === null ? { y, n, date: dates[y], p: null, gap: true } : { y, n, date: dates[y], p });
  }
  const step = sel.md === '02-29' && !sel.feb28 && !sel.dates ? 4 : 1;
  for (const r of rows) {
    if (r.p === null) continue;
    const prev = rows.find(q => q.y === r.y - step && q.p !== null);
    if (prev) { r.chg = r.p / prev.p - 1; r.vs = prev.y; }
    const top = r.live ? Math.max(s.athAt(s.end), r.p) : s.athAt(r.n);
    r.ath = top; r.fromAth = r.p / top - 1;
    r.mini = [];
    for (let k = -15; k <= 15; k++) r.mini.push(r.live && k === 0 ? r.p : s.get(r.n + k));
  }
  return rows;
}

export const median = a => { if (!a.length) return null; const b = [...a].sort((x, y) => x - y), m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };
export const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;

export function countMoves(rows) {
  const c = rows.filter(r => !r.live && r.chg !== undefined);
  return { n: c.length, up: c.filter(r => r.chg > 0).length, down: c.filter(r => r.chg < 0).length, same: c.filter(r => r.chg === 0).length };
}

export function headline(name, rows, dayText, moving = false) {
  const m = countMoves(rows), done = rows.filter(r => !r.live && r.p !== null);
  if (!done.length) return `${name} has no closing price for ${dayText} yet`;
  if (!m.n) return `${name} has one close on record for ${dayText}, in ${done[0].y}`;
  const step = moving ? 'on the one before' : done.some(r => r.vs !== undefined && r.y - r.vs === 4) ? 'on the leap day before' : 'a year earlier';
  const yrs = k => `${k} ${k === 1 ? 'year' : 'years'}`;
  if (m.down === m.n && m.n > 1) return `${name} closed lower on ${dayText} than ${step} in all ${yrs(m.n)}`;
  if (m.up === m.n && m.n > 1) return `${name} closed higher on ${dayText} than ${step} in all ${yrs(m.n)}`;
  if (m.up === m.down) return `${name} was split on ${dayText}: higher than ${step} in ${m.up} of ${yrs(m.n)}, lower in ${m.down}`;
  const low = m.down > m.up;
  return `${name} closed ${low ? 'lower' : 'higher'} on ${dayText} than ${step} in ${low ? m.down : m.up} of ${yrs(m.n)}`;
}

// $100 at the close of the day in each year, valued at the last complete daily close.
export function ifBought(s, rows, stake = 100) {
  const last = s.get(s.end);
  const each = rows.filter(r => !r.live && r.p !== null && r.n < s.end).map(r => ({ y: r.y, date: r.date, p: r.p, value: stake * last / r.p, x: last / r.p }));
  if (!each.length) return null;
  const sorted = [...each].sort((a, b) => a.x - b.x), value = each.reduce((a, e) => a + e.value, 0);
  return {
    each, last, lastDate: iso(s.end), worst: sorted[0], best: sorted[sorted.length - 1],
    median: median(each.map(e => e.value)), mean: mean(each.map(e => e.value)),
    invested: stake * each.length, value, x: value / (stake * each.length), wins: each.filter(e => e.x > 1).length,
  };
}

// Multiples from a common start year. A coin without a close in the start year is left out, never re-based.
export function compare(list, sel, startYear) {
  const all = list.map(s => ({ s, rows: yearRows(s, sel).filter(r => r.p !== null) }));
  const sets = all.map(a => new Set(a.rows.map(r => r.y)));
  const common = [...(sets[0] || [])].filter(y => sets.every(k => k.has(y))).sort((a, b) => a - b);
  if (!common.length) return { common, start: null, lines: [] };
  const start = common.includes(startYear) ? startYear : common[0];
  return {
    common, start,
    lines: all.map(({ s, rows }) => {
      const base = rows.find(r => r.y === start), pts = rows.filter(r => r.y >= start).map(r => ({ y: r.y, date: r.date, p: r.p, x: r.p / base.p }));
      return { id: s.id, pts, now: s.get(s.end) / base.p, nowDate: iso(s.end) };
    }),
  };
}

// Every year indexed to 100 on the day, for the next `days` days.
export function overlay(s, sel, days) {
  const lines = yearRows(s, sel).filter(r => r.p !== null && r.n < s.end).map(r => {
    const v = [];
    for (let k = 0; k <= days; k++) { if (r.n + k > s.end) break; const q = s.get(r.n + k); v.push(q === null ? null : 100 * q / r.p); }
    const done = r.n + days <= s.end;
    return { y: r.y, date: r.date, v, done, end: done ? v[days] : null, lastV: v.filter(x => x !== null).pop() };
  });
  const full = lines.filter(l => l.done && l.end !== null);
  let mid = null;
  if (full.length >= 5) { mid = []; for (let k = 0; k <= days; k++) { const a = full.map(l => l.v[k]).filter(x => x !== null); mid.push(a.length === full.length ? median(a) : null); } }
  return { lines, full: full.length, mid };
}

// For each calendar day: the return over the next `fwd` days in every year that has both closes.
export function heat(s, fwd = 30) {
  const cells = Array.from({ length: 366 }, () => []);
  for (let n = s.start; n + fwd <= s.end; n++) {
    const a = s.get(n), b = s.get(n + fwd);
    if (a !== null && b !== null) { const d = iso(n); cells[slotOf(d.slice(5))].push({ y: +d.slice(0, 4), r: b / a - 1 }); }
  }
  return cells.map((c, slot) => ({ md: mdOf(slot), n: c.length, raw: c, med: c.length >= 5 ? median(c.map(x => x.r)) : null, mean: c.length >= 5 ? mean(c.map(x => x.r)) : null }));
}

// day = {coin: {year: close}} for one calendar day, last = {coin: {d, p}}
export function leaderboard(day, last, coins, year, asOf) {
  const rows = [];
  for (const c of coins) {
    const a = day[c] && day[c][year], l = last[c];
    if (!a || !l || l.d !== asOf) continue;
    rows.push({ id: c, from: a, to: l.p, x: l.p / a });
  }
  return rows.sort((a, b) => b.x - a.x);
}

// ---------- formatting ----------
export function price(v, unit = '$') {
  if (v === null || v === undefined || !isFinite(v)) return 'no data';
  let t;
  const a = Math.abs(v);
  if (a >= 10000) t = Math.round(v).toLocaleString('en-US');
  else if (a >= 1000) t = v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  else if (a >= 10) t = v.toFixed(2);
  else if (a >= 1) t = v.toFixed(3);
  else if (a === 0) t = '0';
  else t = v.toFixed(Math.min(20, 3 - Math.floor(Math.log10(a))));
  return unit === '$' ? '$' + t : t + ' ' + unit;
}
export function usd(v) {
  if (v >= 1e9) return '$' + (v / 1e9).toFixed(2) + 'B';
  if (v >= 1e6) return '$' + (v / 1e6).toFixed(2) + 'M';
  if (v >= 1000) return '$' + Math.round(v).toLocaleString('en-US');
  if (v >= 0.01) return '$' + v.toFixed(2);
  return v > 0 ? price(v) : '$0';
}
export function pct(v, sign = true) {
  const a = Math.abs(v * 100);
  let t = a >= 1000 ? Math.round(a).toLocaleString('en-US') : a >= 100 ? a.toFixed(0) : a.toFixed(1);
  if (v < 0 && +t >= 100) t = a >= 99.995 ? '>99.99' : a.toFixed(2);        // a price above zero never fell by a full 100%
  return (sign ? (v > 0 ? '+' : v < 0 ? '-' : '') : '') + t + '%';
}
export const times = x => x >= 1000 ? Math.round(x).toLocaleString('en-US') + 'x' : x >= 100 ? x.toFixed(0) + 'x' : x >= 10 ? x.toFixed(1) + 'x' : x >= 0.1 ? x.toFixed(2) + 'x' : x.toFixed(Math.min(20, 1 - Math.floor(Math.log10(x)))) + 'x';
export const fgLabel = v => v <= 25 ? 'Extreme fear' : v <= 46 ? 'Fear' : v <= 54 ? 'Neutral' : v <= 75 ? 'Greed' : 'Extreme greed';
