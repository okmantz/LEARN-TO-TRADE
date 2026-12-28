import { aggregate, bucketKey } from './data.js';
import { smc } from './engine.js';

// Plays a drill order forward on 1-minute bars. Conservative: 1 tick slippage on market and stop
// fills, and when one bar touches both stop and target the stop is taken.
// manage: 'dtr' halfway-to-target BE (textbook) | 'm15' 50% partial at 50% TP + BE after the
// entry swing breaks (beTrigger price) | 'mslsd' BE/trail behind new 5m swings | null leave alone (ORB).
// beOnClose: the BE trigger counts only when a candle CLOSES beyond it (used by the M15 test arm).
// Returns the excursions (mfe, mae, in R) and every management event, so a trade can be redrawn exactly.
export function simulate(m1, cur, o, { tick, endMin = 960, maxBars = 360, fillBars = 60, breakeven = false, minute, manage = null, beTrigger = null, beOnClose = false, slip = tick }) {
  const long = o.side === 'long', dir = long ? 1 : -1, mkt = m1[cur].c;
  // gold ticks in 0.1, which floating point cannot hold exactly: a touch has to count as a touch
  const atLeast = (x, y) => x >= y - 1e-6, atMost = (x, y) => x <= y + 1e-6;
  // a DTR order is always resting: it fills at its own price, never at the market
  const type = !o.resting && Math.abs(o.entry - mkt) <= tick * 2 ? 'market' : (long ? o.entry < mkt : o.entry > mkt) ? 'limit' : 'stop';
  let entry = null, at = cur, stop = o.sl, be = false, mfe = 0, mae = 0, banked = 0, frac = 1, seenSwing = 0;
  const events = []; // [time, 'half' | 'be' | 'trail', price]
  if (type === 'market') entry = mkt + dir * slip;
  const risk0 = () => Math.abs(entry - o.sl);
  const r2 = x => Math.round(x * 100) / 100;
  const done = (i, exit, result) => {
    const r = entry === null ? 0 : r2((banked + frac * (exit - entry) * dir / risk0()));
    return { type, entry, exit, at, end: i, result, r, mfe: r2(mfe), mae: r2(mae), be, partial: banked !== 0, events };
  };
  const moveToEntry = b => { be = true; stop = entry; events.push([b.t, 'be', entry]); };
  const last = Math.min(m1.length - 1, cur + maxBars);
  for (let i = cur + 1; i <= last; i++) {
    const b = m1[i];
    const over = minute && minute(b.t) >= endMin && minute(m1[i - 1].t) < endMin;
    let fresh = false;
    if (entry === null) {
      const hit = type === 'limit' ? (long ? atMost(b.l, o.entry) : atLeast(b.h, o.entry)) : (long ? atLeast(b.h, o.entry) : atMost(b.l, o.entry));
      if (hit) { entry = type === 'limit' ? o.entry : (long ? Math.max(b.o, o.entry) : Math.min(b.o, o.entry)) + dir * slip; at = i; fresh = true; }
      else if (i - cur >= fillBars || over) return done(i, null, 'unfilled');
      else continue;
    }
    const risk = risk0();
    if (long ? atMost(b.l, stop) : atLeast(b.h, stop)) {
      mae = Math.max(mae, Math.abs(entry - stop) / risk);
      const gap = fresh ? stop : long ? Math.min(b.o, stop) : Math.max(b.o, stop);
      return done(i, gap - dir * slip, be ? 'breakeven' : 'stop');
    }
    // on the fill bar the order of high and low is unknown, so no target credit
    if (!fresh) {
      mfe = Math.max(mfe, (long ? b.h - entry : entry - b.l) / risk);
      mae = Math.max(mae, (long ? entry - b.l : b.h - entry) / risk);
      if (long ? atLeast(b.h, o.tp) : atMost(b.l, o.tp)) return done(i, o.tp, 'target');
      const halfway = (entry + o.tp) / 2, reached = long ? atLeast(b.h, halfway) : atMost(b.l, halfway), hadBe = be;
      if (manage === 'm15' && frac === 1 && reached) { banked = .5 * (halfway - entry) * dir / risk; frac = .5; events.push([b.t, 'half', halfway]); }
      if ((breakeven || manage === 'dtr') && !be && reached) moveToEntry(b);
      if (manage === 'm15' && !be && beTrigger != null) {
        const px = beOnClose ? b.c : long ? b.h : b.l;
        if (beOnClose ? (long ? px > beTrigger : px < beTrigger) : (long ? atLeast(px, beTrigger) : atMost(px, beTrigger))) moveToEntry(b);
      }
      // The stop moved to entry during this candle and the candle then closed back through the entry:
      // the order was hit on the way back. (It is not carried to the next open, which would fill worse.)
      if (be && !hadBe && (long ? atMost(b.c, entry) : atLeast(b.c, entry))) return done(i, entry - dir * slip, 'breakeven');
      // real 5-minute candles on the clock: act only when one has just closed
      if (manage === 'mslsd' && bucketKey(b.t + 60, 5) !== bucketKey(b.t, 5)) {
        const fives = aggregate(m1, 5, Math.max(0, cur - 600), i + 1);
        for (const p of smc(fives).swings) {
          const bar = fives[p.i];
          // formed after the entry, on the profit side of the entry
          if (p.type !== (long ? 'L' : 'H') || bar.t <= seenSwing || bar.t <= m1[at].t || !(long ? p.price > entry : p.price < entry)) continue;
          seenSwing = bar.t;
          if (!be) moveToEntry(b);
          else if (long ? p.price > stop : p.price < stop) { stop = p.price; events.push([b.t, 'trail', stop]); }
        }
      }
    }
    if (over || i === last) return done(i, b.c - dir * slip, 'time');
  }
  return done(last, entry === null ? null : m1[last].c, entry === null ? 'unfilled' : 'time');
}

