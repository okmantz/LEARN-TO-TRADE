// The course's arithmetic, pure so tools/test.mjs can check it.
export const POINT = { ES: 50, NQ: 20, GC: 100, MES: 5, MNQ: 2, MGC: 10 };
export const TICK = { ES: .25, NQ: .25, GC: .1, MES: .25, MNQ: .25, MGC: .1 };
export function size(symbol, stopPoints, riskUsd) {
  const each = Math.abs(stopPoints) * POINT[symbol];
  return { each, contracts: each > 0 && riskUsd > 0 ? Math.floor(riskUsd / each + 1e-9) : 0 };
}
export const halfway = (entry, target) => (entry + target) / 2;
export const lossesSurvived = (maxLoss, risk) => (risk > 0 ? Math.floor(maxLoss / risk) : 0);
// With a consistency rule, the best day may be at most `pct` of all profit.
export const requiredTotal = (target, bestDay, pct) => Math.max(target, pct > 0 ? bestDay / (pct / 100) : target);
export const trailingFloor = (start, peak, maxLoss) => Math.max(start, peak) - maxLoss;
