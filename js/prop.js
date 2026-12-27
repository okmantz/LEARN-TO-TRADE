// Prop-firm mode: a persistent practice account with evaluation rules, traded day by day in replay.
// These are generic example rules, not any particular firm's, and the data is practice data.
export const RULESETS = {
  '25k': { name: '25K evaluation', start: 25000, target: 1500, dd: 1000, daily: 500, consistency: .5, winDays: 5, winDayMin: 100, minis: 2 },
  '50k': { name: '50K evaluation', start: 50000, target: 3000, dd: 2000, daily: 1000, consistency: .5, winDays: 5, winDayMin: 150, minis: 5 },
  '100k': { name: '100K evaluation', start: 100000, target: 6000, dd: 3000, daily: 2000, consistency: .5, winDays: 5, winDayMin: 200, minis: 10 },
};
export const rulesOf = p => RULESETS[p.rules] || RULESETS['50k'];
export const newProp = (rules = '50k', past = []) => ({ rules, balance: RULESETS[rules].start, peak: RULESETS[rules].start, pnl: [], violations: [], status: 'active', maxDd: 0, attempts: past });
// end-of-day trailing drawdown that stops trailing at the starting balance
export const floor = p => Math.min(rulesOf(p).start, p.peak - rulesOf(p).dd);
export const buffer = (p, open = 0) => p.balance + open - floor(p);
export const total = p => Math.round((p.balance - rulesOf(p).start) * 100) / 100;
export const bestDay = p => Math.max(0, ...p.pnl);
export const consistency = p => (total(p) > 0 ? bestDay(p) / total(p) : null);
export const winningDays = p => p.pnl.filter(x => x >= rulesOf(p).winDayMin).length;
export const violate = (p, what) => { p.violations.push({ day: p.pnl.length + 1, what }); };
// contracts allowed, counting ten micros as one mini
export const overSize = (p, qty, micro) => qty / (micro ? 10 : 1) > rulesOf(p).minis;
// no new orders in the two minutes around the usual 08:30 and 14:00 releases (a stand-in for a news calendar)
export const inBlackout = minute => [510, 840].some(m => Math.abs(minute - m) <= 2);
// size that risks a tenth of what is left above the floor, so it shrinks as the buffer does
export const bufferSize = (p, stopPoints, pointValue, open = 0) => Math.max(0, Math.floor(buffer(p, open) * .1 / (stopPoints * pointValue)));

export function endDay(p, pnl) {
  if (p.status !== 'active') return p;
  p.balance = Math.round((p.balance + pnl) * 100) / 100; p.pnl.push(Math.round(pnl * 100) / 100);
  const R = rulesOf(p);
  p.maxDd = Math.max(p.maxDd, Math.max(p.peak, p.balance) - p.balance);
  if (p.balance <= floor(p)) p.status = 'failed';
  p.peak = Math.max(p.peak, p.balance);
  const c = consistency(p);
  if (p.status === 'active' && total(p) >= R.target && winningDays(p) >= R.winDays && c !== null && c <= R.consistency) p.status = 'passed';
  return p;
}
export const blockers = p => {
  const R = rulesOf(p), c = consistency(p), out = [];
  if (total(p) < R.target) out.push(`$${Math.round(R.target - total(p))} short of the target`);
  if (winningDays(p) < R.winDays) out.push(`${R.winDays - winningDays(p)} more winning days needed`);
  if (c !== null && c > R.consistency) out.push(`best day is ${Math.round(c * 100)}% of profit (limit ${R.consistency * 100}%)`);
  return out;
};
// finished attempts are kept so the pass rate is over all of them, not just the good one
export function restart(p, rules = p?.rules || '50k') {
  const past = [...(p?.attempts || [])];
  if (p && p.pnl.length) past.push({ rules: p.rules, pass: p.status === 'passed', failed: p.status === 'failed', days: p.pnl.length, maxDd: p.maxDd, violations: p.violations.length, total: total(p), at: Date.now() });
  return newProp(rules, past);
}
