// Rule engine. Pure functions over bars [{t,o,h,l,c}] so every grade is reproducible and testable.
export function atr(bars, n = 14) {
  const out = new Array(bars.length); let sum = 0; const tr = [];
  for (let i = 0; i < bars.length; i++) {
    const b = bars[i], p = i ? bars[i - 1].c : b.o;
    tr[i] = Math.max(b.h - b.l, Math.abs(b.h - p), Math.abs(b.l - p));
    sum += tr[i]; if (i >= n) sum -= tr[i - n];
    out[i] = sum / Math.min(i + 1, n);
  }
  return out;
}
export function ema(bars, n) {
  const k = 2 / (n + 1); let e = null;
  return bars.map(b => (e = e === null ? b.c : b.c * k + e * (1 - k)));
}
// Swing pivot: strictly higher high (lower low) than `n` candles on each side. n=1 is the 3-candle pivot.
export function pivots(bars, n = 1) {
  const out = [];
  for (let i = n; i < bars.length - n; i++) {
    let hi = true, lo = true;
    for (let k = 1; k <= n; k++) {
      if (!(bars[i].h > bars[i - k].h && bars[i].h > bars[i + k].h)) hi = false;
      if (!(bars[i].l < bars[i - k].l && bars[i].l < bars[i + k].l)) lo = false;
    }
    if (hi) out.push({ i, type: 'H', price: bars[i].h });
    if (lo) out.push({ i, type: 'L', price: bars[i].l });
  }
  return out;
}
// Alternating swing sequence: consecutive same-side pivots keep only the extreme.
export function swings(bars, n = 1) {
  const out = [];
  for (const p of pivots(bars, n)) {
    const last = out[out.length - 1];
    if (last && last.type === p.type) {
      if (p.type === 'H' ? p.price > last.price : p.price < last.price) out[out.length - 1] = p;
    } else out.push(p);
  }
  return out;
}
export function trendFrom(sw) {
  const H = sw.filter(s => s.type === 'H').slice(-2), L = sw.filter(s => s.type === 'L').slice(-2);
  if (H.length < 2 || L.length < 2) return 'range';
  if (H[1].price > H[0].price && L[1].price > L[0].price) return 'up';
  if (H[1].price < H[0].price && L[1].price < L[0].price) return 'down';
  return 'range';
}
export const trend = (bars, n = 2) => trendFrom(swings(bars, n));
// BOS / CHoCH / sweep events. A swing becomes usable only after its right-side candles have closed.
export function structure(bars, n = 1) {
  const pv = pivots(bars, n), ev = []; let j = 0, hi = null, lo = null, dir = null;
  for (let k = 0; k < bars.length; k++) {
    while (j < pv.length && pv[j].i + n < k) { const p = pv[j++]; if (p.type === 'H') hi = { ...p }; else lo = { ...p }; }
    const b = bars[k];
    for (const side of ['H', 'L']) {
      const s = side === 'H' ? hi : lo; if (!s) continue;
      const beyond = side === 'H' ? b.h > s.price : b.l < s.price;
      const closed = side === 'H' ? b.c > s.price : b.c < s.price;
      const d = side === 'H' ? 'up' : 'down';
      if (closed) {
        ev.push({ k, from: s.i, price: s.price, dir: d, type: dir && dir !== d ? 'CHoCH' : 'BOS' }); dir = d;
        if (side === 'H') hi = null; else lo = null;
      } else if (beyond && !s.swept) { s.swept = true; ev.push({ k, from: s.i, price: s.price, dir: d, type: 'sweep' }); }
    }
  }
  return ev;
}
// Three-candle fair value gaps. i is the middle candle.
export function fvgs(bars) {
  const a = atr(bars), out = [];
  for (let i = 1; i < bars.length - 1; i++) {
    const x = bars[i - 1], z = bars[i + 1];
    let g = null;
    if (x.h < z.l) g = { i, dir: 'up', bot: x.h, top: z.l };
    else if (x.l > z.h) g = { i, dir: 'down', bot: z.h, top: x.l };
    if (!g) continue;
    g.size = (g.top - g.bot) / a[i];
    g.filled = null;
    for (let k = i + 2; k < bars.length; k++) if (g.dir === 'up' ? bars[k].l <= g.bot : bars[k].h >= g.top) { g.filled = k; break; }
    out.push(g);
  }
  return out;
}
// Order block: compression cluster -> displacement (range >=1.5 ATR, body at least half of it) that leaves an FVG and closes beyond a registered swing.
export function orderBlocks(bars) {
  const a = atr(bars), pv = pivots(bars, 1), out = [];
  for (let d = 2; d < bars.length - 1; d++) {
    const D = bars[d];
    // large range and mostly body: a long-wick candle is rejection, not displacement
    if (D.h - D.l < 1.5 * a[d - 1] || Math.abs(D.c - D.o) < .5 * (D.h - D.l)) continue;
    const dir = D.c > D.o ? 'up' : 'down';
    const c1 = bars[d - 1], c3 = bars[d + 1];
    if (dir === 'up' ? !(c1.h < c3.l) : !(c1.l > c3.h)) continue;
    const sw = pv.filter(p => p.type === (dir === 'up' ? 'H' : 'L') && p.i < d - 1).pop();
    if (!sw) continue;
    const broke = [d, d + 1].find(k => dir === 'up' ? bars[k].c > sw.price : bars[k].c < sw.price);
    const already = bars.slice(sw.i + 1, d).some(b => dir === 'up' ? b.c > sw.price : b.c < sw.price);
    if (broke === undefined || already) continue;
    let s = d - 1;
    while (s - 1 >= 0 && d - (s - 1) <= 5) {
      const p = bars[s - 1], q = bars[s];
      const overlap = Math.min(Math.max(p.o, p.c), Math.max(q.o, q.c)) - Math.max(Math.min(p.o, p.c), Math.min(q.o, q.c));
      const lowest = Math.min(...bars.slice(s, d).map(b => b.l)), highest = Math.max(...bars.slice(s, d).map(b => b.h));
      if (overlap <= 0 || p.h - p.l >= 1.5 * a[d - 1] || (dir === 'up' ? p.l < lowest : p.h > highest)) break;
      s--;
    }
    const cl = bars.slice(s, d);
    const z = { dir, s, e: d - 1, d, level: sw.price, levelFrom: sw.i, bot: Math.min(...cl.map(b => b.l)), top: Math.max(...cl.map(b => b.h)), tapped: null, broken: null };
    for (let k = d + 2; k < bars.length; k++) {
      const b = bars[k];
      if (z.tapped === null && (dir === 'up' ? b.l <= z.top : b.h >= z.bot)) z.tapped = k;
      if (dir === 'up' ? b.c < z.bot : b.c > z.top) { z.broken = k; break; }
    }
    out.push(z);
  }
  return out;
}
// Supply / demand patterns: strong leg, small base (1-3 candles), strong leg.
export function sdPatterns(bars) {
  const a = atr(bars), out = [];
  const body = b => Math.abs(b.c - b.o);
  const small = (b, x) => body(b) <= 0.45 * x && b.h - b.l <= 1.1 * x;
  for (let s = 3; s < bars.length - 3; s++) {
    for (let len = 3; len >= 1; len--) {
      const e = s + len - 1; if (e >= bars.length - 3) continue;
      const x = a[s - 1], base = bars.slice(s, e + 1);
      if (!base.every(b => small(b, x))) continue;
      if (small(bars[s - 1], x) || small(bars[e + 1], x)) continue;
      const inMove = bars[s - 1].c - bars[Math.max(0, s - 3)].o;
      const outMove = bars[e + 2].c - bars[e + 1].o;
      if (Math.abs(inMove) < 1.3 * x || Math.abs(outMove) < 1.3 * x) continue;
      const code = (inMove > 0 ? 'R' : 'D') + 'B' + (outMove > 0 ? 'R' : 'D');
      const demand = outMove > 0;
      const bodies = base.flatMap(b => [b.o, b.c]);
      out.push({ s, e, code, demand, bot: demand ? Math.min(...base.map(b => b.l)) : Math.min(...bodies), top: demand ? Math.max(...bodies) : Math.max(...base.map(b => b.h)) });
      s = e + 1; break;
    }
  }
  return out;
}
// Equal highs / lows: two or more swing points within 0.10 ATR with nothing trading through between them.
// `taken` is true once price has since traded beyond the level, so the stops there are gone.
export function equalLevels(bars) {
  const a = atr(bars), out = [];
  for (const type of ['H', 'L']) {
    const pv = pivots(bars, 1).filter(p => p.type === type), used = new Set();
    for (let i = 0; i < pv.length; i++) {
      if (used.has(i)) continue;
      const g = [pv[i]];
      for (let j = i + 1; j < pv.length; j++) {
        const tol = 0.1 * a[pv[j].i];
        const through = bars.slice(g[g.length - 1].i + 1, pv[j].i).some(b => type === 'H' ? b.h > pv[i].price + tol : b.l < pv[i].price - tol);
        if (through) break;
        if (Math.abs(pv[j].price - pv[i].price) <= tol) { g.push(pv[j]); used.add(j); }
      }
      if (g.length < 2) continue;
      const price = type === 'H' ? Math.max(...g.map(p => p.price)) : Math.min(...g.map(p => p.price));
      const taken = bars.slice(g[g.length - 1].i + 1).some(b => type === 'H' ? b.h > price + .1 * a[g[g.length - 1].i] : b.l < price - .1 * a[g[g.length - 1].i]);
      out.push({ type, idx: g.map(p => p.i), price, taken });
    }
  }
  return out;
}
// Opening range on 1m bars. `open` is the ET minute of the session open.
export function openingRange(m1, etMinute, open = 570, mins = 15) {
  let h = -Infinity, l = Infinity, last = -1;
  for (let i = 0; i < m1.length; i++) {
    const m = etMinute(m1[i].t);
    if (m >= open && m < open + mins) { h = Math.max(h, m1[i].h); l = Math.min(l, m1[i].l); last = i; }
  }
  return last < 0 ? null : { h, l, end: last };
}
export const midpoint = b => (b.o + b.c) / 2;
export const retrace50 = (a, b) => (a + b) / 2;
export const roundTick = (x, tick) => Math.round(Math.round(x / tick) * tick * 100) / 100;
