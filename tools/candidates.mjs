// The labeling pool: every moment in the history where a DTR trade is roughly there, at several
// levels of strictness, plus random moments. No outcome is stored: the labeling screen cannot leak
// what it does not have.
//
//   node tools/candidates.mjs            writes data/label/pool.json
//
// Strata: S1 passes every gate. S3 misses exactly one gate, narrowly. S4 is close but suppressed (zone
// already used twice) or misses several narrowly. S2 passes only the loose gates. S5 is a random moment.
// Sealed holdout: calendar 2022 and the last six months of data are never put in the pool.
import { writeFileSync, mkdirSync } from 'node:fs';
import { loadAll, skipDays, SYMS } from './backtest.mjs';
import { createDTR, RULES } from '../js/dtr.js';
import { SYMBOLS, tradingDay, etMin } from '../js/data.js';

export const LOOSE = { confirm: true, bodyUsual: .8, bodyShare: .35, legAtr: .8, clean: .45, minStopAtr: .6, chase: .6, maxUses: 6 };
// gate: [value, threshold, direction] where +1 means "at least" and -1 "at most"
export function gates(f) {
  return [[f.bodyUsual, RULES.bodyUsual, 1], [f.share, RULES.bodyShare, 1], [f.legAtr, RULES.legAtr, 1], [f.clean, RULES.clean, 1], [f.stopAtr, RULES.minStopAtr, 1], [f.chase, RULES.chase, -1]];
}
export function stratum(f) {
  const miss = gates(f).filter(([v, t, d]) => (v - t) * d < 0), narrow = miss.every(([v, t]) => Math.abs(v - t) <= .25 * t);
  if (f.use >= RULES.maxUses) return 'S4';
  if (!miss.length) return 'S1';
  if (narrow) return miss.length === 1 ? 'S3' : 'S4';
  return 'S2';
}

// a small seeded generator, so the pool is the same every time it is built
export const seeded = seed => () => ((seed = (seed * 48271) % 2147483647) - 1) / 2147483646;
const bucket = day => (day < '2021' ? '19-20' : day < '2022' ? '21' : day < '2025' ? '23-24' : '25-26');
const r2 = x => Math.round(x * 100) / 100;
const PER = { S1: 110, S2: 110, S3: 110, S4: 45, S5: 65 }; // per market and period: about 5,300 in all

export function emit(sym, m1, { holdFrom, skip = new Set(), rand = seeded(7) }) {
  const M = createDTR(SYMBOLS[sym].tick, LOOSE), out = [], recent = [], zoneSeen = new Map();
  let randDay = null, randAt = 0;
  const held = day => day.startsWith('2022') || day >= holdFrom;
  for (const b of m1) {
    const fills = M.push(b), day = tradingDay(b.t);
    if (day !== randDay) { randDay = day; randAt = 180 + Math.floor(rand() * 260) * 3; } // a 3-minute close, 03:00 to 16:00 ET
    if (held(day) || skip.has(day)) continue;
    for (const f of fills) {
      const t = f.placed + 180, atr = Math.abs(f.entry - f.sl);
      // one card per move: same side within 90 minutes and about the same price, or the same zone the same day
      if (recent.some(c => c.d === f.side && t - c.t < 5400 && Math.abs(c.e - f.entry) <= atr)) continue;
      const zk = `${f.zone.t}:${f.side}`;
      if (t - (zoneSeen.get(zk) || 0) < 86400) continue;
      zoneSeen.set(zk, t); recent.push({ d: f.side, t, e: f.entry }); if (recent.length > 12) recent.shift();
      const x = f.facts;
      out.push({ id: `${sym}-${t}-${f.side > 0 ? 'L' : 'S'}`, s: sym, t, day, d: f.side, k: stratum(x), e: f.entry, sl: f.sl, tp: f.tp,
        z: [f.zone.t, f.zone.o, f.zone.c], l: [f.leg.t0, f.leg.t1, f.leg.o, f.leg.c, f.leg.origin],
        f: [x.bodyUsual, x.share, x.legAtr, x.clean, x.stopAtr, x.chase, x.use, Math.min(x.ageH, 999), Math.min(x.roomR, 10), f.h4, f.macro, etMin(b.t)] });
    }
    if (etMin(b.t) === randAt - 1) out.push({ id: `${sym}-${b.t + 60}-R`, s: sym, t: b.t + 60, day, d: 0, k: 'S5' });
  }
  return out;
}

export function sample(all, rand = seeded(11)) {
  const groups = new Map(), out = [];
  for (const c of all) { const k = `${c.s}|${bucket(c.day)}|${c.k}`; (groups.get(k) || groups.set(k, []).get(k)).push(c); }
  for (const [k, list] of groups) {
    for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
    out.push(...list.slice(0, PER[k.split('|')[2]]));
  }
  return out.sort((a, b) => a.t - b.t);
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  const series = Object.fromEntries(SYMS.map(s => [s, loadAll(s)]));
  const end = Math.max(...SYMS.map(s => series[s][series[s].length - 1].t)), h = new Date(end * 1000); h.setUTCMonth(h.getUTCMonth() - 6);
  const holdFrom = h.toISOString().slice(0, 10), rand = seeded(7);
  const all = SYMS.flatMap(s => emit(s, series[s], { holdFrom, skip: skipDays(s, 'dtr').skip, rand }));
  const pool = sample(all);
  mkdirSync('data/label', { recursive: true });
  writeFileSync('data/label/pool.json', JSON.stringify({ version: 1, engine: `dtr-v${6}`, holdout: { year: '2022', from: holdFrom }, emitted: all.length, candidates: pool }));
  const count = k => pool.filter(c => c.k === k).length;
  console.log(`emitted ${all.length}, pool ${pool.length}: ${['S1', 'S2', 'S3', 'S4', 'S5'].map(k => `${k} ${count(k)}`).join(', ')}. Holdout from ${holdFrom} and all of 2022.`);
}
