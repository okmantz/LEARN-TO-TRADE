// Honest numbers and the things that drive practice: percentages with their sample size, the spaced
// review queue, the stand-aside streak, difficulty tiers, calibration and mistake trends.
// Pure functions over the saved state, so tools/test.mjs can check them without a browser.
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const addDays = (key, n) => { const [y, m, d] = key.split('-').map(Number); return dayKey(new Date(y, m - 1, d + n)); };

// 95% Wilson interval, so a 100% over three tries does not look like a fact
export function wilson(k, n) {
  if (!n) return [0, 1];
  const z = 1.96, p = k / n, d = 1 + z * z / n, c = (p + z * z / (2 * n)) / d, h = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d;
  return [Math.max(0, c - h), Math.min(1, c + h)];
}
export const uncertainty = n => (n < 10 ? 'too few to mean much' : n < 30 ? 'rough' : n < 100 ? 'early' : 'steadier');
export function rate(k, n) {
  if (!n) return 'no data yet';
  const [lo, hi] = wilson(k, n);
  return `${Math.round(100 * k / n)}% (n=${n}, likely ${Math.round(lo * 100)} to ${Math.round(hi * 100)}%, ${uncertainty(n)})`;
}
export const shortRate = (k, n) => (n ? `${Math.round(100 * k / n)}% (n=${n})` : 'n/a');

// ---- spaced repetition: 1, 3, 7, 21 days; any miss starts over ----
export const INTERVALS = [1, 3, 7, 21];
export const DAILY_CAP = 10;
export function srsNote(state, id, ok, today = dayKey()) {
  const q = (state.srs ||= {}), it = q[id];
  if (!ok) { q[id] = { level: 0, due: addDays(today, INTERVALS[0]), misses: (it?.misses || 0) + 1, at: Date.now() }; return q[id]; }
  if (!it || it.due > today) return it || null; // a correct answer before the due date proves nothing about memory
  it.level++; it.at = Date.now();
  if (it.level >= INTERVALS.length) { delete q[id]; (state.srsDone ||= {})[id] = today; return null; }
  it.due = addDays(today, INTERVALS[it.level]);
  return it;
}
export const dueItems = (state, today = dayKey()) => Object.entries(state.srs || {}).filter(([, v]) => v.due <= today)
  .sort((a, b) => a[1].due.localeCompare(b[1].due) || b[1].misses - a[1].misses).slice(0, DAILY_CAP).map(([id, v]) => ({ id, ...v }));

// ---- standing aside: its own streak ----
export function noteDecision(state, shouldWait, waited) {
  const w = (state.waits ||= { streak: 0, best: 0, chances: 0, caught: 0, decisions: 0, waited: 0 });
  w.decisions++; if (waited) w.waited++;
  if (shouldWait) { w.chances++; if (waited) { w.caught++; w.streak++; w.best = Math.max(w.best, w.streak); } else w.streak = 0; }
  return w;
}

// ---- difficulty tiers: promote at 80% over the last 20, demote under 60% ----
export const TIERS = ['Guided', 'Standard', 'Exam'];
export const tierOf = (state, id) => state.tiers?.[id]?.t || 0;
export function noteTier(state, id, ok) {
  const x = ((state.tiers ||= {})[id] ||= { t: 0, last: [] });
  x.last.push(ok ? 1 : 0); if (x.last.length > 20) x.last.shift();
  if (x.last.length < 20) return 0;
  const p = x.last.reduce((a, b) => a + b, 0) / 20;
  const move = p >= .8 && x.t < 2 ? 1 : p < .6 && x.t > 0 ? -1 : 0;
  if (move) { x.t += move; x.last = []; }
  return move;
}

// ---- calibration ----
export function calibration(records) {
  const rows = records.filter(r => r.confidence && r.ok !== null && r.ok !== undefined);
  const buckets = [1, 2, 3, 4, 5].map(c => { const a = rows.filter(r => r.confidence === c); return { c, n: a.length, k: a.filter(r => r.ok).length }; });
  const brier = a => (a.length ? a.reduce((s, r) => s + (r.confidence / 5 - (r.ok ? 1 : 0)) ** 2, 0) / a.length : null);
  return { n: rows.length, buckets, brier: brier(rows), recent: brier(rows.slice(-20)), before: rows.length >= 40 ? brier(rows.slice(-40, -20)) : null };
}

// ---- mistakes: how often, and whether it is getting better ----
export function mistakeTrend(records, size = 50) {
  const graded = records.filter(r => r.ok !== null && r.mistakes);
  const tally = a => a.reduce((m, r) => (r.mistakes.forEach(x => (m[x] = (m[x] || 0) + 1)), m), {});
  const now = graded.slice(-size), was = graded.slice(-2 * size, -size), a = tally(now), b = tally(was);
  return Object.entries(a).sort((x, y) => y[1] - x[1]).map(([id, count]) => {
    let trend = 'new';
    if (was.length >= 10) { const p = count / now.length, q = (b[id] || 0) / was.length; trend = p < q - .02 ? 'improving' : p > q + .02 ? 'getting worse' : 'flat'; }
    return { id, count, of: now.length, trend };
  });
}

// ---- rank is earned by process, and the rules for it are on screen ----
export const RANKS = [
  ['pawn', 'Pawn', 0, 0], ['knight', 'Knight', 25, 55], ['bishop', 'Bishop', 75, 65], ['rook', 'Rook', 150, 72], ['queen', 'Queen', 300, 78], ['king', 'King', 500, 85],
];
export function rank(records) {
  const graded = records.filter(r => r.ok !== null && r.proc !== null && r.proc !== undefined);
  const last = graded.slice(-50), proc = last.length ? Math.round(last.reduce((s, r) => s + r.proc, 0) / last.length) : 0;
  let at = 0; RANKS.forEach(([, , n, p], i) => { if (graded.length >= n && proc >= p) at = i; });
  return { piece: RANKS[at][0], name: RANKS[at][1], n: graded.length, proc, next: RANKS[at + 1] || null };
}
