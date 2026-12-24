// The date wheel. 366 days on one rim, one pointer. Turning it calls onStep for every day that passes.
import { MONTHS, MLEN, mdOf, dayName } from './core.js';

const STEP = 2 * Math.PI / 366;
const TINTS = ['#FFF1CC', '#FF9B7D', '#8ED9BF', '#A5C8FA'];
const INK = '#161A2B', CREAM = '#FFFBEF', RED = '#D9371F';
const firsts = MLEN.reduce((a, l) => (a.push(a[a.length - 1] + l), a), [0]);
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const wrap = v => ((v % 366) + 366) % 366;

export const radius = w => Math.max(620, w * 0.95);

// Shared with the share card, so the page and the picture show the same object.
export function drawWheel(c, w, cx, top, R, pos, dots, k = 1) {
  const cy = top + R, half = Math.min(Math.PI, Math.asin(Math.min(1, (w / 2 + 40 * k) / R)));
  const at = (slot, r) => { const a = (slot - pos) * STEP; return [cx + r * Math.sin(a), cy - r * Math.cos(a), a]; };
  const band = (a, b, r0, r1, fill) => {
    c.beginPath(); c.arc(cx, cy, r0, a - Math.PI / 2, b - Math.PI / 2); c.arc(cx, cy, r1, b - Math.PI / 2, a - Math.PI / 2, true); c.closePath(); c.fillStyle = fill; c.fill();
  };
  c.beginPath(); c.arc(cx, cy, R, 0, 7); c.fillStyle = INK; c.fill();
  band(-half - .1, half + .1, R - 5 * k, R - 40 * k, CREAM);
  const span = Math.ceil(half / STEP) + 1, gap = R * STEP / k;
  c.textAlign = 'center'; c.textBaseline = 'middle';
  for (let i = -span; i <= span; i++) {
    const slot = Math.round(pos) + i, md = mdOf(slot), day = +md.slice(3), [x, y, a] = at(slot, R - 5 * k);
    const big = day === 1 || day % 5 === 0;
    c.save(); c.translate(x, y); c.rotate(a);
    c.fillStyle = INK; c.fillRect(-(big ? 1 : .5) * k, 0, (big ? 2 : 1) * k, (big ? 12 : 8) * k);
    if (gap > 20 || day % 5 === 0 || day === 1) { c.font = `600 ${(gap > 20 ? 12 : 13) * k}px Archivo, sans-serif`; c.fillText(day, 0, 24 * k); }
    if (dots && dots.has(md)) { c.beginPath(); c.arc(0, 0, 3.5 * k, 0, 7); c.fillStyle = RED; c.fill(); }
    c.restore();
  }
  const y0 = Math.floor((pos - span) / 366), y1 = Math.floor((pos + span) / 366);
  for (let t = y0; t <= y1; t++) for (let m = 0; m < 12; m++) {
    const from = t * 366 + firsts[m] - .5, to = from + MLEN[m];
    const a = Math.max((from - pos) * STEP, -half - .1), b = Math.min((to - pos) * STEP, half + .1);
    if (b <= a) continue;
    band(a, b, R - 43 * k, R - 84 * k, TINTS[m % 4]);
    // the name slides along its month so that it stays readable while any part of the month is in view
    c.font = `600 ${20 * k}px Archivo, sans-serif`;
    const pad = (c.measureText(MONTHS[m]).width / 2 + 12 * k) / (R - 64 * k), lo = Math.max((from - pos) * STEP, -half + 46 * k / R) + pad, hi = Math.min((to - pos) * STEP, half - 46 * k / R) - pad;
    if (hi < lo) continue;
    const g = Math.min(hi, Math.max(lo, ((from + to) / 2 - pos) * STEP));
    c.save(); c.translate(cx + (R - 63 * k) * Math.sin(g), cy - (R - 63 * k) * Math.cos(g)); c.rotate(g); c.fillStyle = INK; c.fillText(MONTHS[m], 0, 1 * k); c.restore();
  }
  // pointer
  c.fillStyle = RED;
  c.beginPath(); c.moveTo(cx - 13 * k, top - 16 * k); c.lineTo(cx + 13 * k, top - 16 * k); c.lineTo(cx + 1.5 * k, top + 8 * k); c.lineTo(cx + 1.5 * k, top + 18 * k); c.lineTo(cx - 1.5 * k, top + 18 * k); c.lineTo(cx - 1.5 * k, top + 8 * k); c.closePath(); c.fill();
}

