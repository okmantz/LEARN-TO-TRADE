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
// A displacement leg through candle `i`: consecutive candles in its direction (up to six each side),
// allowing one tiny counter candle inside the move. DTR measures it body extreme to body extreme.
export function legAt(bars, i, atr, last = bars.length - 1) {
  const up = bars[i].c > bars[i].o, same = k => k >= 0 && k <= last && (bars[k].c > bars[k].o) === up && bars[k].c !== bars[k].o;
  const tiny = k => k >= 0 && k <= last && Math.abs(bars[k].c - bars[k].o) <= .2 * atr;
  let s = i, e = i, gap = 1;
  while (i - s < 6) { if (same(s - 1)) s--; else if (gap && tiny(s - 1) && same(s - 2)) { s -= 2; gap--; } else break; }
  while (e - i < 6) { if (same(e + 1)) e++; else if (gap && tiny(e + 1) && same(e + 2)) { e += 2; gap--; } else break; }
  return { s, e, up, o: bars[s].o, c: bars[e].c, size: Math.abs(bars[e].c - bars[s].o), level: (bars[s].o + bars[e].c) / 2 };
}
// ---- Market structure, ported from Owen's SMC Engine indicator (f_engine) ----
// A swing high is confirmed once 3 candles in a row fail to exceed it (a 3-candle pullback); lows mirror it.
// Highs and lows therefore alternate. The opposite extreme is carried forward from the current one, so the
// next swing is always the true furthest wick. Only a CLOSE beyond an unbroken confirmed swing breaks it:
// with the bias it is a BOS, against it a CHoCH. A wick beyond that closes back is a sweep.
const smcMemo = new WeakMap();
export function smc(bars) {
  const hit = smcMemo.get(bars); if (hit && hit.n === bars.length && hit.end === bars[bars.length - 1]) return hit.out;
  const swings = [], events = [];
  let cH, cHi = 0, cL, cLi = 0, mode = 1, pbH = 0, pbL = 0, prevH = null, prevL = null, hi = null, lo = null, bias = 0, streak = 0;
  for (let k = 0; k < bars.length; k++) {
    const b = bars[k];
    if (!k) { cH = b.h; cL = b.l; }
    for (const [lv, up] of [[hi, true], [lo, false]]) {
      if (!lv || lv.used) continue;
      const dir = up ? 'up' : 'down', s = up ? 1 : -1;
      if (up ? b.c > lv.price : b.c < lv.price) {
        const choch = bias !== s;
        events.push({ k, from: lv.i, price: lv.price, dir, type: choch ? 'CHoCH' : 'BOS' });
        bias = s; streak = choch ? 0 : streak + 1; lv.used = true;
      } else if ((up ? b.h > lv.price : b.l < lv.price) && !lv.swept) { lv.swept = true; events.push({ k, from: lv.i, price: lv.price, dir, type: 'sweep' }); }
    }
    if (mode === 1) {
      if (b.h > cH) { cH = b.h; cHi = k; pbH = 0; cL = b.l; cLi = k; }
      else { pbH++; if (b.l < cL) { cL = b.l; cLi = k; } }
      if (pbH >= 3) {
        swings.push({ i: cHi, type: 'H', price: cH, label: prevH === null ? 'H' : cH > prevH ? 'HH' : 'LH', at: k });
        prevH = cH; hi = { i: cHi, price: cH }; mode = -1; pbL = 0;
      }
    } else {
      if (b.l < cL) { cL = b.l; cLi = k; pbL = 0; cH = b.h; cHi = k; }
      else { pbL++; if (b.h > cH) { cH = b.h; cHi = k; } }
      if (pbL >= 3) {
        swings.push({ i: cLi, type: 'L', price: cL, label: prevL === null ? 'L' : cL < prevL ? 'LL' : 'HL', at: k });
        prevL = cL; lo = { i: cLi, price: cL }; mode = 1; pbH = 0;
      }
    }
  }
  const out = { bias, streak, events, swings, high: hi, low: lo, candidate: mode === 1 ? { type: 'H', i: cHi, price: cH } : { type: 'L', i: cLi, price: cL } };
  if (bars.length) smcMemo.set(bars, { n: bars.length, end: bars[bars.length - 1], out });
  return out;
}
export const phase = streak => (streak === 0 ? 'change of character' : streak === 1 ? 'trend confirmation' : 'trending');
export const swings = bars => smc(bars).swings;
// The latest confirmed swing of one type that had already been confirmed before candle `k`.
export const swingBefore = (bars, type, k) => smc(bars).swings.filter(s => s.type === type && s.at < k).pop();
export function trendFrom(sw) {
  const H = sw.filter(s => s.type === 'H').slice(-2), L = sw.filter(s => s.type === 'L').slice(-2);
  if (H.length < 2 || L.length < 2) return 'range';
  if (H[1].price > H[0].price && L[1].price > L[0].price) return 'up';
  if (H[1].price < H[0].price && L[1].price < L[0].price) return 'down';
  return 'range';
}
// The trend is the major (protected swing) structure: an internal break inside a pullback does not flip it.
// Before there is a major break to go by, the internal read stands in.
export const trend = bars => { const b = major(bars).bias || smc(bars).bias; return b > 0 ? 'up' : b < 0 ? 'down' : 'range'; };

