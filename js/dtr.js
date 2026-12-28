// DTR, as the handbook and textbook teach it: macro picks the side, H4 gives the phase, an M30 body
// midpoint gives the place, an M3 displacement and its body 0.50 give the reference, and nothing is
// acted on until a candle has CLOSED. No sweep, change of character, order block or gap is used as a gate.
// One streaming machine used by the backtest, the trade pages and the drills, fed one closed 1-minute
// candle at a time, so nothing ahead of "now" can be read.
import { bucketKey } from './data.js';

export const RULES = {
  // 1. which M30 candles are zones (measured from marked charts; the textbook gives no number)
  bodyAtr: 1.4,      // body at least 1.4 x the M30 ATR before it
  bodyUsual: 2.4,    // and 2.4 x the average body of the previous 200 M30 candles (about 4 days)
  bodyShare: 0.47,   // and body at least this share of the candle's range
  maxAge: 1200,      // a zone stays on the chart this many M30 candles (about 5 weeks)
  maxUses: 2,        // trades taken from one zone
  // 2. the return. There is no clock on it: it can take hours or days.
  leave: 0.75,       // price must first travel three quarters of a body past the midpoint
  settle: 3,         // and at least 3 M30 candles must have closed
  tap: 0.1,          // "at the midpoint" = within a tenth of a body of it
  runaway: 2,        // two bodies past the midpoint again = it has left; wait for a new return
  // 3. the M3 displacement
  legAtr: 2.5,       // body to body, at least 2.5 x M3 ATR
  clean: 0.55,       // net progress at least this share of the bodies inside it (overlap = not displacement)
  chase: 0.3,        // a confirming close further than this share of the leg past 0.50 is chasing
  // 4. orders
  stopTicks: 2,      // past the completed retracement candles
  minStopAtr: 1.5,   // never closer than 1.5 x M3 ATR (tighter stops lose most to costs in testing)
  maxStop30: 1.5,    // skip if the stop is wider than 1.5 x M30 ATR
  minR: 1.0,         // the target must pay at least 1:1
  // adaptive target: the nearest real objective, never further than the market is likely to reach now
  reach: { delivering: 3, resuming: 2.5, unclear: 2, retracing: 1.75 }, // cap in R, by H4 phase
  reach30: 2.0,      // and never more than 2 x M30 ATR away
};

const body = b => Math.abs(b.c - b.o);
const trueRange = (b, p) => Math.max(b.h - b.l, Math.abs(b.h - p), Math.abs(b.l - p));

// Candle builder for one timeframe that also keeps a 14-candle ATR.
function series(min, onClose) {
  const bars = [], tr = []; let cur = null, key = null, sum = 0;
  const close = () => {
    if (!cur) return;
    const p = bars.length ? bars[bars.length - 1].c : cur.o, x = trueRange(cur, p);
    tr.push(x); sum += x; if (tr.length > 14) sum -= tr[tr.length - 15];
    cur.atr = sum / Math.min(tr.length, 14);
    bars.push(cur); const done = cur; cur = null; onClose(done, bars.length - 1);
  };
  return {
    bars,
    add(b) {
      const k = bucketKey(b.t, min);
      if (cur && k !== key) close();
      if (!cur) { key = k; cur = { t: b.t, o: b.o, h: b.h, l: b.l, c: b.c }; }
      else { if (b.h > cur.h) cur.h = b.h; if (b.l < cur.l) cur.l = b.l; cur.c = b.c; }
      // close on the clock: the candle is complete when the next minute belongs to another bucket
      if (bucketKey(b.t + 60, min) !== key) close();
    },
  };
}

// A visible turning point: higher (lower) than the n candles each side. Returns the pivots just confirmed.
function pivots(bars, i, n) {
  const k = i - n, out = [];
  if (k < n) return out;
  const p = bars[k];
  let hi = true, lo = true;
  for (let j = k - n; j <= i; j++) {
    if (j === k) continue;
    if (bars[j].h > p.h || (j < k && bars[j].h === p.h)) hi = false;
    if (bars[j].l < p.l || (j < k && bars[j].l === p.l)) lo = false;
  }
  if (hi && !bars.slice(k + 1, i + 1).some(x => x.h > p.h)) out.push({ type: 'H', price: p.h, t: p.t });
  if (lo && !bars.slice(k + 1, i + 1).some(x => x.l < p.l)) out.push({ type: 'L', price: p.l, t: p.t });
  return out;
}

