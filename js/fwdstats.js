// The forward tests' arithmetic and their verdict rules, exactly as written in docs/preregistration.md.
// No screen code here, so tools/test.mjs can check it.
import { SYMBOLS } from './data.js';

export const A_GRADES = ['A+', 'A'], B_GRADES = ['B+', 'B'];
export const ORB_RULES = { decide: 40, full: 100, minAvg: .05, maxDd: 12 };
const r2 = x => Math.round(x * 100) / 100, mean = a => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);

// prices must be on the right sides of each other before anything can be logged
export const planError = ({ side, entry, stop, target }) => {
  const d = side === 'long' ? 1 : -1;
  if (![entry, stop, target].every(Number.isFinite)) return 'Fill in entry, stop and target.';
  if ((entry - stop) * d <= 0) return `The stop must be ${side === 'long' ? 'below' : 'above'} the entry.`;
  if ((target - entry) * d <= 0) return `The target must be ${side === 'long' ? 'above' : 'below'} the entry.`;
  return '';
};
// R at the price it came out, against the stop that was logged before the outcome
export const exitR = (e, exit) => r2((exit - e.entry) * (e.side === 'long' ? 1 : -1) / Math.abs(e.entry - e.stop));

export const resolved = log => log.filter(e => !e.void && e.outcome);
export function group(list) { const R = list.map(e => e.outcome.r); return { n: R.length, avgR: r2(mean(R)), total: r2(R.reduce((a, b) => a + b, 0)), wins: R.filter(x => x > 0).length }; }
export function gradeReport(log) {
  const done = resolved(log), a = group(done.filter(e => A_GRADES.includes(e.grade))), b = group(done.filter(e => B_GRADES.includes(e.grade)));
  const ready = done.length >= 50 && a.n >= 10 && b.n >= 10;
  return { done: done.length, a, b, taken: group(done.filter(e => e.taken)), skipped: group(done.filter(e => !e.taken)), ready,
    verdict: !ready ? null : mean(done.filter(e => A_GRADES.includes(e.grade)).map(e => e.outcome.r)) > mean(done.filter(e => B_GRADES.includes(e.grade)).map(e => e.outcome.r)) ? 'informative' : 'noise' };
}

// whole contracts that fit inside the locked dollar risk
export function contracts(lock, entry, stop) {
  const spec = SYMBOLS[lock.sym][lock.size], per = Math.abs(entry - stop) * spec.point;
  return per > 0 ? Math.floor(lock.risk / per + 1e-9) : 0;
}
// result of a finished ORB trade, after commissions on both sides of every contract
export function orbResult(lock, t, exit) {
  const spec = SYMBOLS[lock.sym][lock.size], dir = t.side === 'long' ? 1 : -1;
  const usd = ((exit - t.entry) * dir * spec.point - 2 * spec.fee) * t.qty;
  return { usd: r2(usd), r: Math.round(usd / (Math.abs(t.entry - t.stop) * spec.point * t.qty) * 1000) / 1000 };
}
export function orbReport(trades) {
  const done = trades.filter(t => !t.void && t.outcome);
  let r = 0, peak = 0, dd = 0, maxDd = 0, usd = 0, stopped = 0, decided = null;
  done.forEach((t, i) => {
    r += t.outcome.r; usd += t.outcome.usd; peak = Math.max(peak, r); dd = peak - r; maxDd = Math.max(maxDd, dd);
    if (!stopped && dd > ORB_RULES.maxDd) stopped = i + 1;
    if (i + 1 === ORB_RULES.decide) decided = r / ORB_RULES.decide >= ORB_RULES.minAvg ? 'continue' : 'end';
  });
  const n = done.length, avgR = n ? r / n : 0;
  const status = stopped && (!decided || decided === 'continue') ? 'drawdown' : decided === 'end' ? 'end' : n >= ORB_RULES.full ? 'complete' : decided === 'continue' ? 'continue' : 'running';
  return { n, avgR: Math.round(avgR * 1000) / 1000, total: r2(r), usd: r2(usd), dd: r2(dd), maxDd: r2(maxDd), status };
}
