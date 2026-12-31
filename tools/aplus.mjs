// The A+ setup library: the stricter, "I would actually take this" subset of the full backtest.
// The take-or-skip cards, the spot-and-act drills and the "A+ setups" backtest view read it.
//
//   node tools/aplus.mjs        reads data/backtest/*.json, writes data/setups/<strategy>.json
//
// Every setup that passes the filter is kept, winners AND losers. The filters look only at what was
// known when the order was placed. They were searched on 2019-2023, but the final choice between
// candidates also looked at 2024-2026, so 2024-2026 is NOT an untouched test of them.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { loadAll, KEYS, SYMS, COLS } from './backtest.mjs';
import { SYMBOLS, aggregate, bucketKey, tradingDay } from '../js/data.js';
import * as E from '../js/engine.js';
import { market, pt } from '../js/setups.js';
import { simulate } from '../js/outcome.js';
import { summarize } from '../js/btstats.js';

export const FILTERS = {
  dtr: {
    title: 'A+ DTR',
    rules: ['The target liquidity is at least 2R away', 'The M30 zone candle is 8 to 36 hours old', 'The M3 displacement leg is at least 3.5 ATR: unmistakable'],
    exit: 'Fixed 2R target, stop left where it is (no move to entry).', r: 2,
    pass: f => f.rr >= 2 && f.ageH >= 8 && f.ageH <= 36 && f.legAtr >= 3.5,
  },
  m15: {
    title: 'A+ M15 Pro Trend',
    rules: ['The daily close is on your side of its 50-day average', 'H4 major structure agrees with M15', 'Less than half of an average day’s range is used up', 'The nearest liquidity is close (under 1.5R), so it is realistically reachable'],
    exit: 'Fixed 1R target, stop left where it is (no partial, no move to entry).', r: 1,
    pass: f => f.d50 > 0 && f.st4 > 0 && f.used < .5 && f.rr < 1.5,
  },
  mslsd: {
    title: 'Textbook MS-LSD',
    rules: ['The daily close is on your side of its 20-day average', 'The untaken 15m swing pays at least 2R'],
    exit: 'Playbook exits (stop to entry, then trail 5m swings).', r: null,
    pass: f => f.d20 > 0 && f.rr >= 2,
  },
  // the Classic ORB is already one strict rule set: nothing is filtered out
  orb: { title: 'Classic ORB', rules: ['Every setup: the playbook filters are already the whole selection'], exit: 'Playbook exits (0.5R target, flat at 16:00).', r: null, pass: () => true },
};

const r2 = x => Math.round(x * 100) / 100;

function build(sym, m1, key) {
  const j = JSON.parse(readFileSync(`data/backtest/${key}-${sym}.json`)), c = Object.fromEntries(j.cols.map((k, i) => [k, i]));
  const tick = SYMBOLS[sym].tick, at = new Map(m1.map((b, i) => [b.t, i])), days = aggregate(m1, 1440), F = FILTERS[key], out = [];
  let busy = -1;
  for (const row of j.trades) {
    const t = row[c.t], i = at.get(t), dir = row[c.side];
    // daily candles closed before the decision bar
    let lo = 0, hi = days.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (days[m].t <= t) lo = m; else hi = m - 1; }
    const k = bucketKey(t + 60, 1440) === bucketKey(days[lo].t, 1440) ? lo : lo + 1;
    const trend = n => (k < n + 1 ? 0 : Math.sign(days[k - 1].c - days.slice(k - n, k).reduce((s, b) => s + b.c, 0) / n) * dir);
    const f = { rr: Math.abs(row[c.tp] - row[c.entry]) / row[c.risk], d20: trend(20), d50: trend(50) };
    if (key === 'dtr') Object.assign(f, row[c.meta].facts);
    if (key === 'm15') {
      let s = i; while (s > 0 && tradingDay(m1[s - 1].t) === row[c.day]) s--;
      let h = -Infinity, l = Infinity; for (let q = s; q <= i; q++) { h = Math.max(h, m1[q].h); l = Math.min(l, m1[q].l); }
      const ranges = days.slice(Math.max(0, k - 20), k).map(b => b.h - b.l);
      f.used = (h - l) / (ranges.reduce((a, b) => a + b, 0) / ranges.length);
      // cheap tests first: the H4 structure read is the slow one
      f.st4 = f.d50 > 0 && f.used < .5 && f.rr < 1.5 ? E.major(market(m1, i, tick).tf(240, 200)).bias * dir : 0;
    }
    if (!F.pass(f)) continue;
    if (!F.r) { out.push([sym, ...row]); continue; }
    if (i <= busy) continue;
    const side = dir > 0 ? 'long' : 'short', entry = m1[i].c, sl = row[c.sl], tp = Math.round((entry + dir * F.r * Math.abs(entry - sl)) / tick) * tick;
    const x = simulate(m1, i, { side, entry, sl, tp }, { tick, minute: pt, maxBars: key === 'dtr' ? 1380 : 480 });
    if (x.entry === null) continue;
    busy = x.end;
    const old = row[c.meta], meta = key === 'dtr' ? { ...old, tpT: t, tpw: `A+ exit: ${F.r} times the risk`, liq: row[c.tp], aplus: 1 } : { ...(old || {}), liq: row[c.tp], aplus: 1 };
    out.push([sym, t, m1[x.end].t, dir, r2(x.entry), r2(sl), r2(tp), r2(x.exit), x.result, r2((x.exit - x.entry) * dir), r2(Math.abs(x.entry - sl)), 0, row[c.day], x.mfe, x.mae, [], meta]);
  }
  return { out, from: j.from, to: j.to };
}

const cols = ['sym', ...COLS];
const all = Object.fromEntries(KEYS.map(k => [k, []])), span = {};
for (const sym of SYMS) {
  const m1 = loadAll(sym);
  for (const key of KEYS) { const b = build(sym, m1, key); all[key].push(...b.out); span[key] = [b.from, b.to]; }
}
mkdirSync('data/setups', { recursive: true });
for (const key of KEYS) {
  const F = FILTERS[key];
  writeFileSync(`data/setups/${key}.json`, JSON.stringify({ key, title: F.title, rules: F.rules, exit: F.exit, from: span[key][0], to: span[key][1], cols, trades: all[key] }));
  const objs = all[key].map(row => Object.fromEntries(cols.map((k, i) => [k, row[i]]))).sort((a, b) => a.t - b.t);
  for (const [name, a, z] of [['2019-23', '2019', '2024'], ['2024-26', '2024', '2028']]) {
    const part = objs.filter(t => t.day >= a && t.day < z);
    const s = SYMS.map(sym => [sym, summarize(part.filter(t => t.sym === sym), sym)]);
    const n = part.length, R = s.reduce((q, [, v]) => q + v.r, 0);
    console.log(key, name, `n=${n} long=${part.filter(t => t.side > 0).length} avgR=${(R / n).toFixed(3)} win=${Math.round(100 * part.filter(t => t.pts > 0).length / n)}%`, s.map(([sym, v]) => `${sym} ${v.n}:${v.avgR}`).join(' '));
  }
}
