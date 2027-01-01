// Writes data/winners.json: the drill-bank moments that meet every rule AND reached a winning result.
// Worked examples and "correct setup" drills pick from it, so they load in one pass and never show a loser.
// Run after rebuilding the bank:  node tools/winners.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { decodeMonth, prevMonth, SYMBOLS } from '../js/data.js';
import { market, analyze, pt } from '../js/setups.js';
import { buildWalk } from '../js/walk.js';
import { playModel } from '../js/outcome.js';
import { won } from '../js/fresh.js';

const bank = JSON.parse(readFileSync('data/scenarios.json'));
const months = new Map();
const month = (s, ym) => {
  const k = s + ym;
  if (!months.has(k)) { const b = gunzipSync(readFileSync(`data/${s}/${ym}.bin.gz`)); months.set(k, decodeMonth(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), SYMBOLS[s].tick)); }
  if (months.size > 30) months.delete(months.keys().next().value);
  return months.get(k);
};
const out = {};
for (const key of ['dtr', 'm15', 'orb', 'mslsd']) {
  out[key] = { long: [], short: [] };
  for (const side of ['long', 'short']) for (const e of bank[key][side]) {
    const [sym, day, t, macro] = e, ym = day.slice(0, 7);
    const m1 = [...month(sym, prevMonth(ym)), ...month(sym, ym)], cur = m1.findIndex(b => b.t === t);
    if (cur < 0) continue;
    const tick = SYMBOLS[sym].tick;
    // both graders must agree: the step-by-step walk and the drill rules
    const walk = buildWalk(key, m1, cur, tick, macro || null), a = analyze(key, market(m1, cur, tick), macro || null);
    if (!walk.valid || !walk.plan || walk.side !== side || !a.best.valid || !a.best.plan || a.best.side !== side) continue;
    if (!won(playModel(key, m1, cur, side, walk.plan, tick, pt)) || !won(playModel(key, m1, cur, side, a.best.plan, tick, pt))) continue;
    out[key][side].push(e);
  }
  console.log(key, 'long', out[key].long.length, 'short', out[key].short.length);
}
writeFileSync('data/winners.json', JSON.stringify(out));
