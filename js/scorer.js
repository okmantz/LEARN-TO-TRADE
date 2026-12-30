// Learns which candidates YOU take, from your labels: plain logistic regression on the geometry that
// was visible at decision time. Used to pick the most informative next cards once there is enough to
// learn from, and by tools/train.mjs. It predicts your choice, not profit.
export const MIN_LABELS = 600; // below this the queue samples by stratum only
export const NAMES = ['zoneBody', 'zoneShare', 'legAtr', 'legClean', 'stopAtr', 'chase', 'zoneUses', 'zoneAge', 'roomR', 'h4', 'macro', 'rr', 'session'];
export function features(c) {
  const [bu, share, leg, clean, stop, chase, use, age, room, h4, macro, min] = c.f;
  const rr = Math.abs(c.tp - c.e) / (Math.abs(c.e - c.sl) || 1);
  return [bu, share, leg, clean, stop, chase, use, Math.log1p(age), room, h4, macro, rr, min >= 570 && min < 900 ? 1 : 0];
}
const sig = z => 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, z))));
export function fit(rows, ys, { l2 = 1, iters = 400, rate = .3 } = {}) {
  const n = rows.length, p = rows[0].length;
  const mean = Array.from({ length: p }, (_, j) => rows.reduce((a, r) => a + r[j], 0) / n);
  const sd = mean.map((m, j) => Math.sqrt(rows.reduce((a, r) => a + (r[j] - m) ** 2, 0) / n) || 1);
  const X = rows.map(r => r.map((v, j) => (v - mean[j]) / sd[j]));
  let w = new Array(p).fill(0), b = 0;
  for (let k = 0; k < iters; k++) {
    const g = new Array(p).fill(0); let gb = 0;
    for (let i = 0; i < n; i++) {
      const err = sig(b + X[i].reduce((a, v, j) => a + v * w[j], 0)) - ys[i];
      for (let j = 0; j < p; j++) g[j] += err * X[i][j];
      gb += err;
    }
    w = w.map((v, j) => v - rate * (g[j] + l2 * v) / n); b -= rate * gb / n;
  }
  return { w, b, mean, sd };
}
export const predict = (m, row) => sig(m.b + row.reduce((a, v, j) => a + (v - m.mean[j]) / m.sd[j] * m.w[j], 0));
