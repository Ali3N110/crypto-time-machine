// Small SVG charts: one axis each, gaps stay gaps, hover and arrow keys read out exact values.
const NS = 'http://www.w3.org/2000/svg';
export const svg = (tag, at = {}, ...kids) => { const e = document.createElementNS(NS, tag); for (const k in at) if (at[k] !== null) e.setAttribute(k, at[k]); e.append(...kids); return e; };
export const h = (tag, at = {}, ...kids) => { const e = document.createElement(tag); for (const k in at) { if (at[k] === null || at[k] === undefined || at[k] === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), at[k]); else if (k === 'html') e.innerHTML = at[k]; else e.setAttribute(k, at[k] === true ? '' : at[k]); } e.append(...kids.flat().filter(x => x !== null && x !== undefined && x !== false)); return e; };

export function linTicks(lo, hi, n = 5) {
  if (hi === lo) hi = lo + 1;
  const raw = (hi - lo) / n, p = 10 ** Math.floor(Math.log10(raw)), s = [1, 2, 2.5, 5, 10].find(k => k * p >= raw) * p, out = [];
  for (let v = Math.ceil(lo / s - 1e-9) * s; v <= hi + s * 1e-6; v += s) out.push(Math.abs(v) < s * 1e-6 ? 0 : v);
  return out;
}
export function logTicks(lo, hi, max = 6) {
  const a = Math.floor(Math.log10(lo)), b = Math.ceil(Math.log10(hi));
  for (const set of [[1, 2, 5], [1, 3], [1]]) {
    const out = [];
    for (let e = a; e <= b; e++) for (const m of set) { const v = m * 10 ** e; if (v >= lo * .999 && v <= hi * 1.001) out.push(v); }
    if (out.length <= max && out.length > 1) return out;
  }
  const step = Math.ceil((b - a) / (max - 1)) || 1, out = [];
  for (let e = a; e <= b; e += step) { const v = 10 ** e; if (v >= lo * .999 && v <= hi * 1.001) out.push(v); }
  return out.length > 1 ? out : [lo, hi];
}

const live = new WeakMap();
const ro = new ResizeObserver(es => es.forEach(e => { const s = live.get(e.target); if (s && Math.abs(s.w - e.contentRect.width) > 1) lineChart(e.target, s.o); }));

/* o = { label, height, log, x:[min,max], xticks:[[v,text]], fmt, series:[{name,color,width,dash,pts:[[x,y|null]],dots,open:[x],end}],
         ref:{v,text}, labels:[[x,y,text,under]], tip:x=>[html lines]|null, onpick:x=>{} , mark:x } */
