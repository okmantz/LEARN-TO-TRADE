// Full-history backtest of the four strategies: every valid setup, winners AND losers, from the same
// rules (js/setups.js) and the same fill model (js/outcome.js) the drills use.
//
//   node tools/backtest.mjs                 all strategies on NQ, ES, GC (takes a while)
//   node tools/backtest.mjs orb NQ          one strategy on one market
//
// Writes data/backtest/<strategy>-<market>.json and data/backtest/summary.json.
// The drill bank (tools/build.mjs) keeps only winning moments on purpose. This file never filters by
// result. Each decision is made on closed candles only; the outcome is read afterwards.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { decodeMonth, SYMBOLS, etOffset, etMin, tradingDay, bucketKey } from '../js/data.js';
import { market, analyze, macroOf, pt, SETUPS } from '../js/setups.js';
import * as E from '../js/engine.js';
import { playModel } from '../js/outcome.js';
import { createDTR, zoneHistory } from '../js/dtr.js';
import { gradeOf } from '../js/grade.js';
import { summarize, netUsd } from '../js/btstats.js';

export const KEYS = ['dtr', 'm15', 'orb', 'mslsd'];
export const SYMS = ['NQ', 'ES', 'GC'];
// minutes from midnight ET in which a new setup may be taken (same windows as the drill bank)
export const WINDOWS = { orb: [584, 660], mslsd: [120, 900], m15: [120, 600], dtr: null }; // DTR takes a confirmed entry at any hour
const OUT = 'data/backtest';
const r2 = x => Math.round(x * 100) / 100;

export function loadAll(sym) {
  const out = [];
  for (const f of readdirSync(`data/${sym}`).filter(f => f.endsWith('.bin.gz')).sort()) {
    const b = gunzipSync(readFileSync(`data/${sym}/${f}`));
    for (const x of decodeMonth(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), SYMBOLS[sym].tick)) out.push(x);
  }
  return out;
}

// A cheap test of the higher-timeframe rule, cached per candle of that timeframe. It only ever skips
// bars the full rule set would reject, so results are the same with or without it (tools/test.mjs).
function gate(key) {
  const memo = new Map();
  const min = { mslsd: 240, m15: 15 }[key], count = { mslsd: 200, m15: 500 }[key];
  return mk => {
    if (!min) return true; // ORB and DTR need no shortcut
    const k = bucketKey(mk.now + 60, min);
    let v = memo.get(k);
    if (v === undefined) {
      const bars = mk.tf(min, count);
      v = E.major(bars).bias !== 0;
      memo.set(k, v);
    }
    return v;
  };
}

// Days the playbooks skip for calendar reasons: contract rolls and early closes (all), NFP Friday (M15).
export function skipDays(sym, key) {
  const d = JSON.parse(readFileSync(`data/${sym}/daily.json`)), c = Object.fromEntries(d.cols.map((k, i) => [k, i]));
  const skip = new Set(d.days.filter((x, i) => i <= 40 || x[c.roll] || x[c.rth] <= 300).map(x => x[c.d]));
  if (key === 'm15') for (const x of d.days) if (+x[c.d].slice(8) <= 7 && new Date(x[c.d] + 'T12:00:00Z').getUTCDay() === 5) skip.add(x[c.d]);
  return { skip, days: d.days.map(x => x[c.d]) };
}

// Every fresh setup, before any position management: [bar index, side, plan].
export function signals(key, sym, m1, { from = 0, to = m1.length, useGate = true, skip = new Set() } = {}) {
  if (key === 'dtr') return dtrSignals(sym, m1, { from, to, skip });
  const tick = SYMBOLS[sym].tick, cfg = SETUPS[key], [a, z] = WINDOWS[key], pass = gate(key);
  const out = [];
  let prev = null, lastDay = null, day = null;
  for (let i = from; i < to - 1; i++) {
    const t = m1[i].t, m = pt(t);
    if (m < a || m >= z || etMin(t) % cfg.tf !== cfg.tf - 1) continue;
    day = tradingDay(t);
    if (day !== lastDay) { prev = null; lastDay = day; }
    if (skip.has(day)) continue;
    const mk = market(m1, i, tick);
    if (useGate && !pass(mk)) { prev = null; continue; }
    const macro = key === 'dtr' ? macroOf(mk) : null;
    if (key === 'dtr' && !macro) continue;
    const r = analyze(key, mk, macro);
    const side = r.answer === 'long' || r.answer === 'short' ? r.answer : null;
    // a setup that stays valid for several candles is one setup
    if (side && side !== prev) out.push([i, side, { entry: r.best.plan.entry, sl: r.best.plan.sl, tp: r.best.plan.tp }]);
    prev = side;
  }
  return out;
}

