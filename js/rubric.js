// The process score for a chart drill. It never looks at the result. Waiting and trading are scored out
// of the same 100, and a fatal mistake caps the score at 39, so a bad trade can never beat a good wait.
export const CAP = 39;
export const DRILL_MIX = { long: .4, short: .4, wait: .2 }; // mostly execution, a few waits
export const pickClass = (have, rand = Math.random) => {
  const list = Object.entries(DRILL_MIX).filter(([c]) => have.includes(c));
  let r = rand() * list.reduce((a, [, w]) => a + w, 0);
  for (const [c, w] of list) if ((r -= w) <= 0) return c;
  return list.at(-1)?.[0];
};

// t: { valid (rules allow this side), counterMacro, chase, stop: 'ok'|'tight'|'wide'|'none', rr, minRR }
export function scoreTrade(t) {
  const parts = [
    ['Selection', t.valid && !t.counterMacro ? 50 : 0, 50],
    ['Entry', t.chase ? 0 : 15, 15],
    ['Stop', { ok: 20, wide: 8, tight: 0, none: 10 }[t.stop], 20],
    ['Target', t.rr >= t.minRR - .05 ? 15 : 0, 15],
  ];
  const fatal = [!t.valid && 'no valid setup', t.counterMacro && 'against your macro', t.chase && 'chased the entry', t.stop === 'tight' && 'stop inside the structure'].filter(Boolean);
  const sum = parts.reduce((a, [, got]) => a + got, 0);
  return { score: fatal.length ? Math.min(CAP, sum) : sum, parts, fatal };
}
export function scoreWait({ anyValid, missed }) {
  const ok = !anyValid && !missed;
  return { score: ok ? 100 : CAP, parts: [['Selection', ok ? 100 : CAP, 100]], fatal: ok ? [] : ['missed a valid setup'] };
}
// Brier score of stated probabilities (0..1) against what happened. 0 is perfect, 0.25 is a coin flip.
export function brierOf(rows, p, y) {
  const list = rows.filter(r => r[p] !== null && r[p] !== undefined && r[y] !== null && r[y] !== undefined);
  return { n: list.length, brier: list.length ? list.reduce((a, r) => a + (r[p] - (r[y] ? 1 : 0)) ** 2, 0) / list.length : null };
}