export function lineChart(el, o) {
  const cs = getComputedStyle(el), w = (el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)) || 640; live.set(el, { o, w }); ro.observe(el);
  const H = o.height || 300, small = w < 560, ys = o.series.flatMap(s => s.pts.map(p => p[1])).filter(v => v !== null && v !== undefined);
  if (o.ref) ys.push(o.ref.v);
  if (!ys.length) { el.replaceChildren(h('p', { class: 'empty' }, o.empty || 'No data for this day')); return; }
  let lo = Math.min(...ys), hi = Math.max(...ys);
  if (o.log) { const k = Math.max(1.06, (hi / lo) ** .07); lo /= k; hi *= k; } else { const d = (hi - lo) || hi || 1; lo = Math.max(0, lo - d * .06); hi += d * .1; }
  const ticks = o.log ? logTicks(lo, hi) : linTicks(lo, hi, small ? 4 : 5), tl = ticks.map(v => o.fmt(v));
  const L = Math.max(...tl.map(t => t.length)) * 7 + 14, R = Math.max(24, ...o.series.filter(s => s.end).map(s => s.end.length * 7.8 + 22)), T = 20, B = 32;
  const X = v => L + (o.x[1] === o.x[0] ? .5 : (v - o.x[0]) / (o.x[1] - o.x[0])) * (w - L - R), f = o.log ? Math.log10 : v => v, Y = v => T + (1 - (f(v) - f(lo)) / (f(hi) - f(lo))) * (H - T - B);
  const s = svg('svg', { width: w, height: H, viewBox: `0 0 ${w} ${H}`, role: 'img', 'aria-label': o.label });
  ticks.forEach((v, i) => s.append(svg('line', { x1: L, x2: w - R, y1: Y(v), y2: Y(v), class: 'grid' }), svg('text', { x: L - 8, y: Y(v) + 4, class: 'tick', 'text-anchor': 'end' }, tl[i])));
  let lastX = -99;
  for (const [v, t] of o.xticks) { const x = X(v); if (x - lastX < (t.length * 7 + 8)) continue; lastX = x; s.append(svg('text', { x: Math.min(x, w - t.length * 3.6 - 2), y: H - 8, class: 'tick' + (v === o.mark ? ' on' : ''), 'text-anchor': 'middle' }, t)); }
  if (o.ref) s.append(svg('line', { x1: L, x2: w - R, y1: Y(o.ref.v), y2: Y(o.ref.v), class: 'ref' }));
  if (o.mark !== undefined && o.mark !== null) s.append(svg('line', { x1: X(o.mark), x2: X(o.mark), y1: T - 8, y2: H - B, class: 'mark' }));
  const ends = [];
  for (const q of o.series) {
    let d = '', pen = false, lx, ly;
    for (const [x, y] of q.pts) { if (y === null || y === undefined) { pen = false; continue; } d += `${pen ? 'L' : 'M'}${X(x).toFixed(1)} ${Y(y).toFixed(1)}`; pen = true; lx = x; ly = y; }
    s.append(svg('path', { d, fill: 'none', stroke: q.color, 'stroke-width': q.width || 2, 'stroke-dasharray': q.dash || null, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', opacity: q.fade || null }));
    if (q.dots) for (const [x, y] of q.pts) if (y !== null && y !== undefined) { const open = q.open && q.open.includes(x); s.append(svg('circle', { cx: X(x), cy: Y(y), r: x === o.mark ? 7 : 5, fill: open ? '#fff' : q.color, stroke: open ? q.color : '#fff', 'stroke-width': 2 })); }
    if (q.end && lx !== undefined) ends.push({ t: q.end, x: X(lx), y: Y(ly), c: q.color });
  }
  ends.sort((a, b) => a.y - b.y).forEach((e, i, a) => { e.ly = Math.max(e.y, i ? a[i - 1].ly + 16 : 0); });
  for (let i = ends.length - 1, m = H - B; i >= 0; i--, m -= 16) if (ends[i].ly > m) ends[i].ly = m;
  for (const e of ends) s.append(svg('circle', { cx: e.x + 10, cy: e.ly, r: 4, fill: e.c }), svg('text', { x: e.x + 18, y: e.ly + 4, class: 'end' }, e.t));
  let lbx = -99, lby = -99;
  for (const [x, y, t, under] of o.labels || []) {
    const wd = t.length * 7.2, cx = Math.min(w - wd / 2 - 2, Math.max(L + wd / 2 - 20, X(x))), cy = Y(y) - 13 < 12 || (under && Y(y) + 22 < H - B) ? Y(y) + 22 : Y(y) - 13;
    if (cx - lbx < wd + 4 && Math.abs(cy - lby) < 14) continue;
    lbx = cx; lby = cy; s.append(svg('text', { x: cx, y: cy, class: 'val', 'text-anchor': 'middle' }, t));
  }
  const xs = [...new Set(o.series.flatMap(q => q.pts.filter(p => p[1] !== null && p[1] !== undefined).map(p => p[0])))].sort((a, b) => a - b);
  const cross = svg('line', { y1: T - 8, y2: H - B, class: 'cross', visibility: 'hidden' }), tip = h('div', { class: 'tip', hidden: true }); s.append(cross);
  let cur = -1;
  const show = i => {
    cur = i; const t = o.tip && o.tip(xs[i]);
    if (!t) return hide();
    const x = X(xs[i]); cross.setAttribute('x1', x); cross.setAttribute('x2', x); cross.setAttribute('visibility', 'visible');
    tip.replaceChildren(...t.map((a, k) => h(k ? 'div' : 'b', {}, a))); tip.hidden = false;
    tip.style.left = Math.max(4, Math.min(w - tip.offsetWidth - 4, x > w / 2 ? x - tip.offsetWidth - 12 : x + 12)) + 'px';
  };
  const hide = () => { cur = -1; tip.hidden = true; cross.setAttribute('visibility', 'hidden'); };
  const near = e => { const x = e.clientX - el.getBoundingClientRect().left; let b = 0; xs.forEach((v, i) => { if (Math.abs(X(v) - x) < Math.abs(X(xs[b]) - x)) b = i; }); return b; };
  const box = h('div', { class: 'plot', tabindex: 0, role: 'group', 'aria-label': o.label + '. Use the left and right arrow keys to read values.' }, s, tip);
  box.addEventListener('pointermove', e => show(near(e))); box.addEventListener('pointerdown', e => show(near(e))); box.addEventListener('pointerleave', hide); box.addEventListener('blur', hide);
  box.addEventListener('keydown', e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; e.preventDefault(); show(Math.max(0, Math.min(xs.length - 1, cur < 0 ? (d > 0 ? 0 : xs.length - 1) : cur + d))); tip.setAttribute('role', 'status'); });
  el.replaceChildren(box);
}

// A strip of closes around the day. The day sits in the middle.
export function sparkPath(v, w, ht) {
  const ok = v.filter(x => x !== null && x !== undefined); if (ok.length < 2) return { d: '', y: null };
  const lo = Math.min(...ok), hi = Math.max(...ok), Y = x => hi === lo ? ht / 2 : 4 + (1 - (x - lo) / (hi - lo)) * (ht - 8);
  let d = '', pen = false;
  v.forEach((x, i) => { if (x === null || x === undefined) { pen = false; return; } d += `${pen ? 'L' : 'M'}${(i / (v.length - 1) * w).toFixed(1)} ${Y(x).toFixed(1)}`; pen = true; });
  const m = v[(v.length - 1) / 2];
  return { d, y: m === null || m === undefined ? null : Y(m) };
}

export function table(head, rows) {
  return h('details', { class: 'tbl' }, h('summary', {}, 'View as table'), h('div', { class: 'scroll', tabindex: 0, role: 'region', 'aria-label': 'Data table' }, h('table', {}, h('thead', {}, h('tr', {}, head.map(t => h('th', { scope: 'col' }, t)))), h('tbody', {}, rows.map(r => h('tr', {}, r.map((c, i) => i ? h('td', {}, String(c)) : h('th', { scope: 'row' }, String(c)))))))));
}
