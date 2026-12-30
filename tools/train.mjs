// Scores your exported labels. Outcomes are computed here, away from the labeling screen.
//   node tools/train.mjs path/to/dtr-labels-YYYY-MM-DD.jsonl
import { readFileSync } from 'node:fs';
import { loadAll, SYMS } from './backtest.mjs';
import { playModel } from '../js/outcome.js';
import { SYMBOLS } from '../js/data.js';
import { pt } from '../js/setups.js';
import { features, fit, predict, NAMES } from '../js/scorer.js';
import { consistency, trainable } from '../js/labelq.js';

const file = process.argv[2];
if (!file) { console.error('Usage: node tools/train.mjs <labels.jsonl>'); process.exit(1); }
const labels = readFileSync(file, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l));
const rows = trainable(labels).sort((a, b) => a.c.t - b.c.t);
const series = Object.fromEntries(SYMS.map(s => [s, loadAll(s)]));
const at = (s, t) => { const a = series[s]; let lo = 0, hi = a.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (a[m].t < t) lo = m; else hi = m - 1; } return lo; };
const R = l => {
  const p = l.edit || l.c, x = playModel('dtr', series[l.c.s], at(l.c.s, l.c.t), (p.d ?? l.c.d) > 0 ? 'long' : 'short', { entry: p.e, sl: p.sl, tp: p.tp }, SYMBOLS[l.c.s].tick, pt, { slip: 2 * SYMBOLS[l.c.s].tick });
  return x.entry === null || x.result === 'unfilled' ? null : x.r;
};
const mean = a => (a.length ? (a.reduce((s, x) => s + x, 0) / a.length).toFixed(3) : '-');
const take = rows.filter(l => l.decision === 'take'), skip = rows.filter(l => l.decision === 'skip');
console.log(`${labels.length} labels, ${rows.length} usable calls, ${take.length} takes (${rows.length ? Math.round(take.length / rows.length * 100) : 0}%)`);
const k = consistency(labels);
console.log(`Self-agreement: ${k.n} repeats${k.n ? `, ${Math.round(k.agree * 100)}%, kappa ${k.kappa?.toFixed(2) ?? '-'}` : ''}`);
for (const g of ['S1', 'S2', 'S3', 'S4']) { const a = rows.filter(l => l.c.k === g); if (a.length) console.log(`  ${g}: take rate ${Math.round(a.filter(l => l.decision === 'take').length / a.length * 100)}% of ${a.length}`); }
const rs = a => a.map(R).filter(x => x !== null);
console.log(`Average R at twice slippage: taken ${mean(rs(take))} (n ${take.length}), skipped ${mean(rs(skip))} (n ${skip.length})`);
const marks = labels.filter(l => l.decision === 'mark' && l.edit);
if (marks.length) console.log(`Your own drawn trades: ${mean(rs(marks))} over ${marks.length}`);
if (rows.length >= 100 && take.length >= 20 && skip.length >= 20) {
  const cut = Math.floor(rows.length * .7), train = rows.slice(0, cut), test = rows.slice(cut);
  const m = fit(train.map(l => features(l.c)), train.map(l => (l.decision === 'take' ? 1 : 0)));
  const scored = test.map(l => [predict(m, features(l.c)), l.decision === 'take' ? 1 : 0]);
  let wins = 0, pairs = 0;
  for (const [p, y] of scored) if (y) for (const [q, z] of scored) if (!z) { pairs++; wins += p > q ? 1 : p === q ? .5 : 0; }
  console.log(`Predicting your calls on the newest 30%: AUC ${pairs ? (wins / pairs).toFixed(2) : '-'} (0.50 is guessing)`);
  console.log('What tips you toward taking:', NAMES.map((n, i) => [n, m.w[i]]).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 6).map(([n, w]) => `${n} ${w > 0 ? '+' : ''}${w.toFixed(2)}`).join(', '));
} else console.log('Too few calls for a model: need at least 100 with 20 of each.');
