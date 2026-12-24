// Birthday card and the two games. Loaded only when used.
import * as K from './core.js';
import { h, lineChart } from './charts.js';
import { D, S, md, series, load, turnTo, modal, copy, today } from './app.js';

// ---------- birthday: worked out here, never stored, never sent, never put in a link ----------
export function birthday() {
  const day = h('select', { 'aria-label': 'Day' }, Array.from({ length: 31 }, (_, i) => h('option', { value: i + 1 }, i + 1))), mon = h('select', { 'aria-label': 'Month' }, K.MONTHS.map((m, i) => h('option', { value: i + 1 }, m))), out = h('div', { 'aria-live': 'polite' });
  const go = async () => {
    const m = +mon.value, d = Math.min(+day.value, K.MLEN[m - 1]); day.value = d;
    const b = K.pad(m) + '-' + K.pad(d), sel = { md: b, feb28: b === '02-29' }, [btc, avax, fng] = await Promise.all([series('btc'), series('avax'), load('data/fng.json').catch(() => null)]);
    const rb = K.yearRows(btc, sel), ra = K.yearRows(avax, sel), gb = K.ifBought(btc, rb), ga = K.ifBought(avax, ra), last = rb.filter(r => r.p !== null).pop(), la = ra.filter(r => r.p !== null).pop();
    const top = rb.filter(r => r.chg !== undefined).reduce((a, r) => (!a || r.chg > a.chg ? r : a), null), ath = rb.filter(r => r.fromAth === 0).map(r => r.y), mood = fng ? fng.v[last.n - K.dn(fng.start)] : null, li = (...t) => h('li', {}, ...t);
    const f0 = gb.each[0].y;
    out.replaceChildren(h('div', { class: 'bcard' }, h('p', {}, `Your crypto birthday, ${K.dayName(b)}`),
      h('p', { class: 'big' }, `$100 of BTC as a gift every year since ${f0} cost ${K.usd(gb.invested).replace(".00", "")} and was worth ${K.usd(gb.value)} at the last close`),
      h('ul', {}, li(`On your last birthday BTC closed at ${K.price(last.p)}${la ? ` and AVAX at ${K.price(la.p)}` : ''}${mood !== null && mood !== undefined ? `. The market mood was ${mood}, ${K.fgLabel(mood).toLowerCase()}` : ''}`),
        ga ? li(`The same gift in AVAX since ${ga.each[0].y} cost ${K.usd(ga.invested).replace(".00", "")} and was worth ${K.usd(ga.value)}`) : null,
        top ? li(`Your best birthday year for BTC was ${top.y}: ${K.pct(top.chg)} on ${top.vs}`) : null,
        li(ath.length ? `BTC set a record close on your birthday in ${ath.join(', ')}` : 'BTC has never set a record close on your birthday')),
      h('p', { style: 'margin-top:12px;font-size:14px' }, `UTC daily closes to ${K.niceDate(gb.lastDate)}. ${b === '02-29' ? 'Uses 28 February in years without a leap day. ' : ''}Early BTC prices come from thin markets. Past prices, not advice.`)),
    h('div', { class: 'row', style: 'margin-top:12px' }, h('button', { type: 'button', class: 'btn ink', onclick: () => { modalEl.close(); scrollTo({ top: 0 }); turnTo(K.slotOf(b), 1000); } }, 'Turn the wheel to this day')));
  };
  const modalEl = modal('Your crypto birthday', h('p', {}, 'Pick your day and month. It is worked out in your browser and is not stored or sent anywhere.'), h('div', { class: 'row' }, day, mon, h('button', { type: 'button', class: 'btn ink', style: 'height:48px', onclick: go }, 'Show my card')), out);
}

