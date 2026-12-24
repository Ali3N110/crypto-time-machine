// The share card: 1600x900, drawn on a canvas. The page, the daily Action and the social preview all use this file.
import * as K from './core.js';
import { drawWheel } from './dial.js';
import { sparkPath } from './charts.js';

const INK = '#161A2B', SUN = '#FFC21A', CREAM = '#FFFBEF', UP = '#1557C0', DOWN = '#C2351C', T2 = '#494E63', RED = '#D9371F';
const font = (px, w = 600) => `${w} ${px}px Archivo, sans-serif`;
export const SITE = 'ali3n110.github.io/crypto-time-machine';

function fit(c, text, max, px, w = 600) { do { c.font = font(px, w); px -= 1; } while (c.measureText(text).width > max && px > 12); return px + 1; }
function lines(c, text, max) { const out = []; let l = ''; for (const w of text.split(' ')) { if (c.measureText(l + ' ' + w).width > max && l) { out.push(l); l = w; } else l = l ? l + ' ' + w : w; } out.push(l); return out; }
// Two lines of similar length read better than one long line and one short word.
function balance(c, text, max) { let b = lines(c, text, max); if (b.length < 2) return b; const n = b.length; for (let m = max; m > 200; m -= 20) { const t = lines(c, text, m); if (t.length > n) break; b = t; } return b; }

function tile(c, r, x, y, w, ht, o) {
  c.fillStyle = r.live ? '#fff' : CREAM; c.beginPath(); c.roundRect(x, y, w, ht, 14); c.fill();
  if (r.live) { c.strokeStyle = SUN; c.lineWidth = 5; c.beginPath(); c.roundRect(x + 2.5, y + 2.5, w - 5, ht - 5, 12); c.stroke(); }
  const p = o.pad, tag = r.live ? (o.inline ? 'now' : `${r.y} now`) : String(r.y);
  c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillStyle = T2; c.font = font(o.year); c.fillText(tag, x + p, y + o.y1);
  const chg = r.chg === undefined ? '' : (r.chg > 0 ? '\u25B2 ' : r.chg < 0 ? '\u25BC ' : '') + K.pct(r.chg, false);
  c.fillStyle = r.chg > 0 ? UP : DOWN;
  if (o.inline) { const free = w - 2 * p - c.measureText(tag).width - 10; fit(c, chg || ' ', free, o.chg); c.textAlign = 'right'; c.fillText(chg, x + w - p, y + o.y1); c.textAlign = 'left'; }
  else { fit(c, chg || ' ', w - 2 * p, o.chg); c.fillText(chg, x + p, y + o.y3); }
  c.fillStyle = INK; const t = r.p === null ? 'no price' : K.price(r.p, o.unit); fit(c, t, w - 2 * p, o.price, 700); c.fillText(t, x + p, y + o.y2);
  if (o.spark && r.mini) {
    const k = sparkPath(r.mini, w - 2 * p, o.spark), sy = y + ht - o.spark - 14;
    c.save(); c.translate(x + p, sy); c.strokeStyle = INK; c.lineWidth = 3; c.lineJoin = 'round'; c.stroke(new Path2D(k.d));
    if (k.y !== null) { c.fillStyle = RED; c.beginPath(); c.arc((w - 2 * p) / 2, k.y, 8, 0, 7); c.fill(); } c.restore();
  }
}
function grid(c, rows, x0, y0, W, H, unit, og) {
  const n = rows.length, cols = n <= 7 ? Math.max(n, 3) : n <= 10 ? 5 : n <= 12 ? 6 : n <= 18 ? 6 : Math.ceil(n / 3), nr = Math.ceil(n / (n <= 7 ? 7 : cols)), g = 12;
  const w = Math.min((W - g * (cols - 1)) / cols, og ? 999 : 340), ht = (H - g * (nr - 1)) / nr;
  const o = og ? { pad: 14, year: 24, y1: 36, price: 34, y2: 78, chg: 22, y3: 110 } : nr === 1 ? { pad: 18, year: 34, y1: 50, price: 52, y2: 112, chg: 34, y3: 158, spark: 96 } : nr === 2 ? { pad: 18, year: 32, y1: 46, price: 58, y2: 108, chg: 32, inline: true } : { pad: 16, year: 27, y1: 36, price: 48, y2: 82, chg: 26, inline: true };
  const wide = Math.min(cols, n) * (w + g) - g;
  rows.forEach((r, i) => tile(c, r, x0 + (W - (nr === 1 ? wide : W)) / 2 + (i % cols) * (w + g), y0 + Math.floor(i / cols) * (ht + g), w, ht, { ...o, unit }));
}
const ready = () => Promise.all([document.fonts.load('600 40px Archivo'), document.fonts.load('700 40px Archivo')]);
const canvas = (w, h) => { const e = document.createElement('canvas'); e.width = w; e.height = h; return [e, e.getContext('2d')]; };

