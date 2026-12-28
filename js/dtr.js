// DTR, written from the chart mark-ups: M30 displacement candle, its body midpoint, price comes back,
// an M3 leg leaves the midpoint, limit order at the leg's 0.50, stop past the leg's origin, target the
// last M30 swing. One streaming machine used by the backtest, the trade pages and the drills, fed one
// closed 1-minute candle at a time, so nothing ahead of "now" can be read.
import { bucketKey } from './data.js';

export const RULES = {
  // 1. which M30 candles are zones
  bodyAtr: 1.4,      // body at least 1.4 x the M30 ATR before it
  bodyUsual: 2.4,    // and 2.4 x the average body of the previous 200 M30 candles (about 4 days)
  bodyShare: 0.47,   // and body at least this share of the candle's range
  maxAge: 1200,      // a zone stays on the chart this many M30 candles (about 5 weeks)
  maxUses: 2,        // trades taken from one zone
  // 2. the return
  leave: 0.75,       // price must first travel three quarters of a body past the midpoint
  settle: 3,         // and at least 3 M30 candles must have closed
  tap: 0.1,          // "at the midpoint" = within a tenth of a body of it
  // 3. the M3 leg
  legAtr: 2.5,       // body to body, at least 2.5 x M3 ATR (a break of M3 structure is recorded, not required)
  armMinutes: 960,   // no leg and fill within 16 hours of the return: stand down
  // 4. orders
  stopTicks: 2,
  minStopAtr: 0.8,   // a stop tighter than 0.8 x M3 ATR is noise: skip
  minR: 1.0,         // the target (last M30 swing, or the leg's own extreme) must pay at least 1:1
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
    bars, close,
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

// The 3-candle pullback swing rule of the SMC Engine indicator, run candle by candle.
function swingTracker() {
  let cH, cHi = 0, cL, cLi = 0, mode = 1, pbH = 0, pbL = 0, n = 0;
  return {
    push(b) {
      const k = n++;
      if (!k) { cH = b.h; cL = b.l; }
      if (mode === 1) {
        if (b.h > cH) { cH = b.h; cHi = k; pbH = 0; cL = b.l; cLi = k; } else { pbH++; if (b.l < cL) { cL = b.l; cLi = k; } }
        if (pbH >= 3) { mode = -1; pbL = 0; return { type: 'H', i: cHi, price: cH }; }
      } else {
        if (b.l < cL) { cL = b.l; cLi = k; pbL = 0; cH = b.h; cHi = k; } else { pbL++; if (b.h > cH) { cH = b.h; cHi = k; } }
        if (pbL >= 3) { mode = 1; pbH = 0; return { type: 'L', i: cLi, price: cL }; }
      }
      return null;
    },
  };
}

export function createDTR(tick, opts = {}) {
  const R = { ...RULES, ...opts };
  const round = x => Math.round(Math.round(x / tick) * tick * 100) / 100;
  const zones = [];                       // every live M30 zone
  const liquidity = [];                   // M30 swings not yet traded through
  let bodies = 0, prevAtr30 = 0;
  const sw30 = swingTracker(), sw3 = swingTracker(), sw4 = swingTracker();
  const last3 = { H: null, L: null };     // last confirmed M3 swing each way
  let h4 = { bias: 0, high: null, low: null }; // H4 structure: side of the last close through a swing
  let prevClose = null;

  const m30 = series(30, (b, i) => {
    // zones that this close kills or ages out
    for (let k = zones.length - 1; k >= 0; k--) {
      const z = zones[k];
      if ((b.c - z.o) * z.s < 0 || i - z.i > R.maxAge) zones.splice(k, 1);
    }
    const usual = i ? bodies / Math.min(i, 200) : 0, size = body(b);
    if (i >= 50 && size >= R.bodyAtr * prevAtr30 && size >= R.bodyUsual * usual && size >= R.bodyShare * (b.h - b.l)) {
      const s = b.c > b.o ? 1 : -1;
      zones.push({ i, s, t: b.t, o: b.o, h: b.h, l: b.l, c: b.c, size, mid: (b.o + b.c) / 2, far: b.c, uses: 0, arm: null });
    }
    bodies += size; if (i >= 200) bodies -= body(m30.bars[i - 200]);
    prevAtr30 = b.atr;
    const p = sw30.push(b);
    if (p) {
      // a swing already traded through while it was being confirmed is not liquidity
      const since = m30.bars.slice(p.i + 1);
      if (!since.some(x => (p.type === 'H' ? x.h > p.price : x.l < p.price))) liquidity.push({ type: p.type, price: p.price, t: m30.bars[p.i].t });
      if (liquidity.length > 400) liquidity.shift();
    }
  });
  const m3 = series(3, (b, i) => {
    for (const z of zones) if (z.arm) legStep(z, b, i);
    const p = sw3.push(b);
    if (p) last3[p.type] = p;
  });
  const h4s = series(240, b => {
    if (h4.high !== null && b.c > h4.high) { h4.bias = 1; h4.high = null; }
    if (h4.low !== null && b.c < h4.low) { h4.bias = -1; h4.low = null; }
    const p = sw4.push(b);
    if (p) h4[p.type === 'H' ? 'high' : 'low'] = p.price;
  });

  // The leg runs from the furthest wick of the return (origin) to the furthest body since.
  function legStep(z, b, i) {
    const a = z.arm, s = z.s;
    const wick = s > 0 ? b.l : b.h, lo = s > 0 ? Math.min(b.o, b.c) : -Math.max(b.o, b.c), hi = s > 0 ? Math.max(b.o, b.c) : -Math.min(b.o, b.c);
    if (a.origin === null || (wick - a.origin) * s < 0) {
      // a new origin: the old leg is void. The body extreme may belong to the two candles before it.
      const near = m3.bars.slice(Math.max(0, i - 2), i + 1);
      a.origin = wick; a.originT = b.t; a.base = Math.min(...near.map(x => (s > 0 ? Math.min(x.o, x.c) : -Math.max(x.o, x.c))));
      a.end = hi; a.endT = b.t; a.broke = false; a.wick = s > 0 ? b.h : b.l;
      a.swing = last3[s > 0 ? 'H' : 'L']?.price ?? null; // the M3 structure the leg has to break
    } else {
      if (lo < a.base && i - a.originI <= 2) a.base = lo;
      if (hi > a.end) { a.end = hi; a.endT = b.t; }
      if (((s > 0 ? b.h : b.l) - a.wick) * s > 0) a.wick = s > 0 ? b.h : b.l;
    }
    if ((wick - a.origin) * s === 0) a.originI = i;
    if (a.swing !== null && (b.c - a.swing) * s > 0) a.broke = true;
    const size = a.end - a.base;
    a.atr = b.atr;
    if (a.spent !== undefined && (a.origin - a.spent) * s >= 0) return; // no new extreme yet
    a.ready = size >= R.legAtr * b.atr;
    a.level = a.ready ? round(s * (a.base + a.end) / 2) : null;
  }

  // The limit order a ready leg stands for: entry at its 0.50, stop past the origin, target liquidity.
  function order(z) {
    const a = z.arm, s = z.s;
    const sl = round(a.origin - s * R.stopTicks * tick), risk = Math.abs(a.level - sl);
    // candidates: every untouched M30 swing, and the extreme this leg has already made
    let tp = (a.wick - a.level) * s - tick >= R.minR * risk ? { price: a.wick, t: a.endT } : null;
    for (const p of liquidity) {
      if (p.type !== (s > 0 ? 'H' : 'L') || (p.price - a.level) * s - tick < R.minR * risk) continue;
      if (tp === null || (p.price - tp.price) * s < 0) tp = p;
    }
    if (!(risk >= R.minStopAtr * a.atr && tp && (a.level - a.origin) * s > 0)) return null;
    const near = zones.filter(x => x !== z).sort((x, y) => Math.abs(x.mid - z.mid) - Math.abs(y.mid - z.mid)).slice(0, 4);
    return { side: s, entry: a.level, sl, tp: round(tp.price - s * tick), tpT: tp.t, h4: h4.bias === s ? 1 : h4.bias === -s ? -1 : 0,
      zone: { t: z.t, o: z.o, c: z.c, mid: z.mid }, others: near.map(x => ({ t: x.t, o: x.o, c: x.c })), tapT: a.tapT,
      leg: { t0: a.originT, t1: a.endT, o: round(s * a.base), c: round(s * a.end), origin: a.origin, broke: a.broke ? 1 : 0 } };
  }

  return {
    zones, liquidity, m30: m30.bars, m3: m3.bars,
    get h4() { return h4.bias; },
    // zones price has returned to right now, with the order each one stands for (null until a leg is ready)
    watch() { return zones.filter(z => z.arm).map(z => ({ side: z.s, size: z.size, t: z.t, o: z.o, c: z.c, mid: z.mid, tapT: z.arm.tapT,
      leg: z.arm.ready ? { t0: z.arm.originT, t1: z.arm.endT, o: round(z.s * z.arm.base), c: round(z.s * z.arm.end) } : null,
      order: z.arm.ready ? order(z) : null, h4: h4.bias === z.s ? 1 : h4.bias === -z.s ? -1 : 0 })); },
    // Feed one closed 1m candle. Returns the orders that filled on it (usually none).
    push(b) {
      const fills = [];
      // 1. resting limit orders (levels known before this candle)
      for (const z of zones) {
        const a = z.arm, s = z.s;
        if (!a || !a.ready) continue;
        const touched = s > 0 ? b.l <= a.level : b.h >= a.level;
        if (!touched || prevClose === null || (prevClose - a.level) * s <= 0) continue;
        const o = order(z);
        if (o) { fills.push(o); z.uses++; }
        // This leg is spent. The zone stays on watch, but the next order needs a fresh confirmation:
        // a new extreme past this origin and a new leg from it. Or price leaves and returns again.
        if (z.uses >= R.maxUses) z.arm = null;
        else { a.ready = false; a.level = null; a.spent = a.origin; a.spentEnd = a.end; a.tapT = b.t; }
        z.far = b.c;
      }
      // 2. zone state: departure, return, expiry of a return
      for (const z of zones) {
        const s = z.s, edge = s > 0 ? b.l : b.h, ahead = s > 0 ? b.h : b.l;
        if (z.arm) {
          // stand down after too long, or when price leaves the zone again without a new order
          const left = z.arm.spent !== undefined && ahead * s > z.arm.spentEnd; // ran past the spent leg
          if (left || b.t - z.arm.tapT > R.armMinutes * 60) { z.arm = null; z.far = left ? ahead : b.c; }
          continue;
        }
        if (z.uses >= R.maxUses) continue;
        const gone = (z.far - z.mid) * s >= R.leave * z.size;
        if (gone && m30.bars.length - 1 - z.i >= R.settle && (edge - z.mid) * s <= R.tap * z.size && (b.c - z.o) * s > 0) {
          z.arm = { tapT: b.t, origin: null, ready: false, level: null, originI: 0 };
        } else if ((ahead - z.far) * s > 0) z.far = ahead;
      }
      // 3. liquidity that this candle traded through is gone
      for (let k = liquidity.length - 1; k >= 0; k--) {
        const p = liquidity[k];
        if (p.type === 'H' ? b.h > p.price : b.l < p.price) liquidity.splice(k, 1);
      }
      // 4. build the candles this minute belongs to
      m3.add(b); m30.add(b); h4s.add(b);
      prevClose = b.c;
      return fills;
    },
  };
}