// ---------- games ----------
const POOL = ['btc', 'eth', 'avax', 'sol', 'xrp', 'doge', 'ada', 'link', 'ltc', 'bnb', 'dot', 'uni', 'aave', 'xlm', 'trx', 'bch'];
const pick = a => a[Math.floor(Math.random() * a.length)], mix = a => a.map(v => [Math.random(), v]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
const best = { get: k => { try { return +localStorage.getItem('tm-' + k) || 0; } catch { return 0; } }, set: (k, v) => { try { localStorage.setItem('tm-' + k, v); } catch { /* private mode */ } } };
const site = () => location.origin + location.pathname;

function frame(title, key) {
  const st = { run: 0 }, score = h('span'), res = h('p', { class: 'res', 'aria-live': 'polite' }), body = h('div', { style: 'display:grid;gap:12px;grid-template-columns:minmax(0,1fr)' }), nextB = h('button', { type: 'button', class: 'btn ink' }, 'Next round'), share = h('button', { type: 'button', class: 'btn' }, 'Copy result');
  const show = () => { score.textContent = `Streak ${st.run}, best ${best.get(key)}`; };
  st.done = ok => { st.run = ok ? st.run + 1 : 0; if (st.run > best.get(key)) best.set(key, st.run); show(); nextB.hidden = false; nextB.focus({ preventScroll: true }); };
  share.onclick = () => copy(`${title}: my best streak is ${best.get(key)}. Same Day, Every Year\n${site()}`, 'Result copied');
  show(); return { st, res, body, nextB, el: h('div', { class: 'game' }, h('h3', {}, title), body, res, h('div', { class: 'row' }, score, h('span', { style: 'display:flex;gap:8px' }, share, nextB))) };
}
async function draw2(test) {                       // a coin that has what the round needs on the chosen day
  for (const id of mix(POOL.filter(i => D.by[i]))) { const s = await series(id), sel = md() === '02-29' ? { md: md(), feb28: true } : { md: md() }, rows = K.yearRows(s, sel).filter(r => r.p !== null && test(s, r)); if (rows.length >= 4) return { id, s, rows }; }
  return null;
}
function guess() {
  const g = frame('Guess the year', 'guess');
  const round = async () => {
    g.res.textContent = ''; g.nextB.hidden = true; const day = K.dayName(md());
    const r = await draw2((s, x) => x.n + 45 <= s.end && s.get(x.n - 45) !== null); if (!r) { g.res.textContent = 'Not enough history on this day. Turn the wheel and try again'; g.nextB.hidden = false; return; }
    const four = mix(r.rows).slice(0, 4), a = pick(four), box = h('div', { class: 'screen' }), pts = [];
    for (let k = -45; k <= 45; k++) { const v = r.s.get(a.n + k); pts.push([k, v === null ? null : 100 * v / a.p]); }
    const opts = h('div', { class: 'opt' }, four.map(x => x.y).sort().map(y => h('button', { type: 'button', class: 'btn', onclick: e => {
      const ok = y === a.y; opts.querySelectorAll('button').forEach(b => { b.disabled = true; if (+b.textContent === a.y) b.classList.add('right'); }); if (!ok) e.target.classList.add('wrong');
      g.res.textContent = `${ok ? 'Right' : 'No'}, it was ${a.y}. ${r.id.toUpperCase()} closed at ${K.price(a.p)} on ${day} ${a.y}.`; g.st.done(ok);
    } }, y)));
    g.body.replaceChildren(h('p', {}, `${D.by[r.id][2]} in the 45 days before and after ${day}. Which year is it?`), box, opts);
    lineChart(box, { label: `Hidden year chart for ${D.by[r.id][2]}`, height: 200, x: [-45, 45], xticks: [[-45, '-45 days'], [0, K.dayName(md()).replace(/(\d+ \w{3})\w*/, '$1')], [45, '+45 days']], fmt: v => String(Math.round(v)), ref: { v: 100 }, series: [{ name: r.id, color: '#161A2B', width: 2.5, pts }], tip: k => [`Day ${k > 0 ? '+' : ''}${k}`, `${pts[k + 45][1].toFixed(0)}, where the day is 100`] });
  };
  g.nextB.onclick = round; round(); return g.el;
}
function hilo() {
  const g = frame('Higher or lower', 'hilo');
  const round = async () => {
    g.res.textContent = ''; g.nextB.hidden = true; const day = K.dayName(md()), r = await draw2(() => true); if (!r) { g.res.textContent = 'Not enough history on this day. Turn the wheel and try again'; g.nextB.hidden = false; return; }
    const [a, b] = mix(r.rows).slice(0, 2).sort((x, y) => x.y - y.y), hi = a.p >= b.p ? a : b;
    const opts = h('div', { class: 'opt b2 big2' }, [a, b].map(x => h('button', { type: 'button', class: 'btn', onclick: e => {
      const ok = x.p === hi.p; [...opts.children].forEach((q, i) => { const v = [a, b][i]; q.disabled = true; q.replaceChildren(h('span', {}, `${v.y}`, h('br'), h('span', { style: 'font-size:18px' }, K.price(v.p)))); if (v === hi) q.classList.add('right'); }); if (!ok) e.currentTarget.classList.add('wrong');
      g.res.textContent = `${ok ? 'Right' : 'No'}. ${hi.y} was higher, ${K.times(hi.p / (hi === a ? b : a).p)} the price in ${(hi === a ? b : a).y}.`; g.st.done(ok);
    } }, String(x.y))));
    g.body.replaceChildren(h('p', {}, `On ${day}, did ${D.by[r.id][2]} close higher in ${a.y} or in ${b.y}?`), opts);
  };
  g.nextB.onclick = round; round(); return g.el;
}
export async function games(el) {
  el.replaceChildren(h('h2', {}, 'Play with the past'), h('p', { class: 'sub' }, 'Both games use the day on the wheel and real closes. Your best streak stays in this browser.'), h('div', { class: 'games' }, guess(), hilo()));
}
