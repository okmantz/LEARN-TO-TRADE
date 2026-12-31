// A live practice order, stepped one 1-minute candle at a time, so it can be managed while it runs.
// Same conservative fills as js/outcome.js: a tick of slippage on market and stop fills, the stop wins
// when one candle touches both, and no target credit on the candle that filled the order.
// No DOM, so Node can test it.
const atLeast = (x, y) => x >= y - 1e-6, atMost = (x, y) => x <= y + 1e-6;

export function placeOrder({ side, entry, sl, tp }, market, tick) {
  const long = side === 'long', dir = long ? 1 : -1;
  const type = Math.abs(entry - market) <= tick * 2 ? 'market' : (long ? entry < market : entry > market) ? 'limit' : 'stop';
  const o = { side, dir, type, tick, asked: entry, entry: null, sl, tp, firstStop: sl, frac: 1, banked: 0, status: 'working', result: null, exit: null, r: null, mfe: 0, mae: 0 };
  if (type === 'market') { o.entry = market + dir * tick; o.status = 'open'; }
  return o;
}

export const riskOf = o => Math.abs((o.entry ?? o.asked) - o.firstStop);
const atR = (o, price) => (price - o.entry) * o.dir / riskOf(o);
// what the whole position is worth at `price`, in R of the first stop, counting anything already banked
export const liveR = (o, price) => (o.status === 'closed' ? o.r : o.entry === null ? 0 : o.banked + o.frac * atR(o, price));

function finish(o, exit, result) {
  o.r = o.entry === null ? null : Math.round((o.banked + o.frac * atR(o, exit)) * 100) / 100;
  o.exit = exit; o.result = result; o.status = 'closed';
  return o;
}

// `over` is true when this candle is the last one of the session.
export function stepOrder(o, b, over = false) {
  if (o.status === 'closed') return o;
  const long = o.side === 'long';
  let fresh = false;
  if (o.status === 'working') {
    const hit = o.type === 'limit' ? (long ? atMost(b.l, o.asked) : atLeast(b.h, o.asked)) : (long ? atLeast(b.h, o.asked) : atMost(b.l, o.asked));
    if (!hit) return over ? finish(o, null, 'unfilled') : o;
    o.entry = o.type === 'limit' ? o.asked : (long ? Math.max(b.o, o.asked) : Math.min(b.o, o.asked)) + o.dir * o.tick;
    o.status = 'open'; fresh = true;
  }
  const risk = riskOf(o);
  if (long ? atMost(b.l, o.sl) : atLeast(b.h, o.sl)) {
    o.mae = Math.max(o.mae, Math.abs(o.entry - o.sl) / risk);
    const gap = fresh ? o.sl : long ? Math.min(b.o, o.sl) : Math.max(b.o, o.sl);
    return finish(o, gap - o.dir * o.tick, (o.sl - o.entry) * o.dir >= -1e-6 ? 'trailed' : 'stop');
  }
  if (!fresh) {
    o.mfe = Math.max(o.mfe, (long ? b.h - o.entry : o.entry - b.l) / risk);
    o.mae = Math.max(o.mae, (long ? o.entry - b.l : b.h - o.entry) / risk);
    if (long ? atLeast(b.h, o.tp) : atMost(b.l, o.tp)) return finish(o, o.tp, 'target');
  }
  return over ? finish(o, b.c - o.dir * o.tick, 'time') : o;
}

// ---- what you can do while it runs ----
// A stop or target must be on the far side of the current price, or it would fill at once.
export function moveStop(o, price, market) {
  if (o.status === 'closed' || (market - price) * o.dir <= 0) return false;
  o.sl = price; if (o.status === 'working') o.firstStop = price;
  return true;
}
export function moveTarget(o, price, market) {
  if (o.status === 'closed' || (price - market) * o.dir <= 0) return false;
  o.tp = price; return true;
}
export function takeHalf(o, market) {
  if (o.status !== 'open' || o.frac < 1) return false;
  o.banked += .5 * atR(o, market - o.dir * o.tick); o.frac = .5;
  return true;
}
export function closeNow(o, market) {
  if (o.status === 'working') return finish(o, null, 'cancelled');
  return o.status === 'open' ? finish(o, market - o.dir * o.tick, 'closed') : o;
}
