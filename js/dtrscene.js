// Real DTR sequences, found in real candles: 4H macro, price comes into a significant M30 candle and
// taps its half point, M3 displacement launches from there, price retraces to the 0.50 of the leg.
// The drills and the Sniper trainer are built from these, so every leg shown belongs to the trade.
import { aggregate } from './data.js';
import * as E from './engine.js';

const cache = new WeakMap();
const lastAtOrBefore = (bars, t) => { let lo = -1, hi = bars.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (bars[m].t <= t) lo = m; else hi = m - 1; } return lo; };

export function dtrScenes(m1) {
  let out = cache.get(m1); if (out) return out;
  const m3 = aggregate(m1, 3), m30 = aggregate(m1, 30), h4 = aggregate(m1, 240), a3 = E.atr(m3), a30 = E.atr(m30);
  out = [];
  let used = 0;
  for (let i = 60; i < m3.length - 32; i++) {
    const b = m3[i], x = a3[i - 1];
    if (i <= used || Math.abs(b.c - b.o) < 1.5 * x) continue;
    const g = E.legAt(m3, i, x), { s, e, up } = g, k = up ? 1 : -1;
    if (g.size < 2.5 * x || s < 40) continue;
    // macro: where the last six 4H candles closed before the leg have traveled
    const h = lastAtOrBefore(h4, m3[s].t - 14400); if (h < 6 || (h4[h].c - h4[h - 6].c) * k <= 0) continue;
    // location: a significant aligned M30 candle, not closed through, whose half point was just tapped
    const last30 = lastAtOrBefore(m30, m3[s].t - 1800);
    const ext = m3.slice(s - 6, s + 2).reduce((a, c) => (up ? Math.min(a, c.l) : Math.max(a, c.h)), up ? Infinity : -Infinity);
    let mid = null;
    for (let j = last30; j >= Math.max(1, last30 - 32) && !mid; j--) {
      const c = m30[j]; if ((c.c - c.o) * k <= 0 || Math.abs(c.c - c.o) < .8 * a30[j - 1]) continue;
      let broken = false; for (let q = j + 1; q <= last30; q++) if ((m30[q].c - c.o) * k < 0) broken = true;
      if (broken) continue;
      const p = E.midpoint(c), w = .25 * a30[j], deep = (ext - p) * k;
      if (deep > .25 * w || deep < -2 * w || (g.o - p) * k > 2.5 * w) continue;
      // price has to have traveled into the area, not sat on it
      // from the far point of that swing it came straight back, without passing through the area first
      let far = s - 40; for (let q = s - 40; q < s - 5; q++) if (((up ? m3[q].h : m3[q].l) - (up ? m3[far].h : m3[far].l)) * k > 0) far = q;
      if (((up ? m3[far].h : m3[far].l) - p) * k < 3 * w || m3.slice(far, s).some(q => (q.c - p) * k < -2 * w)) continue;
      // a fresh arrival, not a long chop inside the area, and the leg has to carry price clear of it
      let first = far; while (first < s && ((up ? m3[first].l : m3[first].h) - p) * k > w) first++;
      if (s - first > 18 || (g.c - p) * k < w) continue;
      mid = { p, w, t: c.t, o: c.o, c: c.c };
    }
    if (!mid) continue;
    // afterward: retrace to 0.50, then either a rejection close or a close through the whole leg
    let touch = null, confirm = null, invalid = null;
    for (let j = e + 1; j <= e + 30 && j < m3.length; j++) {
      const q = m3[j];
      if ((q.c - g.o) * k < 0) { invalid = j; break; }
      if (touch === null && (up ? q.l <= g.level : q.h >= g.level)) touch = j;
      if (touch === null && (q.c - g.c) * k > g.size) break;           // ran away: no trade was offered
      if (touch !== null && (q.c - q.o) * k > 0 && (q.c - g.level) * k >= 0 && Math.abs(q.c - g.level) <= .3 * g.size) { confirm = j; break; }
    }
    if (touch === null || touch - e > 20 || touch - e < 2) continue;
    const kind = confirm !== null ? 'valid' : invalid !== null ? 'invalid' : null;
    if (!kind) continue;
    out.push({ ...g, side: up ? 'long' : 'short', kind, atr: x, mid, touch, confirm, invalid, t: m3[s].t });
    used = e + 8;
  }
  cache.set(m1, out);
  return out;
}

// A scene cut to a window of 3m candles, with indexes moved to match.
export function cut(m1, sc, to, before = 34) {
  const m3 = aggregate(m1, 3), from = Math.max(0, sc.s - before), sh = v => (v === null ? null : v - from);
  return { from, bars: m3.slice(from, to + 1), s: sc.s - from, e: sc.e - from, touch: sh(sc.touch), confirm: sh(sc.confirm), invalid: sh(sc.invalid) };
}
// overlays for a cut scene
export const areaOverlays = sc => [{ kind: 'zone', from: 0, bot: sc.mid.p - sc.mid.w, top: sc.mid.p + sc.mid.w, mid: sc.mid.p, label: 'M30 area' }];
export const legGlow = w => ({ kind: 'glow', from: w.s, to: w.e });
export const fibOverlays = (w, sc) => [
  { kind: 'seg', from: w.s, price: sc.c, color: 'ink', label: '0', dash: true },
  { kind: 'seg', from: w.s, price: sc.level, color: 'accent', label: `0.50` },
  { kind: 'seg', from: w.s, price: sc.o, color: 'ink', label: '1', dash: true },
];

// Grades one Sniper decision. `k` is the last closed candle on screen; act is 'enter', 'skip' or 'end'.
export function judge(w, kind, k, act) {
  const r = (v, ok, title, why) => ({ v, ok, title, why });
  if (act !== 'enter') {
    if (kind === 'valid') return r('missed', false, 'Missed it', 'This was a complete DTR sequence. The entry was the candle that closed back off the 0.50.');
    if (act === 'end' || k >= w.invalid) return r('skip', true, 'Patience paid', 'The leg was closed through. No trade was the right trade.');
    return r('lucky', false, 'Right result, too soon', 'This one failed, but it had not failed yet when you walked away. Let the chart invalidate it.');
  }
  if (w.touch === null || k < w.touch) return r('early', false, 'Too early', k <= w.e ? 'The displacement was not finished, so there was no fib to retrace.' : 'Price had not come back to the 0.50 yet.');
  if (kind === 'invalid') {
    if (k >= w.invalid) return r('dead', false, 'Dead setup', 'The whole leg had already been closed through. That cancels it.');
    if (k === w.touch) return r('early', false, 'Legal, but it failed', 'A direct entry on the touch candle is allowed for experienced traders. Waiting for a rejection close would have kept you out.');
    return r('early', false, 'No rejection yet', 'No candle had closed back off the 0.50 with the macro. This leg then failed.');
  }
  if (k === w.confirm || k === w.confirm + 1) return r('ontime', true, 'Sniper entry', 'You waited for the retrace and the completed rejection candle.');
  if (k === w.touch) return r('direct', true, 'Direct entry', 'You took the completed touch candle. The textbook allows it with experience; the confirmed version waits for the rejection close.');
  if (k < w.confirm) return r('early', false, 'A candle early', 'Price was at the 0.50 but no candle had closed back your way yet.');
  return r('late', false, 'Chasing', 'The entry candle had already closed and price had moved on. Let it go.');
}
