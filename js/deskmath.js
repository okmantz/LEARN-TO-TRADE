// Account arithmetic for the desk. Pure, so Node can test it. The defaults are the numbers for an
// Alpha Futures $50K Qualified account as entered by the owner; every one can be changed on the desk.
export const DEFAULT_RULES = { maxRisk: 300, minTarget: 300, maxTrades: 2, halt: 600, consistency: 40, dayMin: 200, daysNeeded: 5, payoutMin: 200, payoutMax: 1500, payoutShare: 50, split: 90 };
export const POINT = { NQ: 20, MNQ: 2, ES: 50, MES: 5, GC: 100, MGC: 10 };
const r2 = x => Math.round(x * 100) / 100;

export function size({ symbol, entry, stop, target, maxRisk, minTarget }) {
  const point = POINT[symbol], dist = Math.abs(entry - stop);
  if (!point || !(dist > 0)) return null;
  const qty = Math.floor(maxRisk / (dist * point) + 1e-9), risk = r2(qty * dist * point);
  const reward = target > 0 ? r2(qty * Math.abs(target - entry) * point) : null;
  const long = entry > stop, wrong = target > 0 && (long ? target <= entry : target >= entry);
  return { qty, risk, reward, rr: target > 0 ? r2(Math.abs(target - entry) / dist) : null, perContract: r2(dist * point), tooSmall: qty < 1, belowMin: reward !== null && reward < minTarget, wrongSide: !!wrong };
}
// days: net result of each trading day since the last payout
export function payout(days, rules = DEFAULT_RULES) {
  const total = r2(days.reduce((a, x) => a + x, 0)), best = Math.max(0, ...days);
  const share = total > 0 ? r2(best / total * 100) : null;
  const needTotal = best ? r2(best / (rules.consistency / 100)) : 0;
  const winning = days.filter(x => x >= rules.dayMin).length;
  const cap = Math.min(rules.payoutMax, total * rules.payoutShare / 100);
  const ok = total > 0 && winning >= rules.daysNeeded && best <= total * rules.consistency / 100 + 1e-9 && cap >= rules.payoutMin;
  return { total, best, share, moreForConsistency: Math.max(0, r2(needTotal - total)), winning, daysLeft: Math.max(0, rules.daysNeeded - winning), ok,
    request: ok ? r2(cap) : 0, youGet: ok ? r2(cap * rules.split / 100) : 0,
    // the biggest winning day you can add today without that day itself breaking consistency
    maxToday: total > 0 ? r2(total * rules.consistency / (100 - rules.consistency)) : null };
}
export function dayState(log, date, rules = DEFAULT_RULES) {
  const today = log.filter(x => x.date === date), pnl = r2(today.reduce((a, x) => a + (x.pnl || 0), 0));
  const trades = today.length, stop = trades >= rules.maxTrades ? `${rules.maxTrades} trades taken. Done for today.` : pnl <= -rules.halt ? `Down $${-pnl}. Halt: done for today.` : null;
  return { trades, pnl, stop };
}
// how much of the plan a logged trade followed, never how much it made
export const LOG_CHECKS = [['plan', 'It was on the locked card'], ['trigger', 'A closed candle triggered it'], ['size', 'Risk within the limit'], ['stop', 'Stop placed and not widened'], ['exit', 'Exit followed the plan (no early scratch)']];
export const processScore = checks => Math.round(LOG_CHECKS.filter(([id]) => checks[id]).length / LOG_CHECKS.length * 100);
export const STEPS = [['at', 'Price at zone'], ['leg', 'M3 leg left it'], ['touch', 'Back at the 0.50'], ['trigger', 'Candle closed my way']];
export const completeness = z => STEPS.filter(([id]) => z.steps?.[id]).length;
export const zoneDead = (z, close) => (z.side === 'long' ? close < z.o : close > z.o);
export const alertList = zones => zones.filter(z => !z.dead).map(z => `${z.sym}\t${r2((z.o + z.c) / 2)}\t${z.side === 'long' ? 'BUY' : 'SELL'} zone midpoint${z.label ? ` (${z.label})` : ''}`).join('\n');