// The H4 phase from the last two closed H4 candles, read against the trade direction s (+1 / -1).
export function h4Phase(bars, s) {
  if (bars.length < 2) return 'unclear';
  const c = bars[bars.length - 1], p = bars[bars.length - 2];
  if ((c.c - c.o) * s > 0 && (p.c - p.o) * s < 0 && (c.c - p.o) * s >= 0) return 'resuming'; // supporting engulfing candle
  if ((c.c - c.o) * s > 0 && (c.c - p.c) * s > 0) return 'delivering';
  if ((c.c - c.o) * s < 0 && (c.c - p.c) * s < 0) return 'retracing';
  return 'unclear';
}

// Is this M30 candle big enough to carry a zone? One definition for the machine and the chart.
function bigCandle(R, b, i, usual, atrBefore) {
  const size = body(b);
  return i >= 50 && size >= R.bodyAtr * atrBefore && size >= R.bodyUsual * usual && size >= R.bodyShare * (b.h - b.l);
}

// Every M30 zone on a 1m series with when it stopped being valid, for drawing. { t, end, o, c, mid, s }
export function zoneHistory(m1) {
  const out = [], live = [];
  let bodies = 0, prevAtr = 0;
  const m30 = series(30, (b, i) => {
    for (let k = live.length - 1; k >= 0; k--) {
      const z = live[k];
      if ((b.c - z.o) * z.s < 0 || i - z.i > RULES.maxAge) { z.end = b.t + 1800; live.splice(k, 1); }
    }
    if (bigCandle(RULES, b, i, i ? bodies / Math.min(i, 200) : 0, prevAtr)) {
      const z = { i, s: b.c > b.o ? 1 : -1, t: b.t, end: null, o: b.o, c: b.c, mid: (b.o + b.c) / 2 };
      out.push(z); live.push(z);
    }
    bodies += body(b); if (i >= 200) bodies -= body(m30.bars[i - 200]);
    prevAtr = b.atr;
  });
  for (const b of m1) m30.add(b);
  return out;
}

