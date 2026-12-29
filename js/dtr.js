// DTR as Owen trades it: a big M30 candle leaves its body midpoint behind, price returns to it, M3
// displaces away, a fib is drawn body to body over that leg and a LIMIT order rests at the 0.50. Stop
// beyond the start of the leg, target the swing liquidity, stop to entry halfway. The zone candle's own
// direction is the side; the macro read is the trader's and is recorded, never used to drop a trade.
// The leg is only ever read from closed candles. No sweep, CHoCH, order block or gap is used as a gate.
// One streaming machine used by the backtest, the trade pages and the drills, fed one closed 1-minute
// candle at a time, so nothing ahead of "now" can be read.
import { bucketKey } from './data.js';

export const RULES = {
  // Fitted to Owen's 14 hand-marked trades (28 December 2026 export). The handbooks give no numbers.
  // 1. which M30 candles are zones
  bodyAtr: 0.9,      // body at least 0.9 x the M30 ATR before it
  bodyUsual: 1.6,    // and 1.6 x the average body of the previous 200 M30 candles (about 4 days)
  bodyShare: 0.45,   // and body at least this share of the candle's range
  maxAge: 160,       // a zone stays live this many M30 candles (about 3 to 4 trading days)
  maxUses: 2,        // trades taken from one zone
  // 2. the return. There is no clock on it inside the zone's life.
  leave: 0.5,        // price must first travel half a body past the midpoint
  settle: 1,         // and at least 1 M30 candle must have closed
  tap: 0.2,          // "at the midpoint" = within a fifth of a body of it
  runaway: 2,        // two bodies past the midpoint again = it has left; wait for a new return
  // 3. the M3 displacement
  legAtr: 1.5,       // body to body, at least 1.5 x M3 ATR
  clean: 0.55,       // net progress at least this share of the bodies inside it (overlap = not displacement)
  // 4. orders
  stopTicks: 2,      // buffer past the furthest wick of the return
  stopLeg: 0.3,      // but no further than 0.3 of the leg past its starting body
  minStopAtr: 1.0,   // never closer than 1 x M3 ATR
  maxStop30: 2.2,    // skip if the stop is wider than 2.2 x M30 ATR
  orderLife: 45,     // an unfilled limit is pulled after 45 M3 candles
  minR: 1.3,         // the target is the nearest untaken swing that pays at least 1.3:1
  maxR: 6.0,         // further than 6:1 is not a realistic objective: no trade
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
export function bigCandle(R, b, i, usual, atrBefore) {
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
      zones.push({ i, s, t: b.t, o: b.o, h: b.h, l: b.l, c: b.c, size, atr: prevAtr30, mid: (b.o + b.c) / 2, far: b.c, uses: 0, arm: null });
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
    addPivots(m3.bars, i, 5, 'M3');
    for (const z of zones) if (z.arm) legStep(z, b, i);
  });

  // The displacement runs from the furthest wick of the return (origin) to the furthest body since,
  // measured body to body. Everything here is in "trade direction is up" numbers (price x s).
  function legStep(z, b, i) {
    const a = z.arm, s = z.s;
    const low = s > 0 ? b.l : -b.h, high = s > 0 ? b.h : -b.l, lo = Math.min(b.o * s, b.c * s), hi = Math.max(b.o * s, b.c * s);
    a.atr = b.atr;
    if (a.origin === null || low < a.origin) {
      // a new origin: the old leg and any order on it are void. The body extreme may belong to the two candles before.
      const near = m3.bars.slice(Math.max(0, i - 2), i + 1);
      Object.assign(a, { origin: low, originI: i, originT: b.t, base: Math.min(...near.map(x => Math.min(x.o * s, x.c * s))), end: hi, endI: i, endT: b.t, ready: false, level: null, pending: null });
      return;
    }
    if (i - a.originI <= 2 && lo < a.base) a.base = lo;
    if (hi > a.end) Object.assign(a, { end: hi, endI: i, endT: b.t, pending: null }); // the leg extends: the 0.50 moves
    const size = a.end - a.base;
    const travel = m3.bars.slice(a.originI, a.endI + 1).reduce((t, x) => t + body(x), 0);
    a.ready = size >= R.legAtr * b.atr && size >= R.clean * travel;
    a.level = a.ready ? (a.base + a.end) / 2 : null;
    if (a.spent !== undefined && a.origin >= a.spent) { a.pending = null; return; } // one order per leg
    if (a.pending) { if (i - a.pending.i > R.orderLife) { a.pending = null; a.spent = a.origin; } return; }
    // the order rests as soon as the leg qualifies (and moves if it extends), while price is still above the 0.50
    if (!a.ready || b.c * s <= a.level) return;
    const o = order(z, b, i);
    if (!o) return;
    a.pending = o;
    fresh.push(o);
  }

  const legOf = (z, a) => ({ t0: a.originT, t1: a.endT, o: round(z.s * a.base), c: round(z.s * a.end), origin: round(z.s * a.origin) });

  // Beyond the furthest wick of the return, or 0.3 of the leg past its first body if the wick is further.
  function stopFor(a, entry) {
    const near = Math.max(a.origin - R.stopTicks * tick, a.base - R.stopLeg * (a.end - a.base));
    return Math.min(near, entry - R.minStopAtr * a.atr);
  }

  // Limit at the 0.50, stop at the start of the leg, target the swing liquidity.
  function order(z, b, i) {
    const a = z.arm, s = z.s, entry = a.level, atr30 = prevAtr30, phase = h4Phase(h4s.bars, s);
    const stop = stopFor(a, entry);
    const e = round(s * entry) * s, sl = round(s * stop) * s, risk = e - sl;
    if (!(risk > 0) || risk > R.maxStop30 * atr30) return null;
    const t = target(z, e, risk);
    if (!t) return null;
    const near = zones.filter(x => x !== z).sort((x, y) => Math.abs(x.mid - z.mid) - Math.abs(y.mid - z.mid)).slice(0, 4);
    const macro = macroBias === s ? 1 : macroBias === -s ? -1 : 0;
    return { side: s, entry: round(s * e), sl: round(s * sl), tp: round(s * t.price), tpT: t.t ?? b.t, tpWhat: t.what, style: 'limit', phase, macro, i, placed: b.t,
      h4: phase === 'delivering' || phase === 'resuming' ? 1 : -1,
      // what was true when the order was placed, used to grade it
      facts: { use: z.uses, ageH: Math.round((b.t - z.t) / 3600), rr: Math.round((t.price - e) / risk * 100) / 100, bodyAtr: Math.round(z.size / z.atr * 100) / 100, legAtr: Math.round((a.end - a.base) / a.atr * 100) / 100 },
      zone: { t: z.t, o: z.o, c: z.c, mid: z.mid }, others: near.map(x => ({ t: x.t, o: x.o, c: x.c })), tapT: a.tapT, leg: legOf(z, a) };
  }

  // The nearest untaken swing (M3, five candles each side, or M30) that pays at least minR.
  function target(z, entry, risk) {
    const s = z.s;
    let best = null;
    for (const p of liquidity) {
      if (p.type !== (s > 0 ? 'H' : 'L')) continue;
      const price = p.price * s - tick;
      if (price - entry >= R.minR * risk - 1e-9 && (!best || price < best.price)) best = { price, t: p.t, what: `the ${p.src} swing ${s > 0 ? 'high' : 'low'} at ${p.price.toFixed(2)}` };
    }
    return best && best.price - entry <= R.maxR * risk ? best : null;
  }

  // A resting limit against one new 1m candle: filled, missed (target reached first) or still waiting.
  function fillOrders(b) {
    const out = [];
    for (const z of zones) {
      const a = z.arm, o = a?.pending;
      if (!o) continue;
      const s = z.s, touched = s > 0 ? b.l <= o.entry : b.h >= o.entry, ran = s > 0 ? b.h >= o.tp : b.l <= o.tp;
      if (!touched && !ran) continue;
      a.pending = null; a.spent = a.origin;
      if (ran) continue; // left without us: do not chase
      out.push({ ...o, fill: b.t });
      if (++z.uses >= R.maxUses) z.arm = null;
    }
    return out;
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
        const room = ready && !!target(z, a.level, a.level - stopFor(a, a.level));
        const macro = macroBias === s ? 1 : macroBias === -s ? -1 : 0;
        out.push({ side: s, size: z.size, t: z.t, o: z.o, c: z.c, mid: z.mid, tapT: a.tapT, phase, macro, h4: macro >= 0 && (phase === 'delivering' || phase === 'resuming') ? 1 : -1,
          leg: ready ? legOf(z, a) : null, touched: !!a.pending, room, order: a.pending || null });
      }
      return out;
    },
    // Feed one closed 1m candle. Returns the limit orders it filled (usually none).
    push(b) {
      fresh = [];
      const fills = fillOrders(b);
      // 1. build the higher candles first, then M3, which reads them
      m30.add(b); h4s.add(b); daily.add(b);
      // 2. liquidity this minute traded through is gone
      liquidity = liquidity.filter(p => (p.type === 'H' ? b.h <= p.price : b.l >= p.price) || p.t >= b.t - 60);
      m3.add(b);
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
          z.arm = { tapT: b.t, origin: null, ready: false, level: null, originI: 0, pending: null };
          z.far = b.c;
        } else if ((ahead - z.far) * s > 0) z.far = ahead;
      }
      return fills;
    },
  };
}
