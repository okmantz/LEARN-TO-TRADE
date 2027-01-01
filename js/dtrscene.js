// Real DTR sequences, found in real candles: price comes back to the half point of a big M30 candle
// (days or weeks later is fine), M3 displacement launches from there, price retraces to the 0.50 of the leg.
// The drills and the Sniper trainer are built from these, so every leg shown belongs to the trade.
import { aggregate } from './data.js';
import * as E from './engine.js';
import { bigCandles, pt } from './setups.js';
import { simulate } from './outcome.js';

const cache = new WeakMap();
const lastAtOrBefore = (bars, t) => { let lo = -1, hi = bars.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (bars[m].t <= t) lo = m; else hi = m - 1; } return lo; };

export function dtrScenes(m1) {
  let out = cache.get(m1); if (out) return out;
  const m3 = aggregate(m1, 3), m30 = aggregate(m1, 30), a3 = E.atr(m3), zones = bigCandles(m30);
  out = [];
  let used = 0;
  for (let i = 60; i < m3.length - 32; i++) {
    const b = m3[i], x = a3[i - 1];
    if (i <= used || Math.abs(b.c - b.o) < 1.5 * x) continue;
    const g = E.legAt(m3, i, x), { s, e, up } = g, k = up ? 1 : -1;
    if (g.size < 2.5 * x || s < 40) continue;
    // location: price is on its first return to the body midpoint of a big M30 candle pointing the same way
    const last30 = lastAtOrBefore(m30, m3[s].t - 1800);
    const ext = m3.slice(Math.max(0, s - 3), s + 2).reduce((a, c) => (up ? Math.min(a, c.l) : Math.max(a, c.h)), up ? Infinity : -Infinity);
    let mid = null, size = 0;
    for (const z of zones) {
      if (z.s !== k || z.i > last30 || !z.touches.length || (z.dead !== null && z.dead <= last30) || z.size <= size) continue;
      const touchT = Math.max(...z.touches.map(x => m30[x].t));
      const since = m3[s].t - touchT;
      if (since < 0) continue;
      // two-sided: the leg must actually start at the midpoint area, not far beyond it
      const reach = Math.max(z.w, .25 * z.size);
      if ((ext - z.mid) * k > reach || (ext - z.mid) * k < -reach) continue;
      size = z.size; mid = { p: z.mid, w: z.w, t: z.t, o: z.o, c: z.c };
    }
    if (!mid || Math.abs(g.o - mid.p) > g.size + 4 * mid.w) continue;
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
    out.push({ ...g, ext, side: up ? 'long' : 'short', kind, atr: x, mid, touch, confirm, invalid, t: m3[s].t });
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

// Close counts: the 0.50 must be near, and each end within a fifth of the leg (a wick is forgiven).
export function gradeFib(p0, p1, q, chart) {
  const { o, c, level } = q.fib, size = Math.abs(c - o), mine = [p0, p1].sort((a, b) => a - b), real = [o, c].sort((a, b) => a - b);
  const wick = v => { let best = 0; for (const b of q.bars) if (Math.abs(b.o - v) < 1e-9 || Math.abs(b.c - v) < 1e-9) best = Math.max(best, Math.min(b.h - Math.max(b.o, b.c), size * .15), Math.min(Math.min(b.o, b.c) - b.l, size * .15)); return best; };
  const off = Math.abs((p0 + p1) / 2 - level), ends = mine.map((v, i) => Math.abs(v - real[i]));
  const ok = off <= size * .13 && ends.every((e, i) => e <= size * .2 + wick(real[i])), exact = off <= size * .04 && ends.every(e => e <= size * .07);
  const d = chart?.decimals ?? q.decimals ?? 2;
  const note = exact ? `Spot on. Your 0.50 was ${off.toFixed(d)} points from the level.`
    : ok ? `Close enough: your 0.50 was ${off.toFixed(d)} points off. To sharpen it, put both ends on candle bodies, not wicks.`
      : off <= size * .13 ? 'Your 0.50 landed close, but the ends do not match this leg. Start at the body where the leg begins and end at the body where it finishes.'
        : `Your 0.50 was ${off.toFixed(d)} points off. Start at the body where the leg begins and end at the body where it finishes.`;
  return { ok, exact, note };
}
// The order a trader following the rules would place after candle `at` of a scene, played out on 1 minute data.
export function dtrOutcome(m1, w, sc, at, tick) {
  const long = sc.side === 'long', k = long ? 1 : -1, bar = w.bars[at], cur = m1.findIndex(b => b.t >= bar.t + 180) - 1;
  if (cur < 0) return null;
  // the course stop: past the body of the candle acted on, or its wick when the body is skinny
  const skinny = Math.abs(bar.c - bar.o) <= .35 * (bar.h - bar.l) && (long ? Math.min(bar.o, bar.c) - bar.l : bar.h - Math.max(bar.o, bar.c)) >= (bar.h - bar.l) / 2;
  const edge = long ? (skinny ? bar.l : Math.min(bar.o, bar.c)) : (skinny ? bar.h : Math.max(bar.o, bar.c));
  const sl = edge + (long ? -2 : 2) * tick;
  const entry = m1[cur].c, risk = (entry - sl) * k; if (risk <= 3 * tick) return null;
  const m30 = aggregate(m1, 30, Math.max(0, cur - 6000), cur + 1).slice(0, -1);
  const liq = E.swings(m30).filter(p => p.type === (long ? 'H' : 'L')).map(p => p.price).filter(p => (p - entry) * k >= .8 * risk).sort((a, b) => Math.abs(a - entry) - Math.abs(b - entry))[0];
  const tp = liq !== undefined ? liq : entry + k * 2 * risk; // 2R only so a sniper rep with no swing can still be played out
  const res = simulate(m1, cur, { side: sc.side, entry, sl, tp }, { tick, minute: pt, maxBars: 480, breakeven: true, manage: 'dtr' });
  return { ...res, entryPrice: entry, sl, tp };
}
