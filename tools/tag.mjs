// Tags every bank moment with what kind of day it was so far (trend, range, 8:30 spike), the session and
// the volatility, using only information available at that moment. Writes data/tags.json.
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { decodeMonth, SYMBOLS, tradingDay, etMin } from '../js/data.js';
import { pt } from '../js/setups.js';

const bank = JSON.parse(readFileSync('data/scenarios.json')), months = {}, dailies = {};
const load = (s, ym) => (months[s + ym] ||= (() => { const b = gunzipSync(readFileSync(`data/${s}/${ym}.bin.gz`)); return decodeMonth(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), SYMBOLS[s].tick); })());
const daily = s => (dailies[s] ||= (() => { const d = JSON.parse(readFileSync(`data/${s}/daily.json`)), c = Object.fromEntries(d.cols.map((k, i) => [k, i])); return d.days.map(x => ({ d: x[c.d], range: (x[c.h] - x[c.l]) * d.tick, spike: x[c.spike], start: x[c.start] })); })());
export const sessionOf = m => (m >= -240 && m < 0 ? 'Asia' : m >= 120 && m < 300 ? 'London' : m >= 420 && m < 960 ? 'New York' : 'Between sessions');

const out = {};
for (const key of Object.keys(bank)) for (const cls of ['long', 'short', 'wait']) for (const [sym, day, t] of bank[key][cls]) {
  if (out[`${sym}|${t}`]) continue;
  const days = daily(sym), at = days.findIndex(x => x.d === day), m1 = load(sym, day.slice(0, 7));
  const bars = m1.filter(b => tradingDay(b.t) === day && b.t <= t);
  if (at < 20 || bars.length < 30) continue;
  // a trend day so far: the net move from the open is at least half of everything between the high and low
  const net = Math.abs(bars[bars.length - 1].c - bars[0].o);
  // today's range so far against the average of the last 20 full days
  const range = Math.max(...bars.map(b => b.h)) - Math.min(...bars.map(b => b.l));
  const usual = days.slice(at - 20, at).reduce((a, x) => a + x.range, 0) / 20, share = range / usual;
  const elapsed = Math.min(1, bars.length / 1100), expected = .35 + .65 * elapsed;
  const spike = days[at].spike && etMin(t) >= 510 && etMin(t) < 1080;
  out[`${sym}|${t}`] = { r: spike ? 'news' : net >= .5 * range ? 'trend' : 'range', s: sessionOf(pt(t)), v: share < .7 * expected ? 'low' : share > 1.3 * expected ? 'high' : 'normal' };
}
writeFileSync('data/tags.json', JSON.stringify(out));
const c = {}; for (const v of Object.values(out)) for (const k of [v.r, v.v, v.s]) c[k] = (c[k] || 0) + 1;
console.log(Object.keys(out).length, 'moments tagged', c);