// DTR: each resting limit the streaming machine sees filled is one signal. The bar index is the one
// before the fill, so the fill model places the order there and fills it on the next candle. No trade is
// dropped for a macro reason: the daily trend is only recorded on the trade.
function dtrSignals(sym, m1, { from, to, skip, confirm = false }) {
  const M = createDTR(SYMBOLS[sym].tick, { confirm }), out = [], z3 = z => [z.t, z.o, z.c];
  for (let i = 0; i < to; i++) for (const f of M.push(m1[i])) {
    if (i <= from || skip.has(tradingDay(m1[i].t))) continue;
    // a confirmed entry is a market order on the close that confirmed it, a limit fills on a later touch
    out.push([f.market ? i : i - 1, f.side > 0 ? 'long' : 'short', { entry: f.entry, sl: f.sl, tp: f.tp },
      { h4: f.h4, tap: f.tapT, tpT: f.tpT, zone: z3(f.zone), others: f.others.map(z3), leg: [f.leg.t0, f.leg.t1, f.leg.o, f.leg.c, f.leg.origin, 0], style: f.style, phase: f.phase, macro: f.macro, tpw: f.tpWhat,
        placed: f.placed, facts: f.facts, ...gradeOf(f.facts, etMin(m1[i].t)) }]);
  }
  return out;
}

// Every zone ever marked, with what was traded from it, as a spreadsheet.
export function zoneLedger(sym, m1, trades) {
  const by = new Map();
  for (const t of trades) { const k = t[15]?.zone?.[0]; if (k) (by.get(k) || by.set(k, []).get(k)).push(t); }
  const stamp = t => new Date((t + etOffset(t)) * 1000).toISOString().slice(0, 16).replace('T', ' ');
  const rows = zoneHistory(m1).map(z => {
    const list = by.get(z.t) || [];
    return [stamp(z.t), z.s > 0 ? 'buy' : 'sell', z.o, z.c, r2(z.mid), z.end ? stamp(z.end) : 'still live', list.length,
      list.map(t => t[15].grade).join(' '), list.map(t => `${t[11]} ${t[7]} ${r2(t[8] / t[9])}R`).join('; ')].join(',');
  });
  return ['candle_time_ET,side,body_open,body_close,midpoint,zone_ended_ET,trades,grades,results', ...rows].join('\n') + '\n';
}

// Plays the setups in order, one open position at a time. `opts` picks a test variant and slippage in ticks.
export function execute(key, sym, m1, sigs, { beRule = 'shipped', slipTicks = 1 } = {}) {
  const tick = SYMBOLS[sym].tick, trades = [];
  let busy = -1;
  for (const [i, side, plan, meta = null] of sigs) {
    if (i <= busy) continue;
    const x = playModel(key, m1, i, side, plan, tick, pt, { beRule, slip: tick * slipTicks, resting: key === 'dtr' && meta?.style !== 'confirmed' });
    if (x.result === 'unfilled' || x.entry === null) continue;
    busy = x.end;
    const dir = side === 'long' ? 1 : -1, tp = plan.tp;
    // points per contract, with the M15 half off at halfway averaged in
    const pts = x.partial ? .5 * ((x.entry + tp) / 2 - x.entry) * dir + .5 * (x.exit - x.entry) * dir : (x.exit - x.entry) * dir;
    trades.push([m1[i].t, m1[x.end].t, dir, r2(x.entry), r2(plan.sl), r2(tp), r2(x.exit), x.result, r2(pts), r2(Math.abs(x.entry - plan.sl)), x.partial ? 1 : 0, tradingDay(m1[i].t),
      x.mfe, x.mae, x.events.map(([t, k, p]) => [t, k, r2(p)]), meta]);
  }
  return trades;
}
export const run = (key, sym, m1, opts = {}) => execute(key, sym, m1, signals(key, sym, m1, opts));

export const COLS = ['t', 'tExit', 'side', 'entry', 'sl', 'tp', 'exit', 'result', 'pts', 'risk', 'partial', 'day', 'mfe', 'mae', 'ev', 'meta'];
const objects = rows => rows.map(row => Object.fromEntries(COLS.map((k, i) => [k, row[i]])));

// The pre-registered tests (docs/preregistration.md). 2x costs = 2 ticks of slippage and twice the commission.
export const ARMS = {
  m15: [['shipped', 'Playbook: BE on close through entry swing'], ['wick', 'Old rule: BE on wick touch of prior 30m extreme'], ['none', 'No breakeven']],
  mslsd: [['shipped', 'Playbook exits']],
  dtr: [['shipped', 'v5: limit at 0.50, 2R'], ['macro', 'Daily macro proxy agrees'], ['h4', 'H4 delivering or resuming'], ['liquidity', 'Target at the next M30 swing'], ['confirmed', 'Textbook confirmed entry'], ['textbook', 'Confirmed + macro + swing target']],
};

