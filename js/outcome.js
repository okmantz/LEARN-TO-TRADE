// Plays a drill order forward on 1-minute bars. Conservative: 1 tick slippage on market and stop
// fills, and when one bar touches both stop and target the stop is taken.
export function simulate(m1, cur, o, { tick, endMin = 960, maxBars = 360, fillBars = 60, breakeven = false, minute }) {
  const long = o.side === 'long', dir = long ? 1 : -1, mkt = m1[cur].c;
  const type = Math.abs(o.entry - mkt) <= tick * 2 ? 'market' : (long ? o.entry < mkt : o.entry > mkt) ? 'limit' : 'stop';
  let entry = null, at = cur, stop = o.sl, be = false, mfe = 0, mae = 0;
  if (type === 'market') entry = mkt + dir * tick;
  const risk0 = () => Math.abs(entry - o.sl);
  const done = (i, exit, result) => {
    const r = entry === null ? 0 : Math.round((exit - entry) * dir / risk0() * 100) / 100;
    return { type, entry, exit, at, end: i, result, r, mfe: Math.round(mfe * 10) / 10, mae: Math.round(mae * 10) / 10, be };
  };
  const last = Math.min(m1.length - 1, cur + maxBars);
  for (let i = cur + 1; i <= last; i++) {
    const b = m1[i];
    const over = minute && minute(b.t) >= endMin && minute(m1[i - 1].t) < endMin;
    let fresh = false;
    if (entry === null) {
      const hit = type === 'limit' ? (long ? b.l <= o.entry : b.h >= o.entry) : (long ? b.h >= o.entry : b.l <= o.entry);
      if (hit) { entry = type === 'limit' ? o.entry : (long ? Math.max(b.o, o.entry) : Math.min(b.o, o.entry)) + dir * tick; at = i; fresh = true; }
      else if (i - cur >= fillBars || over) return done(i, null, 'unfilled');
      else continue;
    }
    const risk = risk0();
    if (long ? b.l <= stop : b.h >= stop) {
      mae = Math.max(mae, Math.abs(entry - stop) / risk);
      const gap = fresh ? stop : long ? Math.min(b.o, stop) : Math.max(b.o, stop);
      return done(i, gap - dir * tick, be ? 'breakeven' : 'stop');
    }
    // on the fill bar the order of high and low is unknown, so no target credit
    if (!fresh) {
      mfe = Math.max(mfe, (long ? b.h - entry : entry - b.l) / risk);
      mae = Math.max(mae, (long ? entry - b.l : b.h - entry) / risk);
      if (long ? b.h >= o.tp : b.l <= o.tp) return done(i, o.tp, 'target');
      if (breakeven && !be && (long ? b.h >= (entry + o.tp) / 2 : b.l <= (entry + o.tp) / 2)) { be = true; stop = entry; }
    }
    if (over || i === last) return done(i, b.c - dir * tick, 'time');
  }
  return done(last, entry === null ? null : m1[last].c, entry === null ? 'unfilled' : 'time');
}
