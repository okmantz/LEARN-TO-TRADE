// Plays a drill order forward on 1-minute bars. Conservative: 1 tick slippage on market and stop
// fills, and when one bar touches both stop and target the stop is taken.
// manage: 'dtr' halfway-to-target BE (textbook) | 'm15' 50% partial at 50% TP + BE after the
// entry swing breaks (beTrigger price) | 'mslsd' BE/trail behind new 5m swings | null leave alone (ORB).
export function simulate(m1, cur, o, { tick, endMin = 960, maxBars = 360, fillBars = 60, breakeven = false, minute, manage = null, beTrigger = null, slip = tick }) {
  const long = o.side === 'long', dir = long ? 1 : -1, mkt = m1[cur].c;
  // gold ticks in 0.1, which floating point cannot hold exactly: a touch has to count as a touch
  const atLeast = (x, y) => x >= y - 1e-6, atMost = (x, y) => x <= y + 1e-6;
  const type = Math.abs(o.entry - mkt) <= tick * 2 ? 'market' : (long ? o.entry < mkt : o.entry > mkt) ? 'limit' : 'stop';
  let entry = null, at = cur, stop = o.sl, be = false, mfe = 0, mae = 0, banked = 0, frac = 1, swingsSeen = 0, lastSwing = null;
  if (type === 'market') entry = mkt + dir * slip;
  const risk0 = () => Math.abs(entry - o.sl);
  const done = (i, exit, result) => {
    const r = entry === null ? 0 : Math.round((banked + frac * (exit - entry) * dir / risk0()) * 100) / 100;
    return { type, entry, exit, at, end: i, result, r, mfe: Math.round(mfe * 10) / 10, mae: Math.round(mae * 10) / 10, be, partial: banked !== 0 };
  };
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
      const halfway = (entry + o.tp) / 2, reached = long ? atLeast(b.h, halfway) : atMost(b.l, halfway);
      if (manage === 'm15' && frac === 1 && reached) { banked = .5 * (halfway - entry) * dir / risk; frac = .5; }
      if ((breakeven || manage === 'dtr') && !be && reached) { be = true; stop = entry; }
      if (manage === 'm15' && !be && beTrigger != null && (long ? atLeast(b.h, beTrigger) : atMost(b.l, beTrigger))) { be = true; stop = entry; }
      if (manage === 'mslsd' && i - at >= 10 && i % 5 === 4) {
        // a new confirmed 5m swing in favor: 1st noted, 2nd -> breakeven, later -> trail behind it
        const w = m1.slice(i - 9, i + 1), mid = w.slice(0, 5), right = w.slice(5);
        const piv = long ? Math.min(...mid.map(x => x.l)) : Math.max(...mid.map(x => x.h));
        const confirmed = long ? Math.min(...right.map(x => x.l)) > piv && piv > entry - risk : Math.max(...right.map(x => x.h)) < piv && piv < entry + risk;
        if (confirmed && piv !== lastSwing && (long ? piv > (lastSwing ?? -Infinity) : piv < (lastSwing ?? Infinity))) {
          lastSwing = piv; swingsSeen++;
          if (swingsSeen === 2) { be = true; stop = entry; }
          else if (swingsSeen > 2 && (long ? piv > stop : piv < stop)) stop = piv;
        }
      }
    }
    if (over || i === last) return done(i, b.c - dir * slip, 'time');
  }
  return done(last, entry === null ? null : m1[last].c, entry === null ? 'unfilled' : 'time');
}

// The swing whose break moves an M15 stop to entry: the extreme of the 30 minutes before the entry.
export function beTriggerFor(m1, cur, side) {
  const w = m1.slice(Math.max(0, cur - 30), cur + 1);
  return side === 'long' ? Math.max(...w.map(b => b.h)) : Math.min(...w.map(b => b.l));
}
// The one way a model plan is played out. The drill bank, the drills and the tests all use it,
// so a moment stored as a winner is shown as a winner.
export function playModel(key, m1, cur, side, plan, tick, minute) {
  return simulate(m1, cur, { side, entry: plan.entry, sl: plan.sl, tp: plan.tp }, { tick, minute, maxBars: 480, breakeven: key === 'dtr', manage: ['dtr', 'm15', 'mslsd'].includes(key) ? key : null, beTrigger: key === 'm15' ? beTriggerFor(m1, cur, side) : null });
}