// Test 5: the same v5 orders, filtered or retargeted, and the textbook's confirmed entry.
function dtrArm(arm, sym, m1, sigs, skip) {
  const tick = SYMBOLS[sym].tick;
  const liquidity = list => list.flatMap(([i, side, p, f]) => {
    const room = f.facts.roomR;
    if (room === 99) return [[i, side, p, f]];
    if (room < 1) return [];
    const s = side === 'long' ? 1 : -1, risk = (p.entry - p.sl) * s;
    const tp = Math.round((p.entry + s * (Math.min(room, 3) * risk - (room <= 3 ? tick : 0))) / tick) * tick;
    return [[i, side, { ...p, tp }, f]];
  });
  const macro = list => list.filter(x => x[3].macro === 1);
  if (arm === 'shipped') return sigs;
  if (arm === 'macro') return macro(sigs);
  if (arm === 'h4') return sigs.filter(x => x[3].h4 === 1);
  if (arm === 'liquidity') return liquidity(sigs);
  const confirmed = dtrSignals(sym, m1, { from: 0, to: m1.length, skip, confirm: true });
  return arm === 'confirmed' ? confirmed : liquidity(macro(confirmed));
}
export function sliceStats(trades, sym, costMult) {
  const spec = SYMBOLS[sym].mini, part = (from, to) => {
    const R = trades.filter(t => t.day >= from && t.day < to).map(t => (t.pts * spec.point - 2 * spec.fee * costMult) / (t.risk * spec.point));
    const n = R.length, mean = n ? R.reduce((a, b) => a + b, 0) / n : 0;
    const sd = n > 1 ? Math.sqrt(R.reduce((a, x) => a + (x - mean) ** 2, 0) / (n - 1)) : 0;
    return { n, avgR: Math.round(mean * 1000) / 1000, ci: n > 1 ? Math.round(1.96 * sd / Math.sqrt(n) * 1000) / 1000 : null };
  };
  return { design: part('2019', '2024'), check: part('2024', '2027') };
}

function job(key, sym) {
  const m1 = loadAll(sym), { skip } = skipDays(sym, key), started = Date.now();
  const sigs = signals(key, sym, m1, { skip }), trades = execute(key, sym, m1, sigs);
  mkdirSync(`${OUT}/tests`, { recursive: true });
  writeFileSync(`${OUT}/${key}-${sym}.json`, JSON.stringify({ key, sym, from: tradingDay(m1[0].t), to: tradingDay(m1[m1.length - 1].t), cols: COLS, trades }));
  if (key === 'dtr') writeFileSync(`${OUT}/dtr-zones-${sym}.csv`, zoneLedger(sym, m1, trades));
  if (ARMS[key]) {
    const arms = ARMS[key].map(([beRule, label]) => {
      const list = key === 'dtr' ? dtrArm(beRule, sym, m1, sigs, skip) : sigs;
      return { beRule, label, x1: sliceStats(objects(execute(key, sym, m1, list, { beRule })), sym, 1), x2: sliceStats(objects(execute(key, sym, m1, list, { beRule, slipTicks: 2 })), sym, 2) };
    });
    writeFileSync(`${OUT}/tests/${key}-${sym}.json`, JSON.stringify({ key, sym, arms }));
  }
  const s = summarize(objects(trades), sym);
  console.log(`${key} ${sym}: ${s.n} trades, win ${s.win}%, ${s.r}R, mini $${s.usd}, ${Math.round((Date.now() - started) / 1000)}s`);
}

export function writeSummary() {
  const summary = {};
  for (const key of KEYS) {
    const by = {};
    for (const sym of SYMS) {
      const f = `${OUT}/${key}-${sym}.json`; if (!existsSync(f)) continue;
      const j = JSON.parse(readFileSync(f));
      by[sym] = { ...summarize(j.trades.map(row => Object.fromEntries(j.cols.map((k, i) => [k, row[i]]))), sym), from: j.from, to: j.to };
      delete by[sym].years; delete by[sym].curve;
    }
    // best = most net R after costs. R is used because one NQ, ES and GC contract are not the same size.
    const best = Object.keys(by).sort((x, y) => by[y].r - by[x].r)[0];
    if (best) summary[key] = { best, markets: by };
  }
  writeFileSync(`${OUT}/summary.json`, JSON.stringify(summary));
  const tests = {};
  for (const key of Object.keys(ARMS)) for (const sym of SYMS) {
    const f = `${OUT}/tests/${key}-${sym}.json`;
    if (existsSync(f)) (tests[key] ||= {})[sym] = JSON.parse(readFileSync(f)).arms;
  }
  writeFileSync(`${OUT}/summary-tests.json`, JSON.stringify(tests));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [key, sym] = process.argv.slice(2);
  if (key && sym) { job(key, sym); writeSummary(); }
  else {
    const queue = ['m15', 'mslsd', 'dtr', 'orb'].filter(k => !key || k === key).flatMap(k => SYMS.map(s => [k, s])); // slowest first
    const worker = async () => {
      while (queue.length) {
        const [k, s] = queue.shift();
        const code = await new Promise(res => spawn(process.execPath, ['--max-old-space-size=4096', '--max-semi-space-size=64', fileURLToPath(import.meta.url), k, s], { stdio: 'inherit' }).on('exit', res));
        if (code) process.exitCode = 1;
      }
    };
    await Promise.all(Array.from({ length: Math.min(4, availableParallelism()) }, worker));
    writeSummary();
  }
}
