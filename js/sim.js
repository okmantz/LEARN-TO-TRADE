// Order execution on 1-minute bars. Conservative fills: 1 tick slippage on market and stop fills,
// limits fill at price or better, and if a bar touches both stop and target the stop is taken first.
export class Sim {
  constructor({ tick, onClose, costs = true }) { this.tick = costs ? tick : 0; this.costs = costs; this.onClose = onClose; this.pos = null; this.orders = []; this.realized = 0; this.seq = 0; }
  pnl(side, entry, exit, qty, spec) { return (exit - entry) * (side === 'long' ? 1 : -1) * spec.point * qty; }
  open(price) { return this.pos ? this.pnl(this.pos.side, this.pos.avg, price, this.pos.qty, this.pos.spec) : 0; }
  place(o, bar) {
    const order = { id: ++this.seq, ...o };
    if (order.type === 'market') { this.fill(order, bar.c + (order.side === 'long' ? 1 : -1) * this.tick, bar.t); return order; }
    this.orders.push(order); return order;
  }
  cancel(id) { this.orders = this.orders.filter(o => o.id !== id); }
  fill(o, price, t) {
    const p = this.pos;
    if (p && p.side !== o.side) {
      const q = Math.min(o.qty, p.qty);
      this.close(q, price, t, 'manual');
      if (o.qty > q) this.fill({ ...o, qty: o.qty - q }, price, t);
      return;
    }
    if (p) {
      if (p.spec.code !== o.spec.code) return 'mixed';
      p.avg = (p.avg * p.qty + price * o.qty) / (p.qty + o.qty); p.qty += o.qty; p.maxQty = Math.max(p.maxQty, p.qty);
      if (o.sl != null) p.sl = o.sl; if (o.tp != null) p.tp = o.tp;
    } else {
      this.pos = { side: o.side, qty: o.qty, maxQty: o.qty, avg: price, entry: price, spec: o.spec, sl: o.sl ?? null, tp: o.tp ?? null, initSl: o.sl ?? null, initTp: o.tp ?? null, t, meta: o.meta || {}, banked: 0, fees: 0, exitSum: 0, exitQty: 0, beAt: null };
    }
    this.pos.fees += this.costs ? o.spec.fee * o.qty : 0;
  }
  close(qty, price, t, reason) {
    const p = this.pos; if (!p) return;
    const q = Math.min(qty, p.qty), gross = this.pnl(p.side, p.avg, price, q, p.spec);
    p.banked += gross; p.fees += this.costs ? p.spec.fee * q : 0; p.exitSum += price * q; p.exitQty += q; p.qty -= q;
    if (p.qty > 0) return;
    this.pos = null;
    const net = p.banked - p.fees, risk = p.initSl == null ? null : Math.abs(p.entry - p.initSl) * p.spec.point * p.maxQty;
    this.realized += net;
    this.onClose?.({ side: p.side, qty: p.maxQty, code: p.spec.code, entry: p.avg, exit: p.exitSum / p.exitQty, sl: p.initSl, tp: p.initTp, t: p.t, tExit: t, net: Math.round(net * 100) / 100, risk, r: risk ? Math.round(net / risk * 100) / 100 : null, reason, meta: p.meta });
  }
  marketPrice(bar, closingSide) { return bar.c - (closingSide === 'long' ? 1 : -1) * this.tick; }
  flatten(bar, reason = 'manual') { if (this.pos) this.close(this.pos.qty, this.marketPrice(bar, this.pos.side), bar.t, reason); this.orders = []; }
  // Process one newly revealed 1m bar.
  onBar(b) {
    for (const o of [...this.orders]) {
      const long = o.side === 'long'; let price = null;
      if (o.type === 'limit') { if (long ? b.l <= o.price : b.h >= o.price) price = long ? Math.min(b.o, o.price) : Math.max(b.o, o.price); }
      else if (long ? b.h >= o.price : b.l <= o.price) price = (long ? Math.max(b.o, o.price) : Math.min(b.o, o.price)) + (long ? 1 : -1) * this.tick;
      if (price === null) continue;
      this.cancel(o.id);
      const fresh = !this.pos;
      this.fill(o, price, b.t);
      if (fresh && this.pos) this.pos.fresh = true;
    }
    const p = this.pos; if (!p) return;
    const long = p.side === 'long', fresh = p.fresh; p.fresh = false;
    if (p.sl != null && (long ? b.l <= p.sl : b.h >= p.sl)) {
      const at = fresh ? p.sl : long ? Math.min(b.o, p.sl) : Math.max(b.o, p.sl);
      this.close(p.qty, at - (long ? 1 : -1) * this.tick, b.t, p.beAt === p.sl ? 'breakeven' : 'stop');
    } else if (!fresh && p.tp != null && (long ? b.h >= p.tp : b.l <= p.tp)) {
      this.close(p.qty, long ? Math.max(b.o, p.tp) : Math.min(b.o, p.tp), b.t, 'target');
    }
  }
}
// Prop evaluation: profit target with end-of-day trailing drawdown.
export const EVAL = { start: 50000, target: 3000, dd: 2000 };
export const newEval = () => ({ balance: EVAL.start, peak: EVAL.start, days: 0, best: 0, status: 'active' });
export const evalFloor = e => Math.min(EVAL.start, e.peak - EVAL.dd);
export function evalDay(e, dayPnl) {
  e.balance = Math.round((e.balance + dayPnl) * 100) / 100; e.days++; e.best = Math.max(e.best, dayPnl);
  if (e.balance <= evalFloor(e)) e.status = 'failed';
  e.peak = Math.max(e.peak, e.balance);
  if (e.status === 'active' && e.balance >= EVAL.start + EVAL.target) e.status = 'passed';
  return e;
}
