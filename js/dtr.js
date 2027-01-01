// DTR as Owen trades it: a big M30 candle leaves its body midpoint behind, price returns to it, M3
// displaces away, a fib is drawn body to body over that leg and price is WATCHED at the 0.50. Entry is a
// decision made on a completed M3 candle that shows the level holding, never a blind resting limit. Stop
// beyond that confirmation candle's body (DTR Full Course 6.3 and 7.1), target the nearest untaken M30 swing (opposing liquidity), stop to entry
// halfway. The machine can still rest a limit (confirm: false) for the old test arm. The zone candle's own
// direction is the side; the macro read is the trader's and is recorded, never used to drop a trade.
// The leg is only ever read from closed candles. No sweep, CHoCH, order block or gap is used as a gate.
// One streaming machine used by the backtest, the trade pages and the drills, fed one closed 1-minute
// candle at a time, so nothing ahead of "now" can be read.
import { bucketKey } from './data.js';

export const RULES = {
  // Version 6 (execution), on the version 5 geometry checked against Owen's 15 hand-marked NQ trades (export of 28 December 2026).
  // The handbooks give no numbers: every number here is the app's own.
  // 1. which M30 candles are zones
  bodyUsual: 1.6,    // body at least 1.6 x the average body of the previous 200 M30 candles (about 4 days)
  bodyShare: 0.45,   // and at least this share of the candle's own range
  maxAge: 240,       // a zone stays live this many M30 candles (about 5 trading days)
  maxUses: 2,        // trades taken from one zone
  // 2. the return
  settle: 1,         // at least 1 M30 candle must have closed after the zone candle
  tap: 0.1,          // "at the midpoint" = within a tenth of a body of it, or through it
  away: 1.5,         // another return needs price 1.5 bodies away first (or a stop-out)
  armHours: 16,      // a return with no order lapses after this long
  // 3. the M3 displacement
  legAtr: 1.5,       // body to body, at least 1.5 x M3 ATR
  clean: 0.6,        // net progress at least this share of the bodies inside it (overlap = not displacement)
  done: 3,           // the leg is finished once this many M3 candles fail to make a new extreme
  stretch: 2.5,      // a leg that ends more than 2.5 zone bodies from the midpoint has left the zone
  // 4. orders
  stopTicks: 2,      // buffer past the wick the leg started from
  minStopAtr: 0.5,   // a stop closer than 0.5 x M3 ATR is inside the noise: no trade (app number)
  orderLife: 60,     // an unfilled limit is pulled after 60 M3 candles (3 hours)
  target: 'liquidity', // nearest untaken M30 swing, or no trade ('r' = a fixed multiple, the old test arm)
  targetR: 2,        // used only with target: 'r'
  minTargetR: 0.8,   // opposing liquidity closer than this is right in front of price: pass (app number)
  // Execution. The app teaches discretion: a completed M3 candle must show the 0.50 holding.
  confirm: true,     // false: rest a limit at the 0.50 (the old rule, kept as a test arm)
  stopAt: 'course',  // 'course': past the confirmation candle's body (its wick if skinny-bodied with a long wick)
                     // 'leg': past the wick the leg started from (the handbook-era marked trades)
  skinny: 0.35,      // body at most this share of the range, with a wick at least half of it: use the wick (app numbers)
  chase: 0.3,        // a rejection closing more than this share of the leg past the 0.50 is chasing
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
// The textbook names three phases: active delivery, retracement, potential resumption. A small candle in
// the trade's direction that stays inside a larger counter candle is none of them yet: 'unclear'.
export function h4Phase(bars, s) {
  if (bars.length < 2) return 'unclear';
  const c = bars[bars.length - 1], p = bars[bars.length - 2];
  if ((c.c - c.o) * s > 0 && (p.c - p.o) * s < 0 && (c.c - p.o) * s >= 0) return 'resuming'; // supporting engulfing candle
  const extreme = s > 0 ? p.h : p.l;
  if ((c.c - c.o) * s > 0 && (c.c - p.c) * s > 0 && ((p.c - p.o) * s > 0 || (c.c - extreme) * s > 0)) return 'delivering';
  if ((c.c - c.o) * s < 0 && (c.c - p.c) * s < 0) return 'retracing';
  return 'unclear';
}

// Is this M30 candle big enough to carry a zone? One definition for the machine and the chart.
export function bigCandle(R, b, i, usual) {
  const size = body(b);
  const wick = Math.max(b.h - Math.max(b.o, b.c), Math.min(b.o, b.c) - b.l);
  return i >= 50 && size >= R.bodyUsual * usual && size >= R.bodyShare * (b.h - b.l) && wick <= size;
}

// Every M30 zone on a 1m series with when it stopped being valid, for drawing. { t, end, o, c, mid, s }
export function zoneHistory(m1) {
  const out = [], live = [];
  let bodies = 0;
  const m30 = series(30, (b, i) => {
    for (let k = live.length - 1; k >= 0; k--) {
      const z = live[k];
      if ((b.c - z.o) * z.s < 0 || i - z.i > RULES.maxAge) { z.end = b.t + 1800; live.splice(k, 1); }
    }
    if (bigCandle(RULES, b, i, i ? bodies / Math.min(i, 200) : 0)) {
      const z = { i, s: b.c > b.o ? 1 : -1, t: b.t, end: null, o: b.o, c: b.c, mid: (b.o + b.c) / 2 };
      out.push(z); live.push(z);
    }
    bodies += body(b); if (i >= 200) bodies -= body(m30.bars[i - 200]);
  });
  for (const b of m1) m30.add(b);
  return out;
}

export function createDTR(tick, opts = {}) {
  const R = { ...RULES, ...opts };
  const round = x => Math.round(Math.round(x / tick) * tick * 100) / 100;
  const zones = [];                       // every live M30 zone
  let liquidity = [];                     // M3 and M30 turning points not yet traded through
  let bodies = 0, prevAtr30 = 0, fresh = [], done = [], macroBias = 0;
  const dayCloses = [];

  const addPivots = (bars, i, n, src) => { for (const p of pivots(bars, i, n)) liquidity.push({ ...p, src, i }); };

  const m30 = series(30, (b, i) => {
    for (let k = zones.length - 1; k >= 0; k--) {
      const z = zones[k];
      if ((b.c - z.o) * z.s < 0 || i - z.i > R.maxAge) zones.splice(k, 1);
    }
    const size = body(b), usual = i ? bodies / Math.min(i, 200) : 0;
    if (bigCandle(R, b, i, i ? bodies / Math.min(i, 200) : 0)) {
      const s = b.c > b.o ? 1 : -1;
      zones.push({ i, s, t: b.t, o: b.o, h: b.h, l: b.l, c: b.c, size, usual, atr: prevAtr30, mid: (b.o + b.c) / 2, uses: 0, arm: null, ready: true, held: null });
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
      // a new origin: the old leg and any order on it are void. A candle that moved against the trade
      // gives the leg its starting body only; its open is not progress.
      const up = b.c * s > b.o * s;
      Object.assign(a, { origin: low, originI: i, originT: b.t, base: lo, baseI: i, end: up ? hi : lo, endI: i, endT: b.t, top: high, stall: 0, ready: false, frozen: false, level: null, pending: null, touched: false });
    } else {
      if (!a.frozen) {
        if (lo < a.base) Object.assign(a, { base: lo, baseI: i });
        if (hi > a.end) Object.assign(a, { end: hi, endI: i, endT: b.t });
      }
      if (high > a.top) { a.top = high; a.stall = 0; } else a.stall++;
    }
    const size = a.end - a.base;
    // a leg that has traveled far past the zone before finishing is a move that left, not a launch
    if (!a.frozen && !a.pending && (a.end - z.mid * s) > R.stretch * z.size) { disarm(z); return; }
    const first = m3.bars[a.baseI], from = a.baseI + ((first.c - first.o) * s > 0 ? 0 : 1);
    const travel = m3.bars.slice(from, a.endI + 1).reduce((t, x) => t + body(x), 0);
    a.cleanV = travel ? size / travel : 0;
    if (!a.ready && size > 0 && size >= R.legAtr * b.atr && size >= R.clean * travel) a.ready = true;
    a.level = a.ready ? (a.base + a.end) / 2 : null;
    if (a.ready && a.stall >= R.done) a.frozen = true;
    if (R.confirm) { confirmStep(z, b, i, low); return; }
    if (a.spent !== undefined && a.origin >= a.spent) { a.pending = null; return; } // one order per leg
    if (a.pending && i - a.pending.i > R.orderLife) { a.pending = null; a.spent = a.origin; return; }
    // the order rests as soon as the leg qualifies (and moves if it extends), while price is still above the 0.50
    if (!a.ready || b.c * s <= a.level) return;
    const o = order(z, b, i);
    if (!o) { a.pending = null; return; }
    if (a.pending && a.pending.entry === o.entry && a.pending.sl === o.sl) return;
    o.i = a.pending ? a.pending.i : i; // the clock runs from the first order on this leg
    a.pending = o;
    fresh.push(o);
  }

  // Confirmed execution: the retrace must reach the 0.50 and a completed candle must close back with the trade.
  // Closing past the 0.50 first and reclaiming it later is allowed; closing past the leg's start is not.
  function confirmStep(z, b, i, low) {
    const a = z.arm, s = z.s;
    if (!a.ready || (a.spent !== undefined && a.origin >= a.spent)) return;
    if (a.endI === i) { a.touched = false; return; } // the leg is still extending: nothing to retrace yet
    if (b.c * s < a.base) { a.spent = a.origin; return; }
    if (low <= a.level) a.touched = true;
    if (!a.touched || (b.c - b.o) * s <= 0 || b.c * s < a.level) return;
    if (b.c * s - a.level > R.chase * (a.end - a.base)) { a.spent = a.origin; return; }
    const e = b.c * s;
    let from = a.origin;
    if (R.stopAt === 'course') {
      const foot = Math.min(b.o * s, b.c * s), range = b.h - b.l;
      from = body(b) <= R.skinny * range && foot - low >= range / 2 ? low : foot;
    }
    const sl = from - R.stopTicks * tick;
    if (e - sl < R.minStopAtr * a.atr) return;
    const o = describe(z, b, i, e, sl, 'confirmed');
    if (!o) { a.spent = a.origin; return; }
    done.push({ z, o });
  }

  // Forget the current return. The next one needs price well away from the midpoint first.
  function disarm(z) { z.arm = null; z.ready = false; }

  const legOf = (z, a) => ({ t0: a.originT, t1: a.endT, o: round(z.s * a.base), c: round(z.s * a.end), origin: round(z.s * a.origin) });
  const stopFor = a => a.origin - R.stopTicks * tick;

  // Limit at the 0.50, stop just past the wick the leg started from, target a multiple of that risk.
  function order(z, b, i) {
    const a = z.arm, e = a.level, sl = stopFor(a);
    return e - sl > 0 && e - sl >= R.minStopAtr * a.atr ? describe(z, b, i, e, sl, 'limit') : null;
  }

  // Entry and stop arrive in "trade direction is up" numbers (price x s); everything returned is a real price.
  function describe(z, b, i, up, stop, style) {
    const a = z.arm, s = z.s, phase = h4Phase(h4s.bars, s);
    const e = round(s * up) * s, sl = round(s * stop) * s, risk = e - sl;
    const swing = nextSwing(s, e);
    // the course rule: the next opposing liquidity is the target. None visible, or right in front: no trade.
    const useSwing = R.target === 'liquidity' && style === 'confirmed';
    if (useSwing && (swing === null || swing - tick - e < R.minTargetR * risk)) return null;
    // one tick in front of the pool, so the order is filled before the level is run
    const tp = round(s * (useSwing ? swing - tick : e + R.targetR * risk)) * s;
    const near = zones.filter(x => x !== z).sort((x, y) => Math.abs(x.mid - z.mid) - Math.abs(y.mid - z.mid)).slice(0, 4);
    const macro = macroBias === s ? 1 : macroBias === -s ? -1 : 0;
    const first = nextSwing(s, e);
    return { side: s, entry: round(s * e), sl: round(s * sl), tp: round(s * tp), tpT: a.endT, tpWhat: useSwing ? 'nearest untaken M30 swing' : `${R.targetR}R`, style, phase, macro, i, placed: b.t,
      h4: phase === 'delivering' || phase === 'resuming' ? 1 : -1,
      // what was true when the order was placed, used to grade it
      facts: { use: z.uses, ageH: Math.round((b.t - z.t) / 3600), roomR: first === null ? 99 : Math.round((first - e) / risk * 100) / 100, bodyUsual: Math.round(z.size / z.usual * 100) / 100, legAtr: Math.round((a.end - a.base) / a.atr * 100) / 100,
        clean: Math.round(a.cleanV * 100) / 100, share: Math.round(z.size / (z.h - z.l || z.size) * 100) / 100, stopAtr: Math.round((up - stop) / a.atr * 100) / 100, chase: Math.round((up - (a.base + a.end) / 2) / (a.end - a.base) * 100) / 100 },
      zone: { t: z.t, o: z.o, c: z.c, mid: z.mid }, others: near.map(x => ({ t: x.t, o: x.o, c: x.c })), tapT: a.tapT, leg: legOf(z, a) };
  }

  // The nearest untaken M30 swing beyond the entry: how much room the trade has before older orders.
  function nextSwing(s, entry, atLeast = 0) {
    let best = null;
    for (const p of liquidity) {
      if (p.src !== 'M30' || p.type !== (s > 0 ? 'H' : 'L')) continue;
      if (p.price * s > entry && p.price * s - entry >= atLeast && (best === null || p.price * s < best)) best = p.price * s;
    }
    return best;
  }

  // Resting limits against one new 1m candle: filled, missed (target reached first) or still waiting.
  // A filled trade is watched until it ends, because a stop-out frees the zone for one more try.
  function fillOrders(b) {
    const out = [];
    for (const z of zones) {
      const s = z.s, h = z.held;
      if (h) {
        // stopped out (at the stop, or back at entry after halfway): the zone may be tried again at once
        if (s > 0 ? b.l <= h.stop : b.h >= h.stop) { z.held = null; z.ready = true; }
        else if (s > 0 ? b.h >= h.tp : b.l <= h.tp) z.held = null;
        else if (s > 0 ? b.h >= h.half : b.l <= h.half) h.stop = h.entry;
      }
      const a = z.arm, o = a?.pending;
      if (!o) continue;
      const touched = s > 0 ? b.l <= o.entry : b.h >= o.entry, ran = s > 0 ? b.h >= o.tp : b.l <= o.tp;
      if (!touched && !ran) continue;
      a.pending = null; a.spent = a.origin;
      if (!touched) continue; // left without us: do not chase
      out.push({ ...o, fill: b.t });
      z.uses++;
      disarm(z);
      if (z.uses < R.maxUses) z.held = { entry: o.entry, stop: o.sl, tp: o.tp, half: (o.entry + o.tp) / 2 };
    }
    return out;
  }

  return {
    zones, m30: m30.bars, m3: m3.bars,
    get liquidity() { return liquidity; },
    get macro() { return macroBias; },
    // R from an entry to the nearest untaken M30 swing beyond it (99 when there is none).
    roomR(side, entry, risk) { const x = nextSwing(side, entry * side); return x === null ? 99 : Math.round((x - entry * side) / risk * 100) / 100; },
    // Zones price has returned to right now. `order` is set only on the candle whose close confirmed it;
    // `preview` says what a resting reference at the 0.50 would look like before then.
    watch() {
      const out = [...fresh.filter(o => zones.some(z => z.arm?.pending === o)), ...done.map(d => d.o)].map(o => ({ side: o.side, size: Math.abs(o.zone.c - o.zone.o), ...o.zone, tapT: o.tapT, phase: o.phase, macro: o.macro, h4: o.h4, leg: o.leg, touched: true, room: true, order: o }));
      for (const z of zones) {
        const a = z.arm, s = z.s;
        if (!a || out.some(x => x.t === z.t && x.side === s)) continue;
        const phase = h4Phase(h4s.bars, s), ready = a.ready && a.origin !== null;
        const room = ready && a.level - stopFor(a) >= R.minStopAtr * a.atr;
        const macro = macroBias === s ? 1 : macroBias === -s ? -1 : 0;
        out.push({ side: s, size: z.size, t: z.t, o: z.o, c: z.c, mid: z.mid, tapT: a.tapT, phase, macro, h4: macro >= 0 && (phase === 'delivering' || phase === 'resuming') ? 1 : -1,
          leg: ready ? legOf(z, a) : null, touched: R.confirm ? !!a.touched : !!a.pending, room, spent: a.spent !== undefined && a.origin >= a.spent, order: a.pending || null });
      }
      return out;
    },
    // Feed one closed 1m candle. Returns the limit orders it filled (usually none).
    push(b) {
      fresh = []; done = [];
      const fills = fillOrders(b);
      // 1. build the higher candles first, then M3, which reads them
      m30.add(b); h4s.add(b); daily.add(b);
      // 2. liquidity this minute traded through is gone
      liquidity = liquidity.filter(p => (p.type === 'H' ? b.h <= p.price : b.l >= p.price) || p.t >= b.t - 60);
      m3.add(b);
      // 3. zone state: the return to the midpoint, and leaving again
      for (const z of zones) {
        const s = z.s, edge = s > 0 ? b.l : b.h, ahead = s > 0 ? b.h : b.l;
        if (z.arm) {
          const a = z.arm;
          if (!a.pending && !(R.confirm && a.ready && b.t - a.tapT <= R.armHours * 3600) && ((ahead - z.mid) * s > R.away * z.size || b.t - a.tapT > R.armHours * 3600)) disarm(z);
          else continue;
        }
        if (z.uses >= R.maxUses || z.held) continue;
        if (!z.ready) { if ((ahead - z.mid) * s >= R.away * z.size) z.ready = true; continue; }
        if (m30.bars.length - 1 - z.i >= R.settle && (edge - z.mid) * s <= R.tap * z.size && (ahead - z.mid) * s >= -R.tap * z.size && (b.c - z.o) * s > 0)
          z.arm = { tapT: b.t, origin: null, ready: false, level: null, originI: 0, pending: null };
      }
      // confirmed entries go in at the market on the candle after the rejection close
      for (const { z, o } of done) {
        fills.push({ ...o, fill: b.t, market: true });
        z.uses++; disarm(z);
        if (z.uses < R.maxUses) z.held = { entry: o.entry, stop: o.sl, tp: o.tp, half: (o.entry + o.tp) / 2 };
      }
      return fills;
    },
  };
}