export function createDTR(tick, opts = {}) {
  const R = { ...RULES, ...opts };
  const round = x => Math.round(Math.round(x / tick) * tick * 100) / 100;
  const zones = [];                       // every live M30 zone
  let liquidity = [];                     // M3 and M30 turning points not yet traded through
  let bodies = 0, prevAtr30 = 0, fresh = [], macroBias = 0;
  const dayCloses = [];

  const addPivots = (bars, i, n, src) => { for (const p of pivots(bars, i, n)) liquidity.push({ ...p, src, i }); };

  const m30 = series(30, (b, i) => {
    for (let k = zones.length - 1; k >= 0; k--) {
      const z = zones[k];
      if ((b.c - z.o) * z.s < 0 || i - z.i > R.maxAge) zones.splice(k, 1);
    }
    const size = body(b);
    if (bigCandle(R, b, i, i ? bodies / Math.min(i, 200) : 0, prevAtr30)) {
      const s = b.c > b.o ? 1 : -1;
      zones.push({ i, s, t: b.t, o: b.o, h: b.h, l: b.l, c: b.c, size, mid: (b.o + b.c) / 2, far: b.c, uses: 0, arm: null });
    }
    bodies += size; if (i >= 200) bodies -= body(m30.bars[i - 200]);
    prevAtr30 = b.atr;
    addPivots(m30.bars, i, 2, 'M30');
    if (liquidity.length > 600) liquidity = liquidity.slice(-600);
  });
  const h4s = series(240, () => {});
  // The app has no news feed. The macro stand-in is the daily trend: last close against its 20-day average.
  const daily = series(1440, b => {
    dayCloses.push(b.c); if (dayCloses.length > 20) dayCloses.shift();
    macroBias = dayCloses.length < 20 ? 0 : Math.sign(b.c - dayCloses.reduce((a, x) => a + x, 0) / 20);
  });
  const m3 = series(3, (b, i) => {
    fresh = [];
    addPivots(m3.bars, i, 3, 'M3');
    for (const z of zones) if (z.arm) legStep(z, b, i);
  });

  // The displacement runs from the furthest wick of the return (origin) to the furthest body since,
  // measured body to body. Everything here is in "trade direction is up" numbers (price x s).
  function legStep(z, b, i) {
    const a = z.arm, s = z.s;
    const low = s > 0 ? b.l : -b.h, high = s > 0 ? b.h : -b.l, lo = Math.min(b.o * s, b.c * s), hi = Math.max(b.o * s, b.c * s);
    a.atr = b.atr;
    if (a.origin === null || low < a.origin) {
      // a new origin: the old leg is void. The body extreme may belong to the two candles before it.
      const near = m3.bars.slice(Math.max(0, i - 2), i + 1);
      Object.assign(a, { origin: low, originI: i, originT: b.t, base: Math.min(...near.map(x => Math.min(x.o * s, x.c * s))), end: hi, endI: i, endT: b.t, wick: high, ext: null, touched: null, under: false, ready: false, level: null });
      return;
    }
    if (i - a.originI <= 2 && lo < a.base) a.base = lo;
    if (high > a.wick) a.wick = high;
    if (hi > a.end) Object.assign(a, { end: hi, endI: i, endT: b.t, ext: null, touched: null, under: false }); // the leg extends: the 0.50 moves
    else a.ext = a.ext === null ? low : Math.min(a.ext, low);
    const size = a.end - a.base;
    const travel = m3.bars.slice(a.originI, a.endI + 1).reduce((t, x) => t + body(x), 0);
    a.ready = size >= R.legAtr * b.atr && size >= R.clean * travel;
    a.level = a.ready ? (a.base + a.end) / 2 : null;
    if (a.spent !== undefined && a.origin >= a.spent) return;      // one order per leg
    if (!a.ready || i <= a.endI) return;

    const close = b.c * s, up = (b.c - b.o) * s > 0;
    if (close < a.base) { a.origin = null; a.ready = false; a.level = null; return; } // full displacement failure
    const touches = low <= a.level;
    if (touches) a.touched = i;
    if (a.touched === null) return;                                 // never retraced: nothing to chase
    if (close < a.level) { a.under = true; return; }                // overshoot: wait for a close back
    const phase = h4Phase(h4s.bars, s);
    let style = null;
    if (a.under) style = up ? 'reclaim' : null;
    else if (up && i - a.touched <= 2) style = 'confirmed';         // the rejection candle has closed
    else if (touches && phase === 'delivering') style = 'direct';   // textbook: active H4 only
    if (!style) return;
    if (close - a.level > R.chase * size) { a.spent = a.origin; return; } // missed it: do not chase
    const o = order(z, b, phase, style);
    if (!o) return;
    fresh.push(o);
    z.uses++; a.spent = a.origin; a.touched = null; a.under = false;
    if (z.uses >= R.maxUses) z.arm = null;
  }

  const legOf = (z, a) => ({ t0: a.originT, t1: a.endT, o: round(z.s * a.base), c: round(z.s * a.end), origin: round(z.s * a.origin) });

  // Entry at the completed close, stop past the completed retracement, adaptive target.
  function order(z, b, phase, style) {
    const a = z.arm, s = z.s, entry = b.c * s, atr30 = prevAtr30;
    let stop = Math.min(a.ext ?? b.l * s, s > 0 ? b.l : -b.h) - R.stopTicks * tick;
    stop = Math.min(stop, entry - R.minStopAtr * a.atr);
    const risk = entry - stop;
    if (!(risk > 0) || risk > R.maxStop30 * atr30) return null;
    const t = target(z, entry, risk, phase);
    if (!t) return null;
    const near = zones.filter(x => x !== z).sort((x, y) => Math.abs(x.mid - z.mid) - Math.abs(y.mid - z.mid)).slice(0, 4);
    const macro = macroBias === s ? 1 : macroBias === -s ? -1 : 0;
    return { side: s, entry: round(b.c), sl: round(s * stop), tp: round(s * t.price), tpT: t.t ?? b.t, tpWhat: t.what, style, phase, macro,
      h4: macro >= 0 && (phase === 'delivering' || phase === 'resuming') ? 1 : -1,
      zone: { t: z.t, o: z.o, c: z.c, mid: z.mid }, others: near.map(x => ({ t: x.t, o: x.o, c: x.c })), tapT: a.tapT, leg: legOf(z, a) };
  }

  // The nearest objective that pays minR: a turning point, the leg's own extreme or an opposing zone.
  // If the nearest one is further than the market is likely to travel now, take profit at that reach.
  function target(z, entry, risk, phase) {
    const s = z.s, a = z.arm, need = R.minR * risk;
    const cap = Math.min(R.reach[phase] * risk, R.reach30 * prevAtr30);
    if (cap < need) return null;
    const list = [{ price: a.wick, t: a.endT, what: 'the leg extreme' }];
    for (const p of liquidity) if (p.type === (s > 0 ? 'H' : 'L')) list.push({ price: p.price * s, t: p.t, what: `an ${p.src} turning point` });
    for (const x of zones) if (x.s !== s) list.push({ price: x.mid * s, t: x.t, what: 'an opposing M30 midpoint' });
    let best = null;
    for (const c of list) if (c.price - tick - entry >= need - 1e-9 && (!best || c.price < best.price)) best = c;
    if (best && best.price - tick - entry <= cap) return { price: best.price - tick, t: best.t, what: best.what };
    return { price: Math.floor((entry + cap) / tick + 1e-6) * tick, what: 'the realistic reach' };
  }

  return {
    zones, m30: m30.bars, m3: m3.bars,
    get liquidity() { return liquidity; },
    get macro() { return macroBias; },
    // Zones price has returned to right now. `order` is set only on the candle whose close confirmed it;
    // `preview` says what a resting reference at the 0.50 would look like before then.
    watch() {
      const out = fresh.map(o => ({ side: o.side, size: Math.abs(o.zone.c - o.zone.o), ...o.zone, tapT: o.tapT, phase: o.phase, macro: o.macro, h4: o.h4, leg: o.leg, touched: true, room: true, order: o }));
      for (const z of zones) {
        const a = z.arm, s = z.s;
        if (!a || out.some(x => x.t === z.t && x.side === s)) continue;
        const phase = h4Phase(h4s.bars, s), ready = a.ready && a.origin !== null;
        const room = ready && !!target(z, a.level, Math.max(a.level - a.origin + R.stopTicks * tick, R.minStopAtr * a.atr), phase);
        const macro = macroBias === s ? 1 : macroBias === -s ? -1 : 0;
        out.push({ side: s, size: z.size, t: z.t, o: z.o, c: z.c, mid: z.mid, tapT: a.tapT, phase, macro, h4: macro >= 0 && (phase === 'delivering' || phase === 'resuming') ? 1 : -1,
          leg: ready ? legOf(z, a) : null, touched: ready && a.touched !== null, room, order: null });
      }
      return out;
    },
    // Feed one closed 1m candle. Returns the orders confirmed by a candle that closed on it (usually none).
    push(b) {
      fresh = [];
      // 1. build the higher candles first, then M3, which reads them
      m30.add(b); h4s.add(b); daily.add(b);
      // 2. liquidity this minute traded through is gone
      liquidity = liquidity.filter(p => (p.type === 'H' ? b.h <= p.price : b.l >= p.price) || p.t >= b.t - 60);
      const before = m3.bars.length;
      m3.add(b);
      const fills = m3.bars.length > before ? fresh.slice() : [];
      // 3. zone state: departure, return, leaving again. No clock runs on a return.
      for (const z of zones) {
        const s = z.s, edge = s > 0 ? b.l : b.h, ahead = s > 0 ? b.h : b.l;
        if (z.arm) {
          if ((ahead - z.mid) * s > R.runaway * z.size) { z.arm = null; z.far = ahead; }
          continue;
        }
        if (z.uses >= R.maxUses) continue;
        const gone = (z.far - z.mid) * s >= R.leave * z.size;
        if (gone && m30.bars.length - 1 - z.i >= R.settle && (edge - z.mid) * s <= R.tap * z.size && (b.c - z.o) * s > 0) {
          z.arm = { tapT: b.t, origin: null, ready: false, level: null, originI: 0 };
          z.far = b.c;
        } else if ((ahead - z.far) * s > 0) z.far = ahead;
      }
      return fills;
    },
  };
}