// Test arm 'wick' only: the extreme of the 30 minutes before the entry (not a playbook rule).
export function beTriggerFor(m1, cur, side) {
  const w = m1.slice(Math.max(0, cur - 30), cur + 1);
  return side === 'long' ? Math.max(...w.map(b => b.h)) : Math.min(...w.map(b => b.l));
}
// The confirmed 1m swing the trade entered from, beyond the entry: its close-through moves M15 to BE.
export function entrySwingFor(m1, cur, side) {
  const long = side === 'long', px = m1[cur].c;
  const p = smc(m1.slice(Math.max(0, cur - 600), cur + 1)).swings.filter(x => x.type === (long ? 'H' : 'L') && (long ? x.price > px : x.price < px)).pop();
  return p ? p.price : null;
}
// The one way a model plan is played out. The drill bank, the drills and the tests all use it,
// so a moment stored as a winner is shown as a winner. `beRule` and `slip` exist for the backtest tests.
export function playModel(key, m1, cur, side, plan, tick, minute, { beRule = 'shipped', slip = tick } = {}) {
  // M15 playbook: stop to entry after the structural swing entered from BREAKS, and a break is a
  // completed close beyond it. The old shipped rule (wick touch of the prior 30 minutes' extreme)
  // is in no source and manufactured flat breakeven exits; it survives only as test arm 'wick'.
  const beTrigger = key !== 'm15' || beRule === 'none' ? null : beRule === 'wick' ? beTriggerFor(m1, cur, side) : entrySwingFor(m1, cur, side);
  return simulate(m1, cur, { side, entry: plan.entry, sl: plan.sl, tp: plan.tp, resting: key === 'dtr' }, { tick, minute, slip, fillBars: key === 'dtr' ? 960 : 60, maxBars: key === 'dtr' ? 1380 : 480, breakeven: key === 'dtr', manage: ['dtr', 'm15', 'mslsd'].includes(key) ? key : null, beTrigger, beOnClose: beRule !== 'wick' });
}