// A plain sideways range in the last `n` candles: at least two confirmed highs and two lows, each set level
// with itself, a height worth the name and no close outside. Returns null when it is not that clear.
export function rangeOf(bars, n = 45) {
  if (bars.length < n) return null;
  const from = bars.length - n, a = atr(bars), x = a[a.length - 1];
  const sw = smc(bars).swings.filter(p => p.i >= from), H = sw.filter(p => p.type === 'H').map(p => p.price), L = sw.filter(p => p.type === 'L').map(p => p.price);
  if (H.length < 2 || L.length < 2) return null;
  const top = Math.max(...H), bot = Math.min(...L);
  // level means within a fifth of the box height (and never more than one ATR)
  const height = top - bot, level = Math.min(x, .2 * height);
  if (height < 3 * x || top - Math.min(...H) > level || Math.max(...L) - bot > level) return null;
  if (bars.slice(from).some(b => b.c > top + .1 * x || b.c < bot - .1 * x || b.h > top + .5 * x || b.l < bot - .5 * x)) return null;
  return { top, bot, from };
}
// BOS / CHoCH / sweep events from the same engine.
export const structure = bars => smc(bars).events;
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
// Order block: compression cluster -> displacement (range >=1.5 ATR, body at least half of it) that leaves an FVG and closes beyond a confirmed swing (SMC structure).
export function orderBlocks(bars) {
  const a = atr(bars), out = [];
  for (let d = 2; d < bars.length - 1; d++) {
    const D = bars[d];
    // large range and mostly body: a long-wick candle is rejection, not displacement
    if (D.h - D.l < 1.5 * a[d - 1] || Math.abs(D.c - D.o) < .5 * (D.h - D.l)) continue;
    const dir = D.c > D.o ? 'up' : 'down';
    const c1 = bars[d - 1], c3 = bars[d + 1];
    if (dir === 'up' ? !(c1.h < c3.l) : !(c1.l > c3.h)) continue;
    // the latest confirmed swing this move is the first to close beyond (that close is the BOS or CHoCH)
    let sw = null, broke;
    const list = smc(bars).swings;
    for (let j = list.length - 1; j >= 0 && !sw; j--) {
      const p = list[j]; if (p.type !== (dir === 'up' ? 'H' : 'L') || p.at >= d) continue;
      const k = [d, d + 1].find(k => dir === 'up' ? bars[k].c > p.price : bars[k].c < p.price);
      if (k === undefined || bars.slice(p.i + 1, d).some(b => dir === 'up' ? b.c > p.price : b.c < p.price)) continue;
      sw = p; broke = k;
    }
    if (!sw) continue;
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
// ---- External (major) structure, T58 Framework Part 1 section 3 ----
// The indicator's 3-candle swings split into the major structure that sets direction and the internal
// swings inside it. After a break in the trend's direction the PROTECTED swing is the extreme of the pullback
// that launched it, and the next external level is the swing that forms after the break. A pullback that
// breaks internal swings changes nothing: only a close beyond the protected swing is a change of character.
const majorMemo = new WeakMap();
export function major(bars) {
  const hit = majorMemo.get(bars); if (hit && hit.n === bars.length && hit.end === bars[bars.length - 1]) return hit.out;
  const sw = smc(bars).swings, events = [];
  let bias = 0, streak = 0, prot = null, ext = null, next = 0, firstH = null, firstL = null;
  // highest high (s=1) or lowest low (s=-1) of bars a..b
  const extreme = (s, a, b) => { let at = a; for (let k = a + 1; k <= b; k++) if (s > 0 ? bars[k].h >= bars[at].h : bars[k].l <= bars[at].l) at = k; return { i: at, price: s > 0 ? bars[at].h : bars[at].l }; };
  for (let k = 0; k < bars.length; k++) {
    const c = bars[k].c;
    if (!bias) {
      const up = firstH && c > firstH.price, down = firstL && c < firstL.price;
      if (up || down) {
        const lv = up ? firstH : firstL; bias = up ? 1 : -1; streak = 0;
        events.push({ k, from: lv.i, price: lv.price, dir: up ? 'up' : 'down', type: 'CHoCH' });
        prot = extreme(-bias, lv.i, k); ext = null;
      }
    } else if (ext && (c - ext.price) * bias > 0) {
      events.push({ k, from: ext.i, price: ext.price, dir: bias > 0 ? 'up' : 'down', type: 'BOS' });
      streak++; prot = extreme(-bias, ext.i, k); ext = null;
    } else if ((c - prot.price) * bias < 0) {
      events.push({ k, from: prot.i, price: prot.price, dir: bias > 0 ? 'down' : 'up', type: 'CHoCH' });
      const from = prot.i; bias = -bias; streak = 0; prot = extreme(-bias, from, k); ext = null;
    }
    // swings confirmed on this candle
    for (; next < sw.length && sw[next].at <= k; next++) {
      const p = sw[next];
      if (p.type === 'H') firstH = p; else firstL = p;
      if (!bias || p.type !== (bias > 0 ? 'H' : 'L') || p.i <= prot.i) continue;
      // only a swing price has not already closed beyond can be the level to break
      if ((!ext || (p.price - ext.price) * bias > 0) && !bars.slice(p.i + 1, k + 1).some(b => (b.c - p.price) * bias > 0)) ext = { i: p.i, price: p.price };
    }
  }
  const out = { bias, streak, events, protected: prot, level: ext };
  if (bars.length) majorMemo.set(bars, { n: bars.length, end: bars[bars.length - 1], out });
  return out;
}

// Order blocks as the SMC Engine ruleset defines them: a displacement candle (body over 1.5 x ATR14) that
// leaves a fair value gap; the block is the last opposite candle before it. Only blocks in the direction of
// the structure bias at that moment count, and a close through a block mitigates it.
export function smcBlocks(bars) {
  const a = atr(bars), ev = smc(bars).events.filter(e => e.type !== 'sweep'), out = [];
  let j = 0, bias = 0;
  for (let d = 1; d < bars.length - 1; d++) {
    while (j < ev.length && ev[j].k <= d + 1) bias = ev[j++].dir === 'up' ? 1 : -1;
    const D = bars[d], s = D.c > D.o ? 1 : -1;
    if (s !== bias || Math.abs(D.c - D.o) <= 1.5 * a[d - 1]) continue;
    if (s > 0 ? !(bars[d - 1].h < bars[d + 1].l) : !(bars[d - 1].l > bars[d + 1].h)) continue;
    let o = d - 1;
    while (o >= Math.max(0, d - 4) && (bars[o].c - bars[o].o) * s >= 0) o--;
    if (o < Math.max(0, d - 4)) continue;
    const z = { dir: s > 0 ? 'up' : 'down', s: o, e: o, d, bot: bars[o].l, top: bars[o].h, tapped: null, broken: null };
    for (let k = d + 2; k < bars.length; k++) {
      const b = bars[k];
      if (z.tapped === null && (s > 0 ? b.l <= z.top : b.h >= z.bot)) z.tapped = k;
      if (s > 0 ? b.c < z.bot : b.c > z.top) { z.broken = k; break; }
    }
    out.push(z);
  }
  return out;
}
// The dealing range the major structure is working in: protected swing to the furthest price since.
export function dealingRange(bars) {
  const st = major(bars);
  if (!st.bias || !st.protected) return null;
  let far = st.protected.price;
  for (let k = st.protected.i; k < bars.length; k++) far = st.bias > 0 ? Math.max(far, bars[k].h) : Math.min(far, bars[k].l);
  const lo = Math.min(far, st.protected.price), hi = Math.max(far, st.protected.price);
  return { lo, hi, mid: (lo + hi) / 2 };
}