export class Dial {
  constructor(root, canvas, slot, onStep, onSettle) {
    Object.assign(this, { root, canvas, pos: slot, slot, onStep, onSettle, dots: null, raf: 0 });
    this.ctx = canvas.getContext('2d');
    new ResizeObserver(() => this.size()).observe(root);
    this.size(); this.bind(); this.say();
    if (document.fonts) document.fonts.load('600 20px Archivo').then(() => this.draw());
  }
  size() {
    const w = this.root.clientWidth, h = this.canvas.clientHeight, d = Math.min(2.5, devicePixelRatio || 1);
    this.w = w; this.h = h; this.R = radius(w);
    this.canvas.width = Math.round(w * d); this.canvas.height = Math.round(h * d);
    this.ctx.setTransform(d, 0, 0, d, 0, 0); this.draw();
  }
  draw() { this.ctx.clearRect(0, 0, this.w, this.h); drawWheel(this.ctx, this.w, this.w / 2, 20, this.R, this.pos, this.dots); }
  say() {
    this.root.setAttribute('aria-valuenow', this.slot + 1);
    this.root.setAttribute('aria-valuetext', dayName(mdOf(this.slot)));
  }
  move(pos) {
    this.pos = pos;
    const s = wrap(Math.round(pos));
    if (s !== this.slot) { this.slot = s; this.say(); this.onStep(s); }
    this.draw();
  }
  stop() { cancelAnimationFrame(this.raf); this.raf = 0; }
  settle() { this.pos = this.slot; this.draw(); this.onSettle(this.slot); }
  // Turn to a slot by the short way round. Every day on the way is shown.
  to(slot, ms = 700) {
    this.stop();
    let d = wrap(slot - this.pos); if (d > 183) d -= 366;
    if (still() || !d || document.hidden) { this.move(slot); this.settle(); return; }
    const from = this.pos, t0 = performance.now(), T = Math.min(1500, ms + Math.abs(d) * 4);
    const go = t => {
      const k = Math.min(1, Math.max(0, (t - t0) / T)), e = k < .5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2;
      this.move(from + d * e);
      if (k < 1) this.raf = requestAnimationFrame(go); else this.settle();
    };
    this.raf = requestAnimationFrame(go);
  }
  bind() {
    const el = this.root; let x0 = null, p0 = 0, lx = 0, lt = 0, v = 0, far = 0;
    el.addEventListener('pointerdown', e => {
      if (e.button || e.target.closest('button,select,a')) return;
      this.stop(); el.setPointerCapture(e.pointerId); x0 = lx = e.clientX; lt = e.timeStamp; p0 = this.pos; v = far = 0; el.classList.add('held');
    });
    el.addEventListener('pointermove', e => {
      if (x0 === null) return;
      const px = this.R * STEP; far = Math.max(far, Math.abs(e.clientX - x0));
      const dt = Math.max(1, e.timeStamp - lt); v = .7 * v + .3 * (-(e.clientX - lx) / px / dt); lx = e.clientX; lt = e.timeStamp;
      this.move(p0 - (e.clientX - x0) / px);
    });
    const up = e => {
      if (x0 === null) return;
      x0 = null; el.classList.remove('held');
      if (far < 5) {                                           // a tap on the rim turns to that day
        const b = el.getBoundingClientRect(), dx = e.clientX - b.left - this.w / 2;
        if (e.type === 'pointerup' && Math.abs(dx) > 8) this.to(wrap(Math.round(this.pos + Math.asin(Math.max(-1, Math.min(1, dx / this.R))) / STEP)), 300); else this.settle();
        return;
      }
      if (e.timeStamp - lt > 80) v = 0;
      if (still() || Math.abs(v) < .004) { this.to(this.slot, 120); return; }
      let last = performance.now();
      const glide = t => {
        const dt = Math.min(40, t - last); last = t; v *= Math.exp(-dt / 260); this.move(this.pos + v * dt);
        if (Math.abs(v) > .004) this.raf = requestAnimationFrame(glide); else this.to(this.slot, 120);
      };
      this.raf = requestAnimationFrame(glide);
    };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    el.addEventListener('keydown', e => {
      if (e.target !== el) return;
      const md = mdOf(this.slot), m = +md.slice(0, 2) - 1, d = +md.slice(3) - 1, mon = k => { const n = (m + k + 12) % 12; return firsts[n] + Math.min(d, MLEN[n] - 1); };
      const to = { ArrowRight: this.slot + 1, ArrowUp: this.slot + 1, ArrowLeft: this.slot - 1, ArrowDown: this.slot - 1, PageUp: mon(1), PageDown: mon(-1), Home: 0, End: 365 }[e.key];
      if (to === undefined) return;
      e.preventDefault(); this.to(wrap(to), 120);
    });
  }
}
