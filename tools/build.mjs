// Rebuilds data/scenarios.json (trade drill bank) and offline.json (files to keep for offline use).
// Run from the repository root:  node tools/build.mjs            (both)
//                                node tools/build.mjs offline    (file list only)
import { readFileSync, writeFileSync, renameSync, readdirSync, statSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { decodeMonth, SYMBOLS, etMin, tradingDay } from '../js/data.js';
import { SETUPS, market, analyze, macroOf, pt } from '../js/setups.js';
import * as E from '../js/engine.js';
import { playModel } from '../js/outcome.js';
import { floorFor } from './floors.mjs';

const PER = +(process.env.PER || 60); // scenarios per setup and answer class
// a winner reached its target, or (MS-LSD only, which trails its stop) was trailed out at least 1R ahead
const won = x => x.result === 'target' || ((x.result === 'stop' || x.result === 'breakeven') && x.r >= 1);
const ONLY = process.env.KEYS?.split(','), OUT = process.env.OUT || 'data/scenarios.json'; // build some setups on their own

function scenarios() {
  let seed = +(process.env.SEED || 7); const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const months = {};
  const load = (s, ym) => { const k = s + ym; if (!months[k]) { const b = gunzipSync(readFileSync(`data/${s}/${ym}.bin.gz`)); months[k] = decodeMonth(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), SYMBOLS[s].tick); } return months[k]; };
  const bank = Object.fromEntries(Object.keys(SETUPS).map(k => [k, { long: [], short: [], wait: [] }]));
  const windows = { orb: [584, 660], mslsd: [120, 900], m15: [120, 600], dtr: [120, 900], sweep: [120, 900], fvg: [120, 900], ob: [120, 900] };
  const syms = ['NQ', 'ES', 'GC'];
  const pool = syms.flatMap(sym => {
    const d = JSON.parse(readFileSync(`data/${sym}/daily.json`)), c = Object.fromEntries(d.cols.map((k, i) => [k, i]));
    return d.days.filter((x, i) => i > 40 && !x[c.roll] && x[c.n] > 1200 && x[c.rth] > 300).map(x => [sym, x[c.d]]);
  }).map(x => [rnd(), x]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  const full = k => (ONLY && !ONLY.includes(k)) || bank[k].long.length >= PER && bank[k].short.length >= PER && bank[k].wait.length >= PER;
  let n = 0; const deadline = Date.now() + (+process.env.MINUTES || 9) * 60e3;
  for (const [sym, day] of pool) {
    if (Object.keys(SETUPS).every(full)) break;
    if (++n > +(process.env.DAYS || 6000) || Date.now() > deadline) break;
    const [y, mo] = day.slice(0, 7).split('-').map(Number);
    const prev = mo === 1 ? `${y - 1}-12` : `${y}-${String(mo - 1).padStart(2, '0')}`;
    let m1; try { m1 = [...load(sym, prev), ...load(sym, day.slice(0, 7))]; } catch { continue; }
    const a = m1.findIndex(b => tradingDay(b.t) === day); if (a < 3000) continue;
    let z = a; while (z + 1 < m1.length && tradingDay(m1[z + 1].t) === day) z++;
    const tick = SYMBOLS[sym].tick;
    for (const [key, cfg] of Object.entries(SETUPS)) {
      if (full(key)) continue;
      // M15 playbook: no trading on NFP sessions (first Friday of the month)
      if (key === 'm15' && +day.slice(8) <= 7 && new Date(day + 'T12:00:00Z').getUTCDay() === 5) continue;
      const [from, to] = windows[key];
      const marks = [];
      for (let i = a; i < z - 60; i++) { const m = pt(m1[i].t); if (m >= from && m < to && etMin(m1[i].t) % cfg.tf === cfg.tf - 1) marks.push(i); }
      if (!marks.length) continue;
      const offset = Math.floor(rnd() * marks.length);
      // Practice rule: a valid moment is kept only when its model plan went on to reach the target,
      // and a wait moment only when the tempting trade did not.
      let near = null, valid = null, scanned = 0;
      for (let j = 0; j < marks.length && !valid; j++) {
        const i = marks[(offset + j) % marks.length];
        const mk = market(m1, i, tick);
        // MS-LSD needs a clear 4H trend, so skip the costly checks when there is none
        if (key === 'mslsd' && E.trend(mk.tf(240, 120), 1) === 'range') continue;
        const macro = key === 'dtr' ? macroOf(mk) : null;
        if (key === 'dtr' && !macro) continue;
        const r = analyze(key, mk, macro);
        const play = () => playModel(key, m1, i, r.best.side, r.best.plan, tick, pt);
        if (r.answer === 'long' || r.answer === 'short') {
          if (bank[key][r.answer].length < PER && won(play())) { valid = [sym, day, m1[i].t, macro || 0]; bank[key][r.answer].push(valid); }
        } else if (r.answer === 'wait' && r.best.failed === 1 && !near && bank[key].wait.length < PER) {
          const x = r.best.plan ? play() : null;
          if (!x || (!won(x) && x.r <= .25)) near = [sym, day, m1[i].t, macro || 0];
        }
        if (++scanned > 900) break;
      }
      if (near && bank[key].wait.length < PER && (!valid || rnd() < .5)) bank[key].wait.push(near);
    }
    if (n % 100 === 0) console.log(n, Object.entries(bank).map(([k, v]) => `${k}:${v.long.length}/${v.short.length}/${v.wait.length}`).join(' '));
    while (Object.keys(months).length > 40) delete months[Object.keys(months)[0]];
    if (n % 25 === 0) { writeFileSync(OUT + '.tmp', JSON.stringify(bank)); renameSync(OUT + '.tmp', OUT); }
  }
  console.log(n, Object.entries(bank).map(([k, v]) => `${k}:${v.long.length}/${v.short.length}/${v.wait.length}`).join(' '));
  writeFileSync(OUT + '.tmp', JSON.stringify(bank)); renameSync(OUT + '.tmp', OUT);
  const thin = Object.entries(bank).flatMap(([k, v]) => Object.entries(v).filter(([c, a]) => a.length < floorFor(k, c) && !(ONLY && !ONLY.includes(k))).map(([c, a]) => `${k} ${c}=${a.length} (floor ${floorFor(k, c)})`));
  if (thin.length) { console.error('BANK TOO THIN:', thin.join(', ')); process.exitCode = 1; }
}

function offline() {
  const files = [];
  const walk = d => { for (const f of readdirSync(d)) { const p = d + '/' + f; if (statSync(p).isDirectory()) walk(p); else if (!f.startsWith('.')) files.push(p); } };
  ['css', 'js', 'img', 'fonts', 'docs', 'data'].forEach(walk);
  files.push('index.html', 'manifest.webmanifest', 'icon.svg', 'icon-180.png', 'icon-192.png', 'icon-512.png');
  const list = files.sort().map(p => { const b = readFileSync(p); return [p, b.length, createHash('sha1').update(b).digest('hex').slice(0, 10)]; });
  writeFileSync('offline.json', JSON.stringify({ files: list }));
  console.log('offline.json', list.length, 'files', (list.reduce((a, x) => a + x[1], 0) / 1e6).toFixed(1), 'MB');
}
if (process.argv[2] !== 'offline') scenarios();
if (!ONLY) offline();
