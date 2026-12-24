// Canvas candlestick chart with touch pan / pinch zoom, drawing tools, overlays and draggable order lines.
import { wall } from './data.js';
const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const POINTS = { trend: 2, ray: 2, rect: 2, fib: 2, hline: 1 };

export class Chart {
  constructor(el, opts = {}) {
    this.el = el; this.bars = []; this.tfSec = 60; this.drawings = opts.drawings || []; this.overlays = []; this.lines = []; this.emas = [];
    this.tool = 'cursor'; this.pending = null; this.selected = null; this.bw = 7; this.offset = 3; this.yZoom = 1; this.yShift = 0;
    this.tz = opts.tz || 'ET'; this.hideDate = !!opts.hideDate; this.decimals = opts.decimals ?? 2; this.magnet = true;
    this.static = !!opts.static; this.axisTime = opts.axisTime !== false; this.fixed = null; this.onTap = opts.onTap; this.onLineDrag = opts.onLineDrag; this.onDrawingsChange = opts.onDrawingsChange;
    this.canvas = document.createElement('canvas'); el.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d');
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(el);
    if (!this.static) this.bind(); this.resize();
  }
  destroy() { this.ro.disconnect(); this.canvas.remove(); }
  resize() {
    const r = this.el.getBoundingClientRect(), d = window.devicePixelRatio || 1;
    if (!r.width) return;
    this.w = r.width; this.h = r.height; this.canvas.width = r.width * d; this.canvas.height = r.height * d;
    this.ctx.setTransform(d, 0, 0, d, 0, 0); this.onResize?.(); this.draw();
  }
  get pw() { return this.w - 62; }
  get ph() { return this.h - 22; }
  setBars(bars, tfSec, { reset = false, fit = 0 } = {}) {
    this.bars = bars; this.tfSec = tfSec;
    if (reset) { this.offset = 4; this.yZoom = 1; this.yShift = 0; this.bw = 7; }
    if (fit && this.pw) { this.bw = Math.max(2, Math.min(30, this.pw / (fit + 4))); this.offset = 2; }
    this.draw();
  }
  // index <-> screen
  x(i) { return this.pw - (this.bars.length - 1 - i + this.offset) * this.bw; }
  idx(x) { return this.bars.length - 1 + this.offset - (this.pw - x) / this.bw; }
  y(p) { return (this.max - p) / (this.max - this.min) * this.ph; }
  price(y) { return this.max - y / this.ph * (this.max - this.min); }
  tToIdx(t) {
    const b = this.bars, n = b.length; if (!n) return 0;
    if (t >= b[n - 1].t) return n - 1 + (t - b[n - 1].t) / this.tfSec;
    if (t < b[0].t) return (t - b[0].t) / this.tfSec;
    let lo = 0, hi = n - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (b[m].t <= t) lo = m; else hi = m - 1; }
    return lo;
  }
  idxToT(i) {
    const b = this.bars, n = b.length, k = Math.round(i);
    if (k >= n) return b[n - 1].t + (k - n + 1) * this.tfSec;
    if (k < 0) return b[0].t + k * this.tfSec;
    return b[k].t;
  }
  range() {
    const a = Math.max(0, Math.floor(this.idx(0))), z = Math.min(this.bars.length - 1, Math.ceil(this.idx(this.pw)));
    let lo = Infinity, hi = -Infinity;
    for (let i = a; i <= z; i++) { lo = Math.min(lo, this.bars[i].l); hi = Math.max(hi, this.bars[i].h); }
    for (const l of this.lines) if (l.fit) { lo = Math.min(lo, l.price); hi = Math.max(hi, l.price); }
    if (!isFinite(lo)) { lo = 0; hi = 1; }
    const span = (hi - lo || 1) * 1.14 * this.yZoom, mid = (hi + lo) / 2 + this.yShift;
    this.min = mid - span / 2; this.max = mid + span / 2; this.a = a; this.z = z;
    if (this.fixed) { this.min = this.fixed.min; this.max = this.fixed.max; }
  }
  fmtTime(t, full) {
    const d = new Date((wall(t) - (this.tz === 'CT' ? 3600 : 0)) * 1000);
    const hm = `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
    const day = this.hideDate ? '' : `${DAY[d.getUTCDay()]} ${MON[d.getUTCMonth()]} ${d.getUTCDate()}`;
    if (this.tfSec >= 86400) return this.hideDate ? '' : `${MON[d.getUTCMonth()]} ${d.getUTCDate()}${full ? ' ' + d.getUTCFullYear() : ''}`;
    return full ? `${day} ${hm} ${this.tz}`.trim() : hm;
  }
  draw() {
    if (!this.w) return;
    if (!this.raf) this.raf = requestAnimationFrame(() => { this.raf = 0; this.render(); });
  }
  render() {
    const c = this.ctx, pw = this.pw, ph = this.ph;
    const C = { bg: css('--chart-bg'), grid: css('--chart-grid'), text: css('--muted'), up: css('--up'), down: css('--down'), accent: css('--accent'), ink: css('--text'), e1: css('--ema1'), e2: css('--ema2') };
    c.fillStyle = C.bg; c.fillRect(0, 0, this.w, this.h);
    if (!this.bars.length) return;
    this.range();
    c.font = '11px "JetBrains Mono", ui-monospace, monospace'; c.textBaseline = 'middle'; c.lineWidth = 1;
    // grid and axes
    const raw = (this.max - this.min) / Math.max(3, ph / 55), mag = 10 ** Math.floor(Math.log10(raw));
    const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= raw);
    c.textAlign = 'left';
    for (let p = Math.ceil(this.min / step) * step; p < this.max; p += step) {
      const y = Math.round(this.y(p)) + .5; c.strokeStyle = C.grid; c.beginPath(); c.moveTo(0, y); c.lineTo(pw, y); c.stroke();
      c.fillStyle = C.text; c.fillText(p.toFixed(this.decimals), pw + 6, y);
    }
    const every = Math.max(1, Math.ceil(70 / this.bw)); c.textAlign = 'center';
    for (let i = this.a - (this.a % every); i <= this.z; i += every) {
      if (i < 0) continue; const x = Math.round(this.x(i)) + .5;
      c.strokeStyle = C.grid; c.beginPath(); c.moveTo(x, 0); c.lineTo(x, ph); c.stroke();
      c.fillStyle = C.text; if (this.axisTime) c.fillText(this.fmtTime(this.bars[i].t), x, ph + 11);
    }
    c.save(); c.beginPath(); c.rect(0, 0, pw, ph); c.clip(); this.placed = [];
    for (const o of this.overlays) if (o.kind === 'box' || o.kind === 'band') this.overlay(c, o, C);
    const body = Math.max(1, Math.floor(this.bw * .66));
    for (let i = this.a; i <= this.z; i++) {
      const b = this.bars[i], x = Math.round(this.x(i)), col = b.c >= b.o ? C.up : C.down;
      c.fillStyle = col; c.fillRect(x, this.y(b.h), 1, Math.max(1, this.y(b.l) - this.y(b.h)));
      const t = this.y(Math.max(b.o, b.c)), bt = this.y(Math.min(b.o, b.c));
      c.fillRect(x - Math.floor(body / 2), t, body, Math.max(1, bt - t));
    }
    this.emas.forEach((series, n) => {
      c.strokeStyle = n ? C.e2 : C.e1; c.beginPath();
      for (let i = this.a; i <= this.z; i++) i === this.a ? c.moveTo(this.x(i), this.y(series[i])) : c.lineTo(this.x(i), this.y(series[i]));
      c.stroke();
    });
    for (const o of this.overlays) if (o.kind !== 'box' && o.kind !== 'band') this.overlay(c, o, C);
    for (const d of this.drawings) this.drawing(c, d, C, d === this.selected);
    if (this.pending && this.pending.hover) this.drawing(c, { type: this.pending.type, pts: [this.pending.pts[0], this.pending.hover] }, C, true);
    else if (this.pending) this.dot(c, this.pending.pts[0], C.accent);
    c.restore();
    for (const l of this.lines) {
      const y = Math.round(this.y(l.price)) + .5; if (y < 0 || y > ph) continue;
      c.strokeStyle = l.color; c.setLineDash(l.dash ? [5, 4] : []); c.beginPath(); c.moveTo(0, y); c.lineTo(pw, y); c.stroke(); c.setLineDash([]);
      c.textAlign = 'left';
      if (l.label) {
        const wd = c.measureText(l.label).width + 14; c.fillStyle = l.color; c.fillRect(6, y - 9, wd, 18); c.fillStyle = '#fff'; c.fillText(l.label, 13, y);
        if (l.drag) { c.fillStyle = l.color; c.beginPath(); c.arc(pw - 14, y, 6, 0, 7); c.fill(); }
      }
      this.tag(c, l.price, l.color, '#fff');
    }
    const last = this.bars[this.bars.length - 1]; if (!this.static) this.tag(c, last.c, last.c >= last.o ? C.up : C.down, '#fff');
    if (this.cross) {
      const { x, y } = this.cross, i = Math.max(0, Math.min(this.bars.length - 1, Math.round(this.idx(x)))), b = this.bars[i];
      c.strokeStyle = C.text; c.setLineDash([3, 3]); c.beginPath(); c.moveTo(this.x(i), 0); c.lineTo(this.x(i), ph); c.moveTo(0, y); c.lineTo(pw, y); c.stroke(); c.setLineDash([]);
      this.tag(c, this.price(y), C.ink, C.bg);
      const f = v => v.toFixed(this.decimals);
      c.textAlign = 'left'; c.fillStyle = C.bg; c.globalAlpha = .9; c.fillRect(0, 0, pw, 34); c.globalAlpha = 1; c.fillStyle = C.ink;
      c.fillText(this.fmtTime(b.t, true), 8, 10); c.fillText(`O ${f(b.o)}  H ${f(b.h)}  L ${f(b.l)}  C ${f(b.c)}`, 8, 25);
    }
  }
  tag(c, p, bg, fg) {
    const y = this.y(p); if (y < 0 || y > this.ph) return;
    c.fillStyle = bg; c.fillRect(this.pw + 1, y - 9, 61, 18); c.fillStyle = fg; c.textAlign = 'left'; c.fillText(p.toFixed(this.decimals), this.pw + 6, y);
  }
  dot(c, pt, col) { c.fillStyle = col; c.beginPath(); c.arc(this.x(this.tToIdx(pt.t)), this.y(pt.p), 5, 0, 7); c.fill(); }
  overlay(c, o, C) {
    const col = o.color === 'up' ? C.up : o.color === 'down' ? C.down : o.color === 'ink' ? C.ink : C.accent;
    c.strokeStyle = col; c.fillStyle = col; c.lineWidth = 1;
    const X = i => this.x(i), Y = p => this.y(p);
    if (o.kind === 'box') {
      const x1 = X(o.from) - this.bw / 2, x2 = o.to === undefined ? this.pw : X(o.to) + this.bw / 2;
      c.globalAlpha = .16; c.fillRect(x1, Y(o.top), x2 - x1, Y(o.bot) - Y(o.top)); c.globalAlpha = .9; c.strokeRect(x1 + .5, Y(o.top) + .5, x2 - x1, Y(o.bot) - Y(o.top));
      if (o.label) { c.textAlign = 'left'; c.fillText(o.label, Math.max(4, x1 + 4), Math.max(9, Y(o.top) - 8)); }
    } else if (o.kind === 'band') {
      c.globalAlpha = .08; c.fillRect(X(o.from) - this.bw / 2, 0, X(o.to) - X(o.from) + this.bw, this.ph); c.globalAlpha = .8;
      if (o.label) { c.textAlign = 'left'; c.fillText(o.label, X(o.from), this.ph - 8); }
    } else if (o.kind === 'seg') {
      c.setLineDash(o.dash ? [4, 3] : []); c.beginPath(); c.moveTo(X(o.from), Y(o.price)); const x2 = o.to === undefined ? this.pw : X(o.to); c.lineTo(x2, Y(o.price)); c.stroke(); c.setLineDash([]);
      if (o.label) { c.textAlign = 'right'; this.label(c, o.label, x2 - 2, Y(o.price) - 8); }
    } else if (o.kind === 'mark') {
      if (!this.bars[o.i]) return;
      const up = o.pos !== 'below', y = up ? Y(this.bars[o.i].h) - 10 : Y(this.bars[o.i].l) + 10, x = X(o.i);
      c.beginPath(); c.moveTo(x, y + (up ? 4 : -4)); c.lineTo(x - 5, y - (up ? 4 : -4)); c.lineTo(x + 5, y - (up ? 4 : -4)); c.fill();
      if (o.label) { c.textAlign = 'center'; c.fillText(o.label, x, y + (up ? -12 : 12)); }
    } else if (o.kind === 'focus') {
      if (!this.bars[o.i]) { c.globalAlpha = 1; return; }
      if (o.label) { c.textAlign = 'center'; c.fillText(o.label, X(o.i), Y(this.bars[o.i].h) - 13); }
      c.lineWidth = 1.5; c.setLineDash([3, 3]); c.strokeRect(X(o.i) - this.bw / 2 - 2, Y(this.bars[o.i].h) - 4, this.bw + 4, Y(this.bars[o.i].l) - Y(this.bars[o.i].h) + 8); c.setLineDash([]); c.lineWidth = 1;
    }
    c.globalAlpha = 1;
  }
  // skip a level label that would print on top of an earlier one
  label(c, text, x, y) {
    const w = c.measureText(text).width;
    if (this.placed.some(p => Math.abs(p.y - y) < 12 && x - w < p.x && x > p.x - p.w)) return;
    this.placed.push({ x, y, w }); c.fillText(text, x, y);
  }
  drawing(c, d, C, sel) {
    const P = d.pts.map(p => ({ x: this.x(this.tToIdx(p.t)), y: this.y(p.p), p: p.p }));
    const [a, b] = P; c.strokeStyle = C.accent; c.fillStyle = C.accent; c.lineWidth = sel ? 2 : 1.25;
    c.beginPath();
    if (d.type === 'hline') { c.moveTo(0, a.y); c.lineTo(this.pw, a.y); c.stroke(); c.textAlign = 'right'; c.fillText(a.p.toFixed(this.decimals), this.pw - 4, a.y - 8); }
    else if (d.type === 'trend') { c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke(); }
    else if (d.type === 'ray') { c.moveTo(a.x, a.y); c.lineTo(Math.max(this.pw, a.x), a.y); c.stroke(); }
    else if (d.type === 'rect') { const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y), w = Math.abs(b.x - a.x), h = Math.abs(b.y - a.y); c.globalAlpha = .14; c.fillRect(x, y, w, h); c.globalAlpha = 1; c.strokeRect(x, y, w, h); }
    else if (d.type === 'fib') {
      const x1 = Math.min(a.x, b.x), x2 = Math.max(a.x, b.x) + 40;
      for (const r of [0, .5, .618, .786, 1]) {
        const p = b.p + (a.p - b.p) * r, y = this.y(p); c.globalAlpha = r === .5 ? 1 : .55; c.beginPath(); c.moveTo(x1, y); c.lineTo(x2, y); c.stroke();
        c.textAlign = 'left'; c.fillText(String(r), x2 + 3, y);
      }
      c.globalAlpha = 1;
    }
    if (sel) for (const q of P) { c.beginPath(); c.arc(q.x, q.y, 5, 0, 7); c.fill(); }
    c.lineWidth = 1;
  }
  point(x, y) {
    let i = Math.round(this.idx(x)), p = this.price(y);
    const b = this.bars[i];
    if (this.magnet && b) for (const v of [b.h, b.l]) if (Math.abs(this.y(v) - y) < 12) p = v;
    return { t: this.idxToT(i), p };
  }
  hit(x, y) {
    const dist = (a, b) => { const dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(x - a.x - t * dx, y - a.y - t * dy); };
    return [...this.drawings].reverse().find(d => {
      const P = d.pts.map(p => ({ x: this.x(this.tToIdx(p.t)), y: this.y(p.p) })), [a, b] = P;
      if (d.type === 'hline') return Math.abs(y - a.y) < 10;
      if (d.type === 'ray') return Math.abs(y - a.y) < 10 && x >= a.x;
      if (d.type === 'rect' || d.type === 'fib') return x >= Math.min(a.x, b.x) - 8 && x <= Math.max(a.x, b.x) + 8 && y >= Math.min(a.y, b.y) - 8 && y <= Math.max(a.y, b.y) + 8;
      return dist(a, b) < 10;
    });
  }
  setTool(t) { this.tool = t; this.pending = null; this.selected = null; this.draw(); }
  changed() { this.onDrawingsChange?.(this.drawings); this.draw(); }
  deleteSelected() { const i = this.drawings.indexOf(this.selected); if (i >= 0) this.drawings.splice(i, 1); this.selected = null; this.changed(); }
  clearDrawings() { this.drawings.length = 0; this.selected = null; this.pending = null; this.changed(); }
  zoom(f, x = this.pw) {
    const i = this.idx(x); this.bw = Math.max(1.5, Math.min(40, this.bw * f));
    this.offset = i - (this.bars.length - 1) + (this.pw - x) / this.bw; this.clamp(); this.draw();
  }
  clamp() { const vis = this.pw / this.bw; this.offset = Math.max(-(this.bars.length - 5), Math.min(vis - 5, this.offset)); }
  toEnd() { this.offset = 4; this.yShift = 0; this.yZoom = 1; this.draw(); }
  tap(x, y) {
    if (x > this.pw || y > this.ph) return;
    if (this.tool !== 'cursor') {
      const pt = this.point(x, y), n = POINTS[this.tool];
      if (n === 1) { this.drawings.push({ type: this.tool, pts: [pt] }); }
      else if (!this.pending) { this.pending = { type: this.tool, pts: [pt] }; this.draw(); return; }
      else { this.drawings.push({ type: this.tool, pts: [this.pending.pts[0], pt] }); this.pending = null; }
      this.tool = 'cursor'; this.onToolDone?.(); this.changed(); return;
    }
    const i = Math.round(this.idx(x));
    const d = this.hit(x, y);
    if (d !== this.selected) { this.selected = d || null; this.onSelect?.(this.selected); }
    if (!d) this.onTap?.({ i: Math.max(0, Math.min(this.bars.length - 1, i)), price: this.price(y), x, y, inRange: i >= 0 && i < this.bars.length });
    this.draw();
  }
  bind() {
    const cv = this.canvas, pts = new Map(); let start = null, moved = false, hold = null, pinch = null, drag = null;
    const pos = e => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    cv.addEventListener('pointerdown', e => {
      cv.setPointerCapture(e.pointerId); const p = pos(e); pts.set(e.pointerId, p); e.preventDefault();
      if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), bw: this.bw }; moved = true; clearTimeout(hold); return; }
      start = { ...p, offset: this.offset, yShift: this.yShift, yZoom: this.yZoom, axis: p.x > this.pw }; moved = false;
      drag = this.lines.find(l => l.drag && Math.abs(this.y(l.price) - p.y) < 16) || null;
      if (this.tool === 'cursor' && !drag) hold = setTimeout(() => { if (!moved) { this.cross = p; this.draw(); } }, 300);
    });
    cv.addEventListener('pointermove', e => {
      const p = pos(e);
      if (!pts.has(e.pointerId)) { if (e.pointerType === 'mouse') { this.cross = p.x < this.pw ? p : null; if (this.pending) this.pending.hover = this.point(p.x, p.y); this.draw(); } return; }
      pts.set(e.pointerId, p);
      if (pinch && pts.size === 2) { const [a, b] = [...pts.values()]; const f = Math.hypot(a.x - b.x, a.y - b.y) / (pinch.d || 1); this.zoom(pinch.bw * f / this.bw, (a.x + b.x) / 2); return; }
      if (!start) return;
      const dx = p.x - start.x, dy = p.y - start.y;
      if (Math.hypot(dx, dy) > 6) moved = true;
      if (!moved) return;
      if (drag) { drag.price = this.price(p.y); this.onLineDrag?.(drag, false); this.draw(); return; }
      if (this.cross && e.pointerType !== 'mouse') { this.cross = p; this.draw(); return; }
      clearTimeout(hold);
      if (start.axis) this.yZoom = Math.max(.2, Math.min(6, start.yZoom * Math.exp(dy / 200)));
      else {
        this.offset = start.offset + dx / this.bw; this.clamp();
        if (this.yShift !== 0 || Math.abs(dy) > 30) this.yShift = start.yShift + dy / this.ph * (this.max - this.min);
      }
      this.draw();
    });
    const up = e => {
      if (!pts.has(e.pointerId)) return; const p = pos(e); pts.delete(e.pointerId); clearTimeout(hold);
      if (pinch) { if (!pts.size) { pinch = null; start = null; } return; }
      if (drag && moved) this.onLineDrag?.(drag, true);
      else if (this.cross && e.pointerType !== 'mouse') this.cross = null;
      else if (!moved && e.type === 'pointerup') this.tap(p.x, p.y);
      drag = null; start = null; this.draw();
    };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && !pts.size) { this.cross = null; this.draw(); } });
    cv.addEventListener('wheel', e => { e.preventDefault(); this.zoom(e.deltaY < 0 ? 1.12 : .89, pos(e).x); }, { passive: false });
    cv.addEventListener('dblclick', () => this.toEnd());
  }
}
