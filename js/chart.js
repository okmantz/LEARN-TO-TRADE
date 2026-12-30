// Canvas candlestick chart: smooth pan, pinch and wheel zoom, axis scaling, momentum, drawing tools that
// work by dragging or by two taps, movable and resizable drawings, and draggable order lines.
import { wall, bucketKey } from './data.js';
const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const AXIS_W = 64, AXIS_H = 22, MIN_BW = 1.5, MAX_BW = 48;
export const TOOL_HELP = {
  rect: 'Drag from one corner to the other to draw a box', trend: 'Drag from the start to the end', fib: 'Drag from the start of the move to the end',
  zone: 'Tap a candle to mark its body, or drag from open to close', long: 'Press at the entry, drag down to the stop, let go', short: 'Press at the entry, drag up to the stop, let go',
  hline: 'Press, slide to the price, let go', ray: 'Press where the ray starts, let go', brush: 'Draw freehand with your finger or mouse',
};
const ONE_POINT = new Set(['hline', 'ray']);
export const DRAW_COLORS = ['accent', 'up', 'down', 'blue', 'ink'];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const segDist = (x, y, a, b) => { const dx = b.x - a.x, dy = b.y - a.y, t = clamp(((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1); return Math.hypot(x - a.x - t * dx, y - a.y - t * dy); };

let palette = null, paletteKey = '';
function colors() {
  const key = document.documentElement.dataset.theme || '';
  if (!palette || key !== paletteKey) {
    const s = getComputedStyle(document.documentElement), v = n => s.getPropertyValue(n).trim();
    palette = { bg: v('--chart-bg'), grid: v('--chart-grid'), text: v('--muted'), up: v('--up'), down: v('--down'), accent: v('--accent'), ink: v('--text'), e1: v('--ema1'), e2: v('--ema2'), blue: v('--ema1') };
    paletteKey = key;
  }
  return palette;
}

export class Chart {
  constructor(el, opts = {}) {
    this.el = el; this.bars = []; this.tfSec = 60; this.drawings = opts.drawings || []; this.overlays = []; this.lines = []; this.emas = [];
    this.tool = 'cursor'; this.pending = null; this.draft = null; this.selected = null; this.bw = 8; this.offset = 4; this.manual = null; this.pad = .09;
    this.tz = opts.tz || 'ET'; this.hideDate = !!opts.hideDate; this.decimals = opts.decimals ?? 2; this.magnet = opts.magnet ?? true;
    this.static = !!opts.static; this.axisTime = opts.axisTime !== false; this.fixed = null; this.color = 0; this.history = [];
    this.minBw = opts.minBw ?? MIN_BW; this.axisFmt = opts.axisFmt; // the backtest chart zooms out to years
    this.scrollPage = !!opts.scrollPage; // lesson charts let a vertical swipe scroll the page
    this.placing = false; // when true a tap always goes to onTap, even on top of a drawing
    this.onTap = opts.onTap; this.onLineDrag = opts.onLineDrag; this.onDrawingsChange = opts.onDrawingsChange;
    this.canvas = document.createElement('canvas'); this.canvas.tabIndex = 0; this.canvas.setAttribute('aria-label', 'Price chart. Drag to pan, pinch or scroll to zoom, double tap to fit.'); el.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d');
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(el);
    if (!this.static) this.bind();
    this.touchMode();
    this.resize();
  }
  destroy() {
    this.ro.disconnect(); cancelAnimationFrame(this.animRaf); cancelAnimationFrame(this.raf); cancelAnimationFrame(this.fling); clearTimeout(this.holdTimer);
    this.unbind?.(); this.canvas.remove(); this.hintEl?.remove(); this.ctrlEl?.remove(); this.dead = true;
  }
  resize() {
    const r = this.el.getBoundingClientRect(), d = Math.min(window.devicePixelRatio || 1, 3);
    if (!r.width || !r.height) return;
    this.w = this.el.clientWidth; this.h = this.el.clientHeight;
    this.canvas.width = Math.round(this.w * d); this.canvas.height = Math.round(this.h * d);
    this.ctx.setTransform(d, 0, 0, d, 0, 0);
    this.onResize?.();
    cancelAnimationFrame(this.raf); this.raf = 0; this.render(); // paint now so a resize never flashes
  }
  get pw() { return (this.w || 360) - AXIS_W; }
  get ph() { return (this.h || 300) - AXIS_H; }

  // ---- view ----
  setBars(bars, tfSec, { reset = false, fit = 0 } = {}) {
    this.bars = bars; this.tfSec = tfSec;
    if (reset) this.resetView();
    if (fit) { this.bw = clamp(this.pw / (fit + 4), 2, 30); this.offset = 3; }
    this.draw();
  }
  resetView(visible = 70) { this.stopFling(); this.manual = null; this._auto = null; this.offset = 6; this.bw = clamp(this.pw / visible, 3.5, 14); this.draw(); }
  toEnd() { this.stopFling(); this.offset = 6; this.manual = null; this._auto = null; this.draw(); }
  fitAll() { this.stopFling(); this.manual = null; this._auto = null; this.offset = 2; this.bw = clamp(this.pw / (this.bars.length + 3), this.minBw, 24); this.draw(); }
  // The exact stretch of time on screen (left edge to right edge), so a timeframe change shows the same
  // dates and times. A window that had to be clamped (a few hours on a daily chart) is remembered, so
  // switching back restores it exactly.
  anchor() {
    if (!this.bars.length) return null;
    const k = this.kept;
    if (k && k.sig === this.viewSig()) return { ...k.win, manual: this.manual && { ...this.manual } };
    return { t0: this.edgeT(this.idx(0)), t1: this.edgeT(this.idx(this.pw)), manual: this.manual && { ...this.manual } };
  }
  keepAt(win) {
    if (!win || !this.bars.length) return;
    const f0 = this.edgeIdx(win.t0), f1 = this.edgeIdx(win.t1), want = this.pw / Math.max(1e-6, f1 - f0);
    this.bw = clamp(want, .15, MAX_BW); this.minBw = Math.min(this.minBw, this.bw);
    // the right edge stays put; a clamped zoom keeps the middle of the window instead
    const right = this.bw === want ? f1 : (f0 + f1) / 2 + this.pw / this.bw / 2;
    this.offset = right - (this.bars.length - 1); this.manual = win.manual ? { ...win.manual } : null; this._auto = null; this.clampView();
    this.kept = { win: { t0: win.t0, t1: win.t1 }, sig: this.viewSig() };
    this.draw();
  }
  viewSig() { return `${this.offset}|${this.bw}|${this.bars.length}|${this.tfSec}|${this.bars[0]?.t}`; }
  // a candle i covers i - 0.5 to i + 0.5, which is its open time to one timeframe later
  edgeT(f) {
    const b = this.bars, n = b.length, k = clamp(Math.floor(f + .5), 0, n - 1);
    return b[k].t + (f + .5 - k) * this.tfSec;
  }
  edgeIdx(t) {
    const b = this.bars, n = b.length;
    if (t < b[0].t) return (t - b[0].t) / this.tfSec - .5;
    let lo = 0, hi = n - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (b[m].t <= t) lo = m; else hi = m - 1; }
    const part = (t - b[lo].t) / this.tfSec;
    return lo - .5 + (lo === n - 1 ? part : Math.min(1, part));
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
    if (!n) return 0;
    if (k >= n) return b[n - 1].t + (k - n + 1) * this.tfSec;
    if (k < 0) return b[0].t + k * this.tfSec;
    return b[k].t;
  }
  range() {
    const a = Math.max(0, Math.floor(this.idx(0))), z = Math.min(this.bars.length - 1, Math.ceil(this.idx(this.pw)));
    this.a = a; this.z = z;
    if (this.fixed) { this.min = this.fixed.min; this.max = this.fixed.max; return; }
    if (this.manual) { this.min = this.manual.min; this.max = this.manual.max; return; }
    let lo = Infinity, hi = -Infinity;
    for (let i = a; i <= z; i++) { lo = Math.min(lo, this.bars[i].l); hi = Math.max(hi, this.bars[i].h); }
    for (const l of this.lines) if (l.fit) { lo = Math.min(lo, l.price); hi = Math.max(hi, l.price); }
    if (!isFinite(lo)) { const last = this.bars[this.bars.length - 1]; lo = last ? last.l : 0; hi = last ? last.h : 1; }
    const span = (hi - lo || 1);
    let mn = lo - span * this.pad, mx = hi + span * this.pad;
    // Hysteresis: expand instantly so nothing is cut off, shrink slowly so candles
    // do not jump vertically on every pan/step.
    if (this._auto && !this._gesture) {
      const prev = this._auto, pspan = prev.max - prev.min;
      if (mn > prev.min && mx < prev.max && pspan < span * 2.2) { mn = prev.min + (mn - prev.min) * .12; mx = prev.max - (prev.max - mx) * .12; }
    }
    this.min = mn; this.max = mx; this._auto = { min: mn, max: mx };
  }
  clampView() {
    const vis = this.pw / this.bw, n = this.bars.length;
    this.offset = clamp(this.offset, Math.min(0, -(n - 6)), Math.max(6, vis - 6));
  }
  zoom(f, x = this.pw) {
    const i = this.idx(x); this.bw = clamp(this.bw * f, this.minBw, MAX_BW);
    this.offset = i - (this.bars.length - 1) + (this.pw - x) / this.bw; this.clampView(); this.draw();
  }
  // zoom the way the buttons do: keep the right-hand side of the view still
  zoomStep(f) { this.zoom(f, Math.min(this.pw, this.x(this.bars.length - 1))); }
  scaleY(f, from = this.manual || { min: this.min, max: this.max }) {
    const mid = (from.max + from.min) / 2, half = (from.max - from.min) / 2 * f;
    this.manual = { min: mid - half, max: mid + half }; this.draw();
  }
  stopFling() { cancelAnimationFrame(this.fling); this.fling = 0; }

  // ---- drawing state ----
  snapshot() { this.history.push(JSON.stringify(this.drawings)); if (this.history.length > 40) this.history.shift(); }
  undo() {
    if (this.pending || this.draft) { this.pending = this.draft = null; this.draw(); return; }
    const s = this.history.pop(); if (s === undefined) return;
    this.drawings.length = 0; this.drawings.push(...JSON.parse(s)); this.select(null); this.changed();
  }
  select(d) { if (d !== this.selected) { this.selected = d; this.touchMode(); this.onSelect?.(d); } }
  touchMode() { if (this.scrollPage) this.el.style.touchAction = this.tool === 'cursor' && !this.selected ? 'pan-y' : 'none'; }
  setTool(t) { this.tool = t; this.pending = null; this.draft = null; this.cross = null; this.select(null); this.hint(TOOL_HELP[t] || ''); this.touchMode(); this.onToolChange?.(t); this.draw(); }
  changed() { this.onDrawingsChange?.(this.drawings); this.onSelect?.(this.selected); this.draw(); }
  deleteSelected() { const i = this.drawings.indexOf(this.selected); if (i < 0) return; this.snapshot(); this.drawings.splice(i, 1); this.selected = null; this.changed(); }
  clearDrawings() { if (this.drawings.length) this.snapshot(); this.drawings.length = 0; this.selected = null; this.pending = this.draft = null; this.changed(); }
  cycleColor() {
    if (this.selected) { this.snapshot(); this.selected.c = ((this.selected.c || 0) + 1) % DRAW_COLORS.length; this.color = this.selected.c; this.changed(); }
    else this.color = (this.color + 1) % DRAW_COLORS.length;
  }
  hint(text) {
    if (this.static) return;
    if (!this.hintEl) { this.hintEl = document.createElement('div'); this.hintEl.className = 'chart-hint'; this.el.appendChild(this.hintEl); }
    this.hintEl.textContent = text; this.hintEl.hidden = !text;
  }
  commit(type, pts) {
    this.snapshot();
    if (type === 'long' || type === 'short') pts = this.positionPts(type, pts);
    if (type === 'zone' && pts.length > 1 && pts[0].t === pts[1].t && Math.abs(this.y(pts[0].p) - this.y(pts[1].p)) < 6) pts = this.bodyOf(pts[0]);
    const d = { type, pts, c: this.color };
    this.drawings.push(d); this.pending = this.draft = null;
    this.tool = 'cursor'; this.hint(''); this.onToolChange?.('cursor'); this.onToolDone?.();
    this.selected = d; this.touchMode(); this.changed(); return d;
  }

  // entry, stop and target. The target starts at twice the risk; drag its handle to the real level.
  positionPts(type, [a, b]) {
    const dir = type === 'long' ? 1 : -1, t2 = !b || b.t === a.t ? this.idxToT(this.tToIdx(a.t) + Math.max(8, Math.round(60 / this.bw))) : b.t;
    let risk = b ? Math.abs(a.p - b.p) : 0;
    if (!b || Math.abs(this.y(a.p) - this.y(b.p)) < 6) risk = Math.abs(this.price(0) - this.price(34));
    return [a, { t: t2, p: a.p - dir * risk }, { t: t2, p: a.p + dir * 2 * risk }];
  }
  bodyOf(pt) {
    const k = clamp(Math.round(this.tToIdx(pt.t)), 0, this.bars.length - 1), x = this.bars[k];
    // DTR zones are M30 candles: on a faster chart, mark the whole 30 minute candle that was tapped
    if (this.bodySnap && this.tfSec < 1800) {
      const key = bucketKey(x.t, 30), part = this.bars.filter(b => Math.abs(b.t - x.t) < 1800 && bucketKey(b.t, 30) === key);
      return [{ t: part[0].t, p: part[0].o }, { t: part[0].t, p: part.at(-1).c }];
    }
    return [{ t: x.t, p: x.o }, { t: x.t, p: x.c }];
  }

  // ---- geometry ----
  point(x, y) {
    let i = Math.round(this.idx(x)), p = this.price(y);
    const b = this.bars[i];
    if (this.magnet && b && this.tool !== 'brush') {
      let best = 9;
      // DTR fibs go body to body, so that drawing pulls to opens and closes; everything else favors wicks
      const body = (this.bodySnap && this.tool === 'fib') || this.tool === 'zone';
      if (body) best = 14;
      for (const v of [b.h, b.l, b.o, b.c]) { const end = v === b.o || v === b.c, d = Math.abs(this.y(v) - y) + (end === body ? 0 : body ? 7 : 3); if (d < best) { best = d; p = v; } }
    }
    return { t: this.tool === 'brush' ? this.fracT(x) : this.idxToT(i), p };
  }
  fracT(x) { const i = this.idx(x), k = Math.floor(i), a = this.idxToT(k), b = this.idxToT(k + 1); return a + (b - a) * (i - k); }
  xOf(t) {
    const b = this.bars, n = b.length, i = this.tToIdx(t);
    if (n && t > b[0].t && t < b[n - 1].t) { const k = i, next = b[k + 1]; return this.x(next && t > b[k].t ? k + Math.min(1, (t - b[k].t) / (next.t - b[k].t)) : k); }
    return this.x(i);
  }
  screen(d) { return d.pts.map(p => ({ x: this.xOf(p.t), y: this.y(p.p), p: p.p })); }
  handles(d) {
    const P = this.screen(d), [a, b] = P;
    if (d.type === 'brush') return [];
    if (d.type === 'hline') return [{ x: clamp(a.x, 30, this.pw - 30), y: a.y, t: 0, p: 0, only: 'y' }];
    if (d.type === 'ray') return [{ x: a.x, y: a.y, t: 0, p: 0 }];
    if (d.type === 'long' || d.type === 'short') { const x2 = Math.max(b.x, a.x + 36); return [{ x: a.x, y: a.y, t: 0, p: 0 }, { x: x2, y: b.y, t: 1, p: 1 }, { x: x2, y: P[2].y, t: 1, p: 2 }]; }
    if (d.type === 'rect') return [{ x: a.x, y: a.y, t: 0, p: 0 }, { x: b.x, y: b.y, t: 1, p: 1 }, { x: a.x, y: b.y, t: 0, p: 1 }, { x: b.x, y: a.y, t: 1, p: 0 }];
    return [{ x: a.x, y: a.y, t: 0, p: 0 }, { x: b.x, y: b.y, t: 1, p: 1 }];
  }
  hit(x, y, tol = 10) {
    for (let k = this.drawings.length - 1; k >= 0; k--) {
      const d = this.drawings[k], P = this.screen(d), [a, b] = P;
      let on = false;
      if (d.type === 'hline') on = Math.abs(y - a.y) < tol;
      else if (d.type === 'ray') on = Math.abs(y - a.y) < tol && x >= a.x - tol;
      else if (d.type === 'trend') on = segDist(x, y, a, b) < tol;
      else if (d.type === 'long' || d.type === 'short') {
        const x2 = Math.max(b.x, a.x + 36), ys = [a.y, b.y, P[2].y], y1 = Math.min(...ys), y2 = Math.max(...ys);
        const inside = x >= a.x - tol && x <= x2 + tol && y >= y1 - tol && y <= y2 + tol;
        on = inside && (d === this.selected || Math.abs(y - a.y) < tol || Math.abs(y - b.y) < tol * .8 || Math.abs(y - P[2].y) < tol * .8);
      }
      else if (d.type === 'zone') { const x1 = Math.min(a.x, b.x), y1 = Math.min(a.y, b.y), y2 = Math.max(a.y, b.y), inside = x >= x1 - tol && y >= y1 - tol && y <= y2 + tol; on = d === this.selected ? inside : inside && (Math.abs(y - y1) < tol || Math.abs(y - y2) < tol || Math.abs(y - (y1 + y2) / 2) < tol); }
      else if (d.type === 'brush') on = P.some((q, i) => i && segDist(x, y, P[i - 1], q) < tol);
      else {
        const x1 = Math.min(a.x, b.x), x2 = Math.max(a.x, b.x), y1 = Math.min(a.y, b.y), y2 = Math.max(a.y, b.y);
        const inside = x >= x1 - tol && x <= x2 + tol && y >= y1 - tol && y <= y2 + tol;
        // an unselected box is grabbed by its border, so you can still pan and tap inside it
        const border = inside && !(x > x1 + tol && x < x2 - tol && y > y1 + tol && y < y2 - tol);
        on = d.type === 'rect' ? (d === this.selected ? inside : border)
          : this.fibLevels(d).some(l => Math.abs(y - l.y) < tol * .7 && x >= x1 && x <= x2 + 40) || segDist(x, y, a, b) < tol;
      }
      if (on) return d;
    }
    return null;
  }
  fibLevels(d) { const [a, b] = d.pts; return (this.fibSet || [0, .5, .618, .786, 1]).map(r => { const p = b.p + (a.p - b.p) * r; return { r, p, y: this.y(p) }; }); }
  panCandles(n) { this.stopFling(); this.offset = clamp(this.offset - n, Math.min(0, -(this.bars.length - 6)), Math.max(6, this.pw / this.bw - 6)); this.draw(); }

  // ---- input ----
  tap(x, y) {
    if (x > this.pw || y > this.ph) return;
    const i = Math.round(this.idx(x));
    if (!this.placing) {
      const d = this.hit(x, y, 12);
      if (d) { this.select(d); this.draw(); return; }
    }
    this.select(null);
    this.onTap?.({ i: clamp(i, 0, this.bars.length - 1), price: this.price(y), x, y, inRange: i >= 0 && i < this.bars.length });
    this.draw();
  }
  bind() {
    const cv = this.canvas, pts = new Map();
    let g = null; // the gesture in progress
    const pos = e => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const view = () => ({ offset: this.offset, bw: this.bw, manual: this.manual && { ...this.manual }, min: this.min, max: this.max });
    const startPinch = () => {
      const [a, b] = [...pts.values()], mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      clearTimeout(this.holdTimer); this.draft = null; this.cross = null;
      if (g?.mode === 'edit' && g.moved) this.changed();
      g = { mode: 'pinch', d: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)), mid, idx: this.idx(mid.x), ...view() };
    };
    const down = e => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      this.stopFling(); e.preventDefault();
      try { cv.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
      const p = pos(e);
      if (pts.size >= 2) return; // third finger: ignore, never corrupt the pinch
      pts.set(e.pointerId, p);
      if (pts.size === 2) return startPinch();
      this.range();
      const touch = e.pointerType !== 'mouse';
      g = { start: p, last: p, lastT: e.timeStamp, vx: 0, moved: false, touch, slop: touch ? 7 : 3, ...view() };
      if (p.x > this.pw) { g.mode = 'yscale'; return; }
      if (p.y > this.ph) { g.mode = 'xscale'; g.idx = this.idx(this.pw * .75); return; }
      const line = [...this.lines].filter(l => l.drag).map(l => [Math.abs(this.y(l.price) - p.y), l]).sort((a, b) => a[0] - b[0])[0];
      // Touch: order lines drag only by their grip at the right edge, so a thumb pan
      // across the plot is never stolen by an invisible 40px strip.
      if (line && line[0] < (touch ? 22 : 8) && (!touch || p.x > this.pw - 72)) { g.mode = 'line'; g.line = line[1]; g.grab = this.y(line[1].price) - p.y; return; }
      if (this.tool !== 'cursor') {
        g.mode = 'draw';
        const pt = this.point(p.x, p.y);
        if (this.tool === 'brush') this.draft = { type: 'brush', pts: [pt], c: this.color };
        else if (ONE_POINT.has(this.tool)) this.draft = { type: this.tool, pts: [pt], c: this.color };
        else if (this.pending) this.draft = { type: this.tool, pts: [this.pending.pts[0], pt], c: this.color };
        else this.draft = { type: this.tool, pts: [pt, pt], c: this.color };
        this.cross = p; this.draw(); return;
      }
      const sel = this.selected;
      if (sel && this.drawings.includes(sel) && !this.placing) {
        const h = this.handles(sel).find(q => Math.hypot(q.x - p.x, q.y - p.y) < (touch ? 20 : 9));
        if (h || this.hit(p.x, p.y, touch ? 14 : 7) === sel) { g.mode = 'edit'; g.handle = h; g.d = sel; g.orig = sel.pts.map(q => ({ ...q, i: this.tToIdx(q.t) })); return; }
      }
      // a mouse can grab any drawing directly; a finger selects first so panning never moves things
      if (!touch && !this.placing) { const d = this.hit(p.x, p.y, 6); if (d) { this.select(d); g.mode = 'edit'; g.d = d; g.orig = d.pts.map(q => ({ ...q, i: this.tToIdx(q.t) })); this.draw(); return; } }
      g.mode = 'pan';
      if (touch) this.holdTimer = setTimeout(() => { if (g && g.mode === 'pan' && !g.moved) { g.mode = 'cross'; this.cross = g.start; navigator.vibrate?.(8); this.draw(); } }, 350);
    };
    const move = e => {
      const p = pos(e);
      if (!pts.has(e.pointerId)) {
        if (e.pointerType !== 'mouse') return;
        this.cross = p.x < this.pw && p.y < this.ph ? p : null;
        cv.style.cursor = p.x > this.pw ? 'ns-resize' : p.y > this.ph ? 'ew-resize' : this.lines.some(l => l.drag && Math.abs(this.y(l.price) - p.y) < 8) ? 'ns-resize' : this.tool !== 'cursor' ? 'crosshair' : this.hit(p.x, p.y, 6) ? 'move' : 'crosshair';
        if (this.pending) this.draft = { type: this.pending.type, pts: [this.pending.pts[0], this.point(p.x, p.y)], c: this.color };
        this.draw(); return;
      }
      pts.set(e.pointerId, p);
      if (!g) return;
      e.preventDefault();
      if (g.mode === 'pinch') {
        if (pts.size < 2) return;
        const [a, b] = [...pts.values()], mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        this.bw = clamp(g.bw * Math.hypot(a.x - b.x, a.y - b.y) / g.d, this.minBw, MAX_BW);
        this.offset = g.idx - (this.bars.length - 1) + (this.pw - mid.x) / this.bw;
        this.clampView();
        if (g.manual) { const d = (mid.y - g.mid.y) / this.ph * (g.manual.max - g.manual.min); this.manual = { min: g.manual.min + d, max: g.manual.max + d }; }
        this.draw(); return;
      }
      const dx = p.x - g.start.x, dy = p.y - g.start.y;
      if (!g.moved && Math.hypot(dx, dy) < g.slop) return;
      if (!g.moved) { g.moved = true; clearTimeout(this.holdTimer); if (g.mode === 'edit') this.snapshot(); }
      if (g.mode === 'yscale') this.scaleY(Math.exp(dy / 220), g.manual || { min: g.min, max: g.max });
      else if (g.mode === 'xscale') { this.bw = clamp(g.bw * Math.exp(dx / 200), this.minBw, MAX_BW); this.offset = g.idx - (this.bars.length - 1) + (this.pw - this.pw * .75) / this.bw; this.clampView(); }
      else if (g.mode === 'pan') {
        const dt = Math.max(1, e.timeStamp - g.lastT); g.vx = g.vx * .3 + (p.x - g.last.x) / dt * .7;
        this._gesture = true;
        // Grab-the-chart: candles follow the finger. Drag right = older candles come into view.
        this.offset = g.offset - dx / g.bw; this.clampView();
        const base = g.manual || { min: g.min, max: g.max };
        if (Math.abs(dy) > 4) { const d = dy / this.ph * (base.max - base.min); this.manual = { min: base.min + d, max: base.max + d }; }
      } else if (g.mode === 'cross') this.cross = p;
      else if (g.mode === 'line') { g.line.price = this.price(clamp(p.y + g.grab, 0, this.ph)); this.onLineDrag?.(g.line, false); }
      else if (g.mode === 'draw') {
        const c = { x: clamp(p.x, 0, this.pw), y: clamp(p.y, 0, this.ph) }, pt = this.point(c.x, c.y);
        this.cross = c;
        if (!this.draft) return;
        if (this.draft.type === 'brush') { if (Math.hypot(p.x - g.last.x, p.y - g.last.y) < 2.5) return; this.draft.pts.push(pt); }
        else this.draft.pts[this.draft.pts.length - 1] = pt;
      } else if (g.mode === 'edit') this.edit(g, p, dx, dy);
      g.last = p; g.lastT = e.timeStamp; this.draw();
    };
    const up = e => {
      if (!pts.has(e.pointerId)) return;
      const p = pos(e); pts.delete(e.pointerId); clearTimeout(this.holdTimer);
      if (!g) return;
      const cancelled = e.type === 'pointercancel';
      if (g.mode === 'pinch') {
        this._gesture = false;
        if (pts.size === 1) { // one finger remains: keep panning with it, do not go dead
          const p0 = [...pts.values()][0];
          g = { mode: 'pan', start: p0, last: p0, lastT: e.timeStamp, vx: 0, moved: true, touch: e.pointerType !== 'mouse', slop: 7, offset: this.offset, bw: this.bw, manual: this.manual && { ...this.manual }, min: this.min, max: this.max };
        } else if (!pts.size) g = null;
        this.draw(); return;
      }
      if (g.mode === 'draw') {
        const d = this.draft; if (g.touch) this.cross = null;
        if (cancelled) this.draft = null;
        else if (d) {
          if (d.type === 'brush') { if (d.pts.length > 2) this.commit('brush', d.pts); else this.draft = null; }
          else if (ONE_POINT.has(d.type)) this.commit(d.type, d.pts);
          else if (g.moved || this.pending || ['long', 'short', 'zone'].includes(d.type)) this.commit(d.type, d.pts);
          else { this.pending = { type: d.type, pts: [d.pts[0]] }; this.hint('Now tap the second point'); }
        }
      } else if (g.mode === 'line') { if (g.moved) this.onLineDrag?.(g.line, true); else if (!cancelled) this.tap(p.x, p.y); }
      else if (g.mode === 'edit') { if (g.moved) this.changed(); else if (!cancelled) this.select(g.d); }
      else if (g.mode === 'cross') { if (g.touch) this.cross = null; }
      else if (g.mode === 'pan') {
        this._gesture = false;
        if (!g.moved && !cancelled) {
          const now = e.timeStamp, lt = this._lastTap;
          if (g.touch && !this.placing && lt && now - lt.t < 320 && Math.hypot(g.start.x - lt.x, g.start.y - lt.y) < 40) {
            this._lastTap = null; this._fitToggle = !this._fitToggle;
            if (this._fitToggle) this.fitAll(); else this.toEnd();
          } else { this._lastTap = { t: now, x: g.start.x, y: g.start.y }; this.tap(g.start.x, g.start.y); }
        }
        else if (g.touch && !cancelled && Math.abs(g.vx) > .3 && e.timeStamp - g.lastT < 60) this.momentum(g.vx);
      }
      g = null; this.draw();
    };
    const wheel = e => {
      e.preventDefault(); this.stopFling();
      const p = pos(e), unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? this.h : 1;
      const dx = e.deltaX * unit, dy = e.deltaY * unit;
      if (p.x > this.pw) return this.scaleY(Math.exp(clamp(dy, -120, 120) / 500));
      // sideways scrolling pans, up and down zooms, and a trackpad pinch arrives with ctrlKey set
      if (!e.ctrlKey && (Math.abs(dx) > Math.abs(dy) || e.shiftKey)) { this.offset -= (dx || dy) / this.bw; this.clampView(); this.draw(); }
      else this.zoom(Math.exp(-clamp(dy, -120, 120) * (e.ctrlKey ? .01 : .0018)), p.x);
    };
    const leave = e => { if (e.pointerType === 'mouse' && !pts.size) { this.cross = null; this.draw(); } };
    const dbl = e => { const p = pos(e); if (p.x > this.pw) { this.manual = null; this.draw(); } else if (this.tool === 'cursor' && !this.placing && !this.onTap) this.toEnd(); };
    const stop = e => e.preventDefault();
    const key = e => {
      if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || !cv.isConnected) return;
      if ((e.key === 'Delete' || e.key === 'Backspace') && this.selected) { e.preventDefault(); this.deleteSelected(); }
      else if (e.key === 'Escape') this.setTool('cursor');
      else if (e.key === 'z' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); this.undo(); }
      else if (document.activeElement === cv || cv.matches(':hover')) {
        if (e.key === 'ArrowLeft') { e.preventDefault(); this.panCandles(-5); }
        else if (e.key === 'ArrowRight') { e.preventDefault(); this.panCandles(5); }
        else if (e.key === '+' || e.key === '=') this.zoomStep(1.25);
        else if (e.key === '-') this.zoomStep(1 / 1.25);
        else if (e.key === 'f' || e.key === 'F') this.fitAll();
        else if (e.key === '0') this.toEnd();
      }
    };
    cv.addEventListener('pointerdown', down); cv.addEventListener('pointermove', move);
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('pointerleave', leave);
    cv.addEventListener('wheel', wheel, { passive: false }); cv.addEventListener('dblclick', dbl);
    // stop iOS from zooming the page or opening the text menu while drawing
    for (const n of ['gesturestart', 'gesturechange', 'contextmenu', 'selectstart']) cv.addEventListener(n, stop);
    cv.addEventListener('touchmove', e => { if (!this.scrollPage || e.touches.length > 1 || this.tool !== 'cursor' || this.selected || this.el.closest('.chart-full')) e.preventDefault(); }, { passive: false });
    addEventListener('keydown', key);
    this.unbind = () => removeEventListener('keydown', key);
  }
  momentum(v) {
    let last = performance.now();
    const step = now => {
      const dt = Math.min(40, now - last); last = now;
      const before = this.offset; this.offset -= v * dt / this.bw; this.clampView(); v *= Math.exp(-dt / 260);
      this.draw();
      if (Math.abs(v) > .02 && this.offset !== before) this.fling = requestAnimationFrame(step);
    };
    this.fling = requestAnimationFrame(step);
  }
  edit(g, p, dx, dy) {
    const d = g.d, dp = -dy / this.ph * (this.max - this.min), di = dx / this.bw;
    if (g.handle) {
      const tool = this.tool; this.tool = d.type; const pt = this.point(clamp(p.x, 0, this.pw), clamp(p.y, 0, this.ph)); this.tool = tool;
      const h = g.handle;
      if (h.only !== 'y') d.pts[h.t] = { ...d.pts[h.t], t: pt.t };
      d.pts[h.p] = { ...d.pts[h.p], p: pt.p };
    } else d.pts = g.orig.map(q => ({ t: d.type === 'brush' ? this.fracT(this.x(q.i + di)) : this.idxToT(q.i + di), p: q.p + dp }));
  }

  // ---- painting ----
  fmtTime(t, full) {
    const d = new Date((wall(t) - (this.tz === 'CT' ? 3600 : 0)) * 1000);
    const hm = `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
    const day = this.hideDate ? '' : `${DAY[d.getUTCDay()]} ${MON[d.getUTCMonth()]} ${d.getUTCDate()}`;
    if (this.tfSec >= 86400) return this.hideDate ? '' : `${MON[d.getUTCMonth()]} ${d.getUTCDate()}${full ? ' ' + d.getUTCFullYear() : ''}`;
    if (full) return `${day} ${hm} ${this.tz}`.trim();
    return this.tfSec >= 3600 ? `${DAY[d.getUTCDay()]} ${hm}` : hm;
  }
  draw() {
    if (!this.w || this.dead) return;
    if (!this.raf) this.raf = requestAnimationFrame(() => { this.raf = 0; this.render(); });
  }
  render() {
    const c = this.ctx, pw = this.pw, ph = this.ph, C = colors();
    if (!this.w) return;
    c.fillStyle = C.bg; c.fillRect(0, 0, this.w, this.h);
    if (!this.bars.length) return;
    this.range();
    this.onView?.();
    c.font = '11px "JetBrains Mono", ui-monospace, monospace'; c.textBaseline = 'middle'; c.lineWidth = 1;
    const raw = (this.max - this.min) / Math.max(3, ph / 55), mag = 10 ** Math.floor(Math.log10(raw));
    const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= raw);
    c.textAlign = 'left';
    for (let p = Math.ceil(this.min / step) * step; p < this.max; p += step) {
      const y = Math.round(this.y(p)) + .5; c.strokeStyle = C.grid; c.beginPath(); c.moveTo(0, y); c.lineTo(pw, y); c.stroke();
      c.fillStyle = C.text; c.fillText(p.toFixed(this.decimals), pw + 6, y);
    }
    const every = Math.max(1, Math.ceil(72 / this.bw)); c.textAlign = 'center';
    for (let i = this.a - (this.a % every); i <= this.z; i += every) {
      if (i < 0) continue; const x = Math.round(this.x(i)) + .5;
      if (x > pw) continue;
      c.fillStyle = C.text; if (this.axisTime) c.fillText(this.axisFmt ? this.axisFmt(this.bars[i].t, this.bw) : this.fmtTime(this.bars[i].t), x, ph + 11);
    }
    c.save(); c.beginPath(); c.rect(0, 0, pw, ph); c.clip(); this.placed = []; this.queue = [];
    this.position(c, C);
    const under = o => o.kind === 'box' || o.kind === 'band' || o.kind === 'zone' || o.kind === 'glow' || o.kind === 'pick' || o.kind === 'pos';
    for (const o of this.overlays) if (under(o)) this.overlay(c, o, C);
    const body = Math.max(1, Math.floor(this.bw * .68));
    for (let i = this.a; i <= this.z; i++) {
      const b = this.bars[i], x = Math.round(this.x(i)), col = b.c >= b.o ? C.up : C.down;
      const lit = this.dim == null || i >= this.dim ? 1 : .28;
      c.globalAlpha = .85 * lit; c.fillStyle = col; c.fillRect(x, this.y(b.h), body >= 9 ? 1.5 : 1, Math.max(1, this.y(b.l) - this.y(b.h))); c.globalAlpha = lit;
      const t = this.y(Math.max(b.o, b.c)), bt = this.y(Math.min(b.o, b.c)), bh = Math.max(1, bt - t), bx = x - Math.floor(body / 2);
      if (body < 4) c.fillRect(bx, t, body, bh);
      else {
        // soft rounded bodies with a light top edge
        c.beginPath(); c.roundRect(bx, t, body, bh, Math.min(2.5, body / 4, bh / 2)); c.fill();
        // glassy depth: a lit left edge, a shaded right edge and a crisp top
        if (bh > 3) {
          c.fillStyle = 'rgba(255,255,255,.2)'; c.fillRect(bx + 1, t + 1, Math.max(1, body * .24), bh - 2);
          c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(bx + body * .72, t + 1, body * .28 - 1, bh - 2);
          c.fillStyle = 'rgba(255,255,255,.28)'; c.fillRect(bx + 1, t + .5, body - 2, 1);
        }
      }
      c.globalAlpha = 1;
    }
    this.emas.forEach((series, n) => {
      c.strokeStyle = n ? C.e2 : C.e1; c.beginPath();
      for (let i = this.a; i <= this.z; i++) i === this.a ? c.moveTo(this.x(i), this.y(series[i])) : c.lineTo(this.x(i), this.y(series[i]));
      c.stroke();
    });
    for (const o of this.overlays) if (!under(o)) this.overlay(c, o, C);
    // position tools: shading sits under the candles, their lines and prices sit on top of everything
    for (const o of this.overlays) if (o.kind === 'pos') this.positionTop(c, o, C);
    // labels go on last: the trade's own first, so they stay at their prices and the rest step around them
    for (const p of this.queue.sort((a, b) => b.rank - a.rank)) this.place(c, C, p);
    for (const d of this.drawings) this.drawing(c, d, C, d === this.selected);
    const dr = this.draft && (this.draft.type === 'long' || this.draft.type === 'short') ? { ...this.draft, pts: this.positionPts(this.draft.type, this.draft.pts) } : this.draft;
    if (dr) this.drawing(c, dr, C, true);
    else if (this.pending) this.dot(c, this.pending.pts[0], C.accent);
    c.restore();
    for (const l of this.lines) {
      if (l.tagOnly) { this.tag(c, l.price, l.color, '#fff', true); continue; }
      let y = Math.round(this.y(l.price)) + .5;
      if (y < 0 || y > ph) { if (!l.drag && !l.pin) continue; y = clamp(y, 9, ph - 9); }
      c.strokeStyle = l.color; c.setLineDash(l.dash ? [5, 4] : []); c.lineWidth = l.drag ? 1.5 : 1; c.beginPath(); c.moveTo(0, y); c.lineTo(pw, y); c.stroke(); c.setLineDash([]); c.lineWidth = 1;
      c.textAlign = 'left';
      if (l.label) {
        const wd = c.measureText(l.label).width + 14; const lx = !this.static && y > ph - 46 ? 124 : 6; // clear of the zoom buttons
        c.fillStyle = l.color; c.beginPath(); c.roundRect(lx, y - 9, wd, 18, 9); c.fill(); c.fillStyle = '#fff'; c.fillText(l.label, lx + 7, y);
        if (l.drag) { c.fillStyle = l.color; c.beginPath(); c.arc(pw - 16, y, 8, 0, 7); c.fill(); c.strokeStyle = '#fff'; c.beginPath(); c.moveTo(pw - 20, y - 2.5); c.lineTo(pw - 12, y - 2.5); c.moveTo(pw - 20, y + 2.5); c.lineTo(pw - 12, y + 2.5); c.stroke(); }
      }
      this.tag(c, l.price, l.color, '#fff', true);
    }
    const last = this.bars[this.bars.length - 1];
    if (!this.static && !this.hideLast) {
      const col = last.c >= last.o ? C.up : C.down, y = Math.round(this.y(last.c)) + .5;
      if (y > 0 && y < ph) { c.strokeStyle = col; c.globalAlpha = .55; c.setLineDash([3, 3]); c.beginPath(); c.moveTo(0, y); c.lineTo(pw, y); c.stroke(); c.setLineDash([]); c.globalAlpha = 1; }
      this.tag(c, last.c, col, '#fff');
    }
    if (this.manual && !this.fixed) { c.fillStyle = C.accent; c.textAlign = 'center'; c.fillText('AUTO', pw + AXIS_W / 2, ph + 11); }
    if (this.cross) {
      const { x, y } = this.cross, i = clamp(Math.round(this.idx(x)), 0, this.bars.length - 1), b = this.bars[i];
      c.strokeStyle = C.text; c.setLineDash([3, 3]); c.beginPath(); c.moveTo(this.x(i), 0); c.lineTo(this.x(i), ph); c.moveTo(0, y); c.lineTo(pw, y); c.stroke(); c.setLineDash([]);
      this.tag(c, this.price(y), C.ink, C.bg);
      const f = v => v.toFixed(this.decimals);
      c.textAlign = 'left'; c.fillStyle = C.bg; c.globalAlpha = .88; c.fillRect(0, 0, Math.min(pw, 290), 34); c.globalAlpha = 1; c.fillStyle = C.ink;
      c.fillText(this.fmtTime(b.t, true), 8, 10); c.fillText(`O ${f(b.o)} H ${f(b.h)} L ${f(b.l)} C ${f(b.c)}`, 8, 25);
    }
  }
  // shaded risk and reward, like a position tool
  position(c, C) {
    const L = k => this.lines.find(l => l.key === k), e = L('entry'), sl = L('sl'), tp = L('tp');
    if (!e) return;
    const x = clamp(this.x(e.from ?? this.bars.length - 1), 0, this.pw - 40), w = this.pw - x, y = this.y(e.price);
    c.globalAlpha = .13;
    if (sl) { c.fillStyle = C.down; c.fillRect(x, Math.min(y, this.y(sl.price)), w, Math.abs(this.y(sl.price) - y)); }
    if (tp) { c.fillStyle = C.up; c.fillRect(x, Math.min(y, this.y(tp.price)), w, Math.abs(this.y(tp.price) - y)); }
    c.globalAlpha = 1;
  }
  tag(c, p, bg, fg, pin) {
    let y = this.y(p); if (y < 0 || y > this.ph) { if (!pin) return; y = clamp(y, 9, this.ph - 9); }
    c.fillStyle = bg; c.fillRect(this.pw + 1, y - 9, AXIS_W - 1, 18); c.fillStyle = fg; c.textAlign = 'left'; c.fillText(p.toFixed(this.decimals), this.pw + 6, y);
  }
  dot(c, pt, col) { c.fillStyle = col; c.beginPath(); c.arc(this.xOf(pt.t), this.y(pt.p), 5, 0, 7); c.fill(); }
  // draw overlays in from left to right
  animate(ms = 650) {
    cancelAnimationFrame(this.animRaf);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { this.reveal = 1; return this.draw(); }
    let start = null;
    const step = now => { start ??= now; this.reveal = 1 - (1 - Math.min(1, (now - start) / ms)) ** 3; this.draw(); if (this.reveal < 1 && !this.dead) this.animRaf = requestAnimationFrame(step); };
    this.reveal = 0; this.animRaf = requestAnimationFrame(step);
  }
  overlay(c, o, C) {
    const col = o.color === 'up' ? C.up : o.color === 'down' ? C.down : o.color === 'ink' ? C.ink : C.accent;
    const grow = this.reveal ?? 1;
    c.strokeStyle = col; c.fillStyle = col; c.lineWidth = 1;
    const X = i => this.x(i), Y = p => this.y(p);
    if (o.kind === 'trades') {
      // one marker per backtest trade at its entry price: up triangle long, down triangle short, color by result
      const r = clamp(this.bw * .45, 1.7, 6), byDay = new Map();
      for (const t of o.list) {
        if (t.i < this.a - 1 || t.i > this.z + 1) continue;
        const x = X(t.i), y = Y(t.price), s = t.long ? 1 : -1;
        if (this.bw >= 14 && t.sl !== undefined) {
          const wd = this.bw * .8;
          c.globalAlpha = .22; c.fillStyle = C.up; c.fillRect(x - wd / 2, Math.min(y, Y(t.tp)), wd, Math.abs(Y(t.tp) - y));
          c.fillStyle = C.down; c.fillRect(x - wd / 2, Math.min(y, Y(t.sl)), wd, Math.abs(Y(t.sl) - y)); c.globalAlpha = 1;
        }
        c.fillStyle = t.tone === 'up' ? C.up : t.tone === 'down' ? C.down : C.text;
        c.beginPath();
        if (r < 3) c.arc(x, y, r, 0, 7); else { c.moveTo(x, y - r * s); c.lineTo(x - r, y + r * s); c.lineTo(x + r, y + r * s); c.closePath(); }
        c.fill();
        if (t === o.selected) { c.strokeStyle = C.ink; c.lineWidth = 1.5; c.beginPath(); c.arc(x, y, r + 4, 0, 7); c.stroke(); c.lineWidth = 1; }
        byDay.set(t.i, (byDay.get(t.i) || 0) + t.usd);
      }
      if (this.bw >= 14) { // close enough to read: the day's net result above its candle
        c.textAlign = 'center';
        for (const [i, usd] of byDay) {
          const text = o.money(usd), x = X(i), y = Math.max(9, Y(this.bars[i].h) - 11);
          c.fillStyle = usd >= 0 ? C.up : C.down; this.label(c, text, x + c.measureText(text).width / 2, y);
        }
      }
    } else if (o.kind === 'session') {
      // where a session opens: a labelled vertical rule
      const i = o.t === undefined ? o.from : this.tToIdx(o.t), x = Math.round(X(i) - this.bw / 2) + .5;
      if (x > 0 && x < this.pw) { c.strokeStyle = C.text; c.globalAlpha = .35; c.setLineDash([2, 4]); c.beginPath(); c.moveTo(x, 0); c.lineTo(x, this.ph); c.stroke(); c.setLineDash([]); c.globalAlpha = .8; c.fillStyle = C.text; c.textAlign = 'left'; c.fillText(o.label, x + 3, 9); }
    } else if (o.kind === 'pos') {
      const { x1, x2 } = this.span(o), y = Y(o.entry);
      for (const [price, fill] of [[o.tp, C.up], [o.sl, C.down]]) {
        const top = Math.min(y, Y(price)), hh = Math.abs(Y(price) - y);
        c.globalAlpha = o.active ? .17 : .08; c.fillStyle = fill; c.fillRect(x1, top, x2 - x1, hh);
        c.globalAlpha = o.active ? .85 : .4; c.strokeStyle = fill; c.strokeRect(x1 + .5, top + .5, x2 - x1, hh);
      }
    } else if (o.kind === 'zone') {
      // the higher-timeframe area: a lit violet slab with its half point dashed through the middle
      const x1 = X(o.from) - this.bw / 2, zr = o.to === undefined ? this.pw : Math.max(x1 + 24, X(o.to) + this.bw / 2), y1 = Y(o.top), hh = Math.max(2, Y(o.bot) - y1), g = c.createLinearGradient(0, y1, 0, y1 + hh);
      const k = o.soft ? .55 : 1;
      g.addColorStop(0, `rgba(178,128,255,${.07 * k})`); g.addColorStop(.5, `rgba(178,128,255,${.24 * k})`); g.addColorStop(1, `rgba(178,128,255,${.07 * k})`);
      c.fillStyle = g; c.fillRect(x1, y1, zr - x1, hh);
      c.strokeStyle = `rgba(178,128,255,${.6 * k})`; c.strokeRect(x1 + .5, y1 + .5, zr - x1, hh);
      if (o.mid !== undefined) { c.setLineDash([6, 4]); c.strokeStyle = `rgba(200,162,255,${.95 * k})`; c.beginPath(); c.moveTo(x1, Y(o.mid)); c.lineTo(zr, Y(o.mid)); c.stroke(); c.setLineDash([]); }
      if (o.label && zr > 0 && x1 < this.pw) this.pill(c, C, o.label, x1 + 2, y1 + hh + 10, '#b280ff', 1);
    } else if (o.kind === 'glow') {
      // a lit capsule around the whole leg, so there is no doubt which candles it is
      const part = this.bars.slice(o.from, o.to + 1); if (!part.length) return;
      const x1 = X(o.from) - this.bw / 2 - 3, x2 = X(o.to) + this.bw / 2 + 3, y1 = Y(Math.max(...part.map(b => b.h))) - 6, y2 = Y(Math.min(...part.map(b => b.l))) + 6;
      const rgb = part[part.length - 1].c >= part[0].o ? '65,207,166' : '242,117,132', g = c.createLinearGradient(0, y1, 0, y2);
      g.addColorStop(0, `rgba(${rgb},.1)`); g.addColorStop(.5, `rgba(${rgb},.26)`); g.addColorStop(1, `rgba(${rgb},.1)`);
      c.save(); c.globalAlpha = grow; c.shadowColor = `rgb(${rgb})`; c.shadowBlur = 16; c.strokeStyle = `rgba(${rgb},.95)`; c.lineWidth = 1.5; c.fillStyle = g;
      c.beginPath(); c.roundRect(x1, y1, x2 - x1, y2 - y1, 9); c.fill(); c.stroke(); c.restore();
    } else if (o.kind === 'pick') {
      if (!this.bars[o.i]) return;
      const x = X(o.i), w = Math.max(9, this.bw + 2), g = c.createLinearGradient(0, 0, 0, this.ph);
      g.addColorStop(0, 'rgba(169,188,255,.04)'); g.addColorStop(.5, 'rgba(169,188,255,.3)'); g.addColorStop(1, 'rgba(169,188,255,.04)');
      c.fillStyle = g; c.fillRect(x - w / 2, 0, w, this.ph);
      c.strokeStyle = C.accent; c.strokeRect(x - w / 2 + .5, Y(this.bars[o.i].h) - 4, w - 1, Y(this.bars[o.i].l) - Y(this.bars[o.i].h) + 8);
    } else if (o.kind === 'box') {
      const x1 = X(o.from) - this.bw / 2, x2 = o.to === undefined ? this.pw : X(o.to) + this.bw / 2;
      c.globalAlpha = .14; c.fillRect(x1, Y(o.top), x2 - x1, Y(o.bot) - Y(o.top)); c.globalAlpha = .9; c.strokeRect(x1 + .5, Y(o.top) + .5, x2 - x1, Y(o.bot) - Y(o.top));
      if (o.label && x2 > 0 && x1 < this.pw) this.pill(c, C, o.label, x1 + 2, Y(o.top) - 9, col, -1);
    } else if (o.kind === 'band') {
      c.globalAlpha = .08; c.fillRect(X(o.from) - this.bw / 2, 0, X(o.to) - X(o.from) + this.bw, this.ph); c.globalAlpha = .8;
      if (o.label) { c.textAlign = 'left'; c.fillText(o.label, X(o.from), this.ph - 8); }
    } else if (o.kind === 'seg') {
      c.setLineDash(o.dash ? [4, 3] : []); c.lineWidth = o.thick ? 2.5 : 1; c.beginPath(); c.moveTo(X(o.from), Y(o.price)); const full = o.to === undefined ? this.pw : X(o.to), x2 = X(o.from) + (full - X(o.from)) * grow; c.lineTo(x2, Y(o.price)); c.stroke(); c.setLineDash([]); c.lineWidth = 1;
      if (o.label) { c.textAlign = 'right'; this.label(c, o.label, x2 - 2, Y(o.price) - 8); }
    } else if (o.kind === 'arrow') {
      // an exact fill or event: the tip touches the price, the label sits away from the candle
      if (!this.bars[o.i]) return;
      const x = X(o.i), y = Y(o.price), d = o.up ? 1 : -1;
      c.beginPath(); c.moveTo(x, y); c.lineTo(x - 6, y + 10 * d); c.lineTo(x + 6, y + 10 * d); c.closePath(); c.fill();
      c.strokeStyle = C.bg; c.lineWidth = 1.5; c.stroke(); c.lineWidth = 1;
      if (o.label) {
        const wd = c.measureText(o.label).width + 12; let ly = y + 21 * d;
        const lx = clamp(x - wd / 2, 2, this.pw - wd - 2);
        // step further out until the pill does not cover another one
        for (let k = 0; k < 6 && this.placed.some(p => Math.abs(p.y - ly) < 17 && lx < p.x && lx + wd > p.x - p.w); k++) ly += 17 * d;
        ly = clamp(ly, 9, this.ph - 9);
        this.placed.push({ x: lx + wd, y: ly, w: wd });
        c.fillStyle = C.bg; c.globalAlpha = .9; c.beginPath(); c.roundRect(lx, ly - 8, wd, 16, 8); c.fill(); c.globalAlpha = 1;
        c.strokeStyle = col; c.stroke(); c.fillStyle = col; c.textAlign = 'left'; c.fillText(o.label, lx + 6, ly);
      }
    } else if (o.kind === 'mark') {
      if (!this.bars[o.i]) { c.globalAlpha = 1; return; }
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
  // a rounded label that steps up (-1) or down (1) until it covers no other one
  pill(c, C, text, x, y, col, dir = -1, center = false, rank = 0) { this.queue.push({ text, x, y, col, dir, center, rank }); }
  place(c, C, { text, x, y, col, dir, center }) {
    const wd = c.measureText(text).width + 12, lx = clamp(center ? x - wd / 2 : x, 2, Math.max(2, this.pw - wd - 2));
    let ly = clamp(y, 9, this.ph - 9);
    for (let k = 0; k < 10 && this.placed.some(p => Math.abs(p.y - ly) < 17 && lx < p.x && lx + wd > p.x - p.w); k++) ly += 17 * dir;
    ly = clamp(ly, 9, this.ph - 9);
    this.placed.push({ x: lx + wd, y: ly, w: wd });
    c.fillStyle = C.bg; c.globalAlpha = .92; c.beginPath(); c.roundRect(lx, ly - 8, wd, 16, 8); c.fill(); c.globalAlpha = 1;
    c.strokeStyle = col; c.lineWidth = 1; c.stroke(); c.fillStyle = col; c.textAlign = 'left'; c.fillText(text, lx + 6, ly);
  }
  // the left and right edge of a position tool: entry candle to exit candle, never too thin to see
  span(o) {
    const x1 = this.x(o.from), x2 = this.x(o.to ?? this.bars.length - 1);
    return { x1, x2: Math.max(x2, x1 + (o.active ? 28 : 7)) };
  }
  positionTop(c, o, C) {
    const { x1, x2 } = this.span(o);
    if (x2 < 0 || x1 > this.pw) return;
    const Y = p => this.y(p), y = Y(o.entry), won = o.tone === 'up', col = won ? C.up : o.tone === 'down' ? C.down : C.text;
    const ex = this.x(o.to ?? this.bars.length - 1), ey = Y(o.exit);
    c.lineWidth = o.active ? 1.6 : 1; c.strokeStyle = C.ink; c.globalAlpha = o.active ? 1 : .5;
    c.beginPath(); c.moveTo(x1, y); c.lineTo(x2, y); c.stroke();
    c.setLineDash([3, 3]); c.strokeStyle = col; c.beginPath(); c.moveTo(x1, y); c.lineTo(ex, ey); c.stroke(); c.setLineDash([]);
    c.globalAlpha = 1;
    // entry triangle points the way of the trade, the exit is a ringed dot
    const s = o.long ? 1 : -1, r = o.active ? 6 : 4;
    c.fillStyle = C.ink; c.beginPath(); c.moveTo(x1, y); c.lineTo(x1 - r, y + r * 1.6 * s); c.lineTo(x1 + r, y + r * 1.6 * s); c.closePath(); c.fill();
    c.fillStyle = col; c.beginPath(); c.arc(ex, ey, r - 1, 0, 7); c.fill(); c.strokeStyle = C.bg; c.lineWidth = 1.5; c.stroke(); c.lineWidth = 1;
    if (o.active) {
      const mid = (x1 + x2) / 2, up = Y(o.tp) < y ? -1 : 1;
      this.pill(c, C, o.text.tp, mid, Y(o.tp) + 9 * up, C.up, up, true, 3);
      this.pill(c, C, o.text.sl, mid, Y(o.sl) - 9 * up, C.down, -up, true, 3);
      this.pill(c, C, o.text.entry, x1 - 8 - c.measureText(o.text.entry).width - 12, y, C.ink, -up, false, 2);
      this.pill(c, C, o.text.exit, ex + 9, ey, col, ey > y ? 1 : -1, false, 2);
    } else if (this.bw >= 5) { c.fillStyle = col; c.textAlign = 'left'; c.fillText(o.text.short, x1 + 2, Math.min(Y(o.tp), Y(o.sl)) - 8); }
  }
  // skip a level label that would print on top of an earlier one
  label(c, text, x, y) {
    const w = c.measureText(text).width, at = c.textAlign === 'center' ? x - w / 2 : x;
    if (this.placed.some(p => Math.abs(p.y - y) < 12 && x - w < p.x && x > p.x - p.w)) return;
    this.placed.push({ x, y, w }); c.fillText(text, at, y);
  }
  drawPosition(c, d, C, P) {
    const [a, b, t] = P, x1 = a.x, x2 = Math.max(b.x, a.x + 36), [e, s, g] = d.pts.map(q => q.p);
    for (const [q, col] of [[t, C.up], [b, C.down]]) {
      c.globalAlpha = .18; c.fillStyle = col; c.fillRect(x1, Math.min(a.y, q.y), x2 - x1, Math.abs(q.y - a.y));
      c.globalAlpha = .95; c.strokeStyle = col; c.beginPath(); c.moveTo(x1, q.y); c.lineTo(x2, q.y); c.stroke();
    }
    c.globalAlpha = 1; c.strokeStyle = C.ink; c.beginPath(); c.moveTo(x1, a.y); c.lineTo(x2, a.y); c.stroke();
    const rr = Math.abs(g - e) / (Math.abs(e - s) || 1), up = t.y < a.y ? -1 : 1;
    c.textAlign = 'left';
    const say = (text, y, col) => { c.fillStyle = col; c.fillText(text, x1 + 4, y); };
    say(`${d.type === 'long' ? 'Long' : 'Short'} ${e.toFixed(this.decimals)}`, a.y - 8 * up, C.ink);
    say(`SL ${s.toFixed(this.decimals)}`, b.y - 8 * up, C.down);
    say(`TP ${g.toFixed(this.decimals)} (${rr.toFixed(2)}R)`, t.y + 8 * up, C.up);
  }
  drawing(c, d, C, sel) {
    const P = this.screen(d), [a, b] = P, col = C[DRAW_COLORS[d.c || 0]];
    c.strokeStyle = col; c.fillStyle = col; c.lineWidth = sel ? 2.25 : 1.5; c.lineJoin = 'round'; c.lineCap = 'round';
    c.beginPath();
    if (d.type === 'hline') { c.moveTo(0, a.y); c.lineTo(this.pw, a.y); c.stroke(); c.textAlign = 'right'; c.fillText(a.p.toFixed(this.decimals), this.pw - 4, a.y - 8); }
    else if (d.type === 'trend') { c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke(); }
    else if (d.type === 'ray') { c.moveTo(a.x, a.y); c.lineTo(Math.max(this.pw, a.x), a.y); c.stroke(); c.textAlign = 'right'; c.fillText(a.p.toFixed(this.decimals), this.pw - 4, a.y - 8); }
    else if (d.type === 'long' || d.type === 'short') this.drawPosition(c, d, C, P);
    else if (d.type === 'zone') {
      // a zone runs on to the right until you delete it, with its midpoint dashed through
      const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y), hh = Math.abs(b.y - a.y), mid = (d.pts[0].p + (d.pts[1] || d.pts[0]).p) / 2;
      c.globalAlpha = .13; c.fillStyle = '#b280ff'; c.fillRect(x, y, this.pw - x, hh); c.globalAlpha = 1;
      c.strokeStyle = '#b280ff'; c.strokeRect(x, y, this.pw - x, hh);
      c.setLineDash([6, 4]); c.beginPath(); c.moveTo(x, this.y(mid)); c.lineTo(this.pw, this.y(mid)); c.stroke(); c.setLineDash([]);
      c.fillStyle = '#b280ff'; c.textAlign = 'right'; c.fillText(`mid ${mid.toFixed(this.decimals)}`, this.pw - 4, this.y(mid) - 8);
    }
    else if (d.type === 'brush') { c.moveTo(a.x, a.y); for (const q of P.slice(1)) c.lineTo(q.x, q.y); c.stroke(); }
    else if (d.type === 'rect') {
      const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y), w = Math.abs(b.x - a.x), h = Math.abs(b.y - a.y);
      c.globalAlpha = .15; c.fillRect(x, y, w, h); c.globalAlpha = 1; c.strokeRect(x, y, w, h);
    } else if (d.type === 'fib') {
      const x1 = Math.min(a.x, b.x), x2 = Math.max(a.x, b.x) + 40;
      for (const l of this.fibLevels(d)) {
        c.globalAlpha = l.r === .5 ? 1 : .6; c.beginPath(); c.moveTo(x1, l.y); c.lineTo(x2, l.y); c.stroke();
        c.textAlign = 'left'; c.fillText(String(l.r), x2 + 3, l.y);
      }
      c.globalAlpha = .4; c.setLineDash([4, 4]); c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke(); c.setLineDash([]); c.globalAlpha = 1;
    }
    if (sel) for (const q of this.handles(d)) { c.beginPath(); c.arc(q.x, q.y, 6, 0, 7); c.fillStyle = C.bg; c.fill(); c.lineWidth = 2; c.stroke(); }
    c.lineWidth = 1;
  }
}