export function finding({ coin, rows, unit, dayText, moving }) { return K.headline(unit === '$' ? coin[1] : `${coin[1]} in ${unit}`, rows, dayText, moving); }

export async function cardCanvas(o) {
  await ready();
  const [e, c] = canvas(1600, 900), W = 1600, { coin, rows, unit, usd, sel, dayText, slot } = o;
  c.fillStyle = SUN; c.fillRect(0, 0, W, 900);
  c.fillStyle = INK; c.textBaseline = 'alphabetic'; c.textAlign = 'left'; c.font = font(32); c.fillText(`${coin[2]} (${coin[1]})`, 60, 62);
  c.textAlign = 'right'; c.fillText('Same Day, Every Year', W - 60, 62);
  c.textAlign = 'center'; const text = finding(o); let px = 64, ls; do { c.font = font(px, 700); ls = balance(c, text, 1440); px -= 2; } while (ls.length > 2);
  px += 2; ls.forEach((l, i) => c.fillText(l, W / 2, (ls.length === 1 ? 176 : 142) + i * px * 1.1));
  drawWheel(c, W, W / 2, 262, 3600, slot, null, 1.35);
  const b = K.ifBought(usd, K.yearRows(usd, sel));
  c.fillStyle = CREAM; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
  if (b) { const on = moving(o), t = b.each.length === 1 ? `$100 bought ${on} in ${b.best.y} was worth ${K.usd(b.best.value)} at the last close` : `$100 bought ${on} in ${b.best.y} became ${K.usd(b.best.value)}. In ${b.worst.y}, ${K.usd(b.worst.value)}.`; fit(c, t, 1300, 36); c.fillText(t, W / 2, 452); }
  grid(c, rows.filter(r => r.p !== null || r.gap), 60, 488, W - 120, 310, unit);
  c.fillStyle = '#C9CCDA'; c.textAlign = 'left'; c.font = font(25, 500);
  const lv = rows.find(r => r.live), last = K.niceDate(K.iso(usd.end));
  c.fillText(`UTC daily closes to ${last}${lv ? `. Now: ${new Date(lv.t * 1000).toISOString().slice(11, 16)} UTC, ${K.niceDate(lv.date)}` : ''}. Source: ${coin[7] === 'C' ? 'Coin Metrics' + (lv ? ', DefiLlama (now)' : '') : 'DefiLlama'}`, 60, 836);
  c.fillText('Past prices, not advice', 60, 870);
  c.textAlign = 'right'; c.fillStyle = '#fff'; c.font = font(32); c.fillText('@0x_Ali3N', W - 60, 836); c.font = font(25, 500); c.fillText(SITE, W - 60, 870);
  return e;
}
const moving = o => (o.moving ? `on ${o.dayText}` : 'on this day');

export async function ogCanvas(o) {
  await ready();
  const [e, c] = canvas(1200, 630); c.fillStyle = SUN; c.fillRect(0, 0, 1200, 630);
  c.fillStyle = INK; c.textAlign = 'center'; c.font = font(84, 700); c.fillText('Same Day, Every Year', 600, 118);
  c.font = font(34, 500); c.fillText('Pick a coin, turn the wheel, see that day in every year', 600, 178);
  drawWheel(c, 1200, 600, 246, 2400, o.slot, null, 1.2);
  c.fillStyle = CREAM; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.font = font(30); c.fillText(`${o.coin[2]} on ${o.dayText}`, 600, 420);
  grid(c, o.rows.filter(r => r.p !== null && !r.live).slice(-6), 40, 446, 1120, 126, o.unit, true);
  c.fillStyle = '#C9CCDA'; c.font = font(20, 500); c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillText(`UTC daily closes. ${SITE}   @0x_Ali3N`, 600, 608);
  return e;
}
