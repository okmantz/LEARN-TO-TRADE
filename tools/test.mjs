// Checks the rules behind the app: node tools/test.mjs
import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
globalThis.localStorage = { getItem: () => null, setItem() {} };
globalThis.fetch = async u => {
  const p = path.join(root, String(u));
  if (!fs.existsSync(p)) return new Response(null, { status: 404 });
  return new Response(fs.readFileSync(p));
};
const imp = n => import(path.join(root, 'js', n));
const E = await imp('engine.js'), D = await imp('data.js');
const { SCENES } = await imp('scenes.js'), { CONCEPTS, GROUPS } = await imp('concepts.js'), { GUIDES } = await imp('guides.js');
const { SETUPS, market, analyze, pt } = await imp('setups.js'), { simulate, playModel } = await imp('outcome.js'), { DRILLS } = await imp('drills.js'), { CARDS, VIDEOS } = await imp('content.js');
let fails = 0, checks = 0;
const ok = (c, m) => { checks++; if (!c) { fails++; console.log('FAIL', m); } };
const bars = id => SCENES[id].candles.map(([o, h, l, c], i) => ({ t: i * 300, o, h, l, c, v: 1 }));

// animated scenes must show what they say they show
for (const [id, s] of Object.entries(SCENES)) {
  s.candles.forEach(([o, h, l, c], i) => ok(h >= Math.max(o, c) && l <= Math.min(o, c), `${id} candle ${i} is impossible`));
  for (const st of s.steps) ok(st.n >= 1 && st.n <= s.candles.length && st.say, `${id} step`);
}
const has = (id, fn, what) => ok(fn(bars(id)), `${id}: engine does not find ${what}`);
const focus = id => SCENES[id].steps.flatMap(s => s.ov).filter(o => o.kind === 'focus').map(o => o.i);
const boxes = id => SCENES[id].steps.flatMap(s => s.ov).filter(o => o.kind === 'box');
has('fvg', b => E.fvgs(b).some(g => boxes('fvg').some(x => Math.abs(x.bot - g.bot) < .01 && Math.abs(x.top - g.top) < .01)), 'the drawn gap');
has('ob', b => E.orderBlocks(b).some(z => boxes('ob').some(x => Math.abs(x.bot - z.bot) < .01 && Math.abs(x.top - z.top) < .01)), 'the drawn order block');
has('sd', b => E.sdPatterns(b).some(p => p.code === 'DBR' && boxes('sd').some(x => Math.abs(x.bot - p.bot) < .01 && Math.abs(x.top - p.top) < .01)), 'the drawn zone');
has('bos', b => E.structure(b, 1).some(e => e.type === 'BOS'), 'a BOS');
has('choch', b => E.structure(b, 1).some(e => e.type === 'CHoCH'), 'a CHoCH');
has('sweep', b => E.structure(b, 1).some(e => e.type === 'sweep'), 'a sweep');
has('liquidity', b => E.equalLevels(b).length > 0, 'equal levels');
has('trend', b => E.trendFrom(E.swings(b)) === 'up' && E.trend(b) === 'up', 'an uptrend');
has('swings', b => E.swings(b).map(p => p.i + p.type).join() === '2H,5L,8H', 'the marked swings');

// "is it or isn't it" cases: each answer must be what the engine says
const { CASES } = await imp('cases.js');
for (const [id, list] of Object.entries(CASES)) list.forEach((x, n) => {
  const b = x.candles.map(([o, h, l, c], i) => ({ t: i * 300, o, h, l, c, v: 1 })), last = b.length - 1, [kind, p1, p2] = x.check;
  ok(b.every(k => k.h >= Math.max(k.o, k.c) && k.l <= Math.min(k.o, k.c)), `case ${id} ${n}: impossible candle`);
  ok(x.options.includes(x.answer), `case ${id} ${n}: answer not offered`);
  const yes = v => (v ? 'Yes' : 'No');
  let got;
  if (kind === 'swing') got = yes(E.swings(b).some(p => p.i === p1 && p.type === p2));
  else if (kind === 'fvg') got = yes(E.fvgs(b).some(g => g.i === p1));
  else if (kind === 'event') { const e = E.structure(b, 1).filter(e => e.k === last); got = p1 === null ? (e.length ? 'something' : 'Nothing yet') : e.some(e => e.type === p1) ? x.answer : 'other'; }
  else if (kind === 'isSweep') got = yes(E.structure(b, 1).some(e => e.k === last && e.type === 'sweep'));
  else if (kind === 'eq') got = yes(E.equalLevels(b).some(g => g.type === 'H' && !g.taken));
  else if (kind === 'ob') got = yes(E.orderBlocks(b).some(z => z.dir === 'up'));
  else if (kind === 'broken') { const z = E.orderBlocks(b).find(z => z.dir === 'up'); got = z ? yes(z.broken !== null) : 'no zone'; }
  else if (kind === 'discount') got = yes(b[last].c < (p1 + p2) / 2);
  else if (kind === 'orb') got = yes(b[last].c > Math.max(...b.slice(0, 3).map(k => k.h)));
  ok(got === x.answer, `case ${id} ${n}: engine says ${got}, case says ${x.answer}`);
});

// content links
const ids = new Set(CONCEPTS.map(c => c.id)), drills = new Set(DRILLS.map(d => d.id));
ok(ids.size === CONCEPTS.length, 'duplicate concept id');
for (const c of CONCEPTS) {
  ok(GROUPS.includes(c.group), `${c.id} group`);
  for (const d of c.drills || []) ok(drills.has(d), `${c.id} -> missing drill ${d}`);
  if (c.scene) ok(SCENES[c.scene], `${c.id} -> missing scene`);
  if (c.setup) ok(SETUPS[c.setup], `${c.id} -> missing setup`);
  if (c.strategy) ok(GUIDES[c.strategy], `${c.id} -> missing guide`);
  if (c.example) ok(['swings', 'trend', 'structure', 'liquidity', 'fvg', 'ob', 'sd'].includes(c.example.kind), `${c.id} -> unhandled example ${c.example.kind}`);
}
for (const [k, g] of Object.entries(GUIDES)) {
  ok(SCENES[g.scene] && SETUPS[g.setup] && CARDS[k], `${k} guide links`);
  for (const s of g.steps) ok(ids.has(s.c), `${k} step -> missing concept ${s.c}`);
  const docs = JSON.parse(fs.readFileSync(path.join(root, 'docs/manifest.json')));
  for (const d of g.docs) ok(docs.some(x => x.id === d), `${k} -> missing doc ${d}`);
}
for (const [, , c] of VIDEOS) ok(c === null || ids.has(c), `video -> ${c}`);

// order fills
const m = (o, h, l, c, i) => ({ t: 1.7e9 + i * 60, o, h, l, c });
const series = [m(100, 100, 100, 100, 0), m(100, 101, 99.5, 101, 1), m(101, 106, 100.5, 105, 2), m(105, 105, 90, 92, 3)];
let r = simulate(series, 0, { side: 'long', entry: 100, sl: 98, tp: 105 }, { tick: .25, minute: () => 600 });
ok(r.result === 'target' && r.r > 2 && r.r < 2.5, `long target ${JSON.stringify(r)}`);
r = simulate(series, 0, { side: 'short', entry: 100, sl: 103, tp: 95 }, { tick: .25, minute: () => 600 });
ok(r.result === 'stop' && r.r <= -1, 'short stop');
r = simulate([series[0], m(100, 110, 90, 100, 1), m(100, 110, 90, 100, 2)], 0, { side: 'long', entry: 100, sl: 95, tp: 105 }, { tick: .25, minute: () => 600 });
ok(r.result === 'stop', 'stop wins when both are inside one candle');
r = simulate(series, 0, { side: 'long', entry: 80, sl: 75, tp: 95 }, { tick: .25, minute: () => 600 });
ok(r.result === 'unfilled', 'far limit is not filled');

// strategy management simulation (taught rules must be the simulated rules)
{
  const up = [m(100,100,100,100,0), m(100,104,100,103,1), m(103,105,102,104,2), m(104,105,100,101,3), m(101,101,99,100,4)];
  // DTR halfway BE: halfway to 106 is 103, reached bar1, then back to entry -> breakeven, not target/stop
  let x = simulate(up, 0, { side:'long', entry:100, sl:98, tp:106 }, { tick:.25, minute:()=>600, manage:'dtr' });
  ok(x.result === 'breakeven' && Math.abs(x.r) < .2, `dtr halfway BE ${JSON.stringify(x)}`);
  // ORB leave-alone: same path without management does not stop at entry
  x = simulate(up, 0, { side:'long', entry:100, sl:98, tp:106 }, { tick:.25, minute:()=>600, manage:null });
  ok(x.result !== 'breakeven', `orb unmanaged ${JSON.stringify(x)}`);
  // M15 partial: half banked halfway (103 = +1.5R on 2pt risk -> +0.75R), rest stopped at entry after swing break
  x = simulate(up, 0, { side:'long', entry:100, sl:98, tp:106 }, { tick:.25, minute:()=>600, manage:'m15', beTrigger:104 });
  ok(x.partial && x.r > .4 && x.r < 1.1, `m15 partial+BE ${JSON.stringify(x)}`);
}
// brush-up cards exist for every graded setup, with traps and sources
{
  const { BRUSHUP } = await imp('brushup.js');
  for (const k of Object.keys(SETUPS)) ok(BRUSHUP[k]?.recap && BRUSHUP[k].checklist.length >= 3 && BRUSHUP[k].traps.length >= 2 && BRUSHUP[k].example && BRUSHUP[k].source, `brushup ${k}`);
}
// drill bank: every sampled answer must be reproduced by the rules
const bank = JSON.parse(fs.readFileSync(path.join(root, 'data/scenarios.json')));
const n = +(process.argv[2] || 12);
for (const key of Object.keys(SETUPS)) for (const cls of ['long', 'short', 'wait']) {
  const list = bank[key][cls];
  ok(list.length >= 20, `${key} ${cls} has only ${list.length}`);
  for (let i = 0; i < n; i++) {
    if (i >= list.length) break;
    const [sym, day, t, macro] = list[n >= list.length ? i : Math.floor(i * list.length / n)];
    const m1 = await D.loadWindow(sym, day, 1), cur = m1.findIndex(b => b.t === t);
    const a = analyze(key, market(m1, cur, D.SYMBOLS[sym].tick), macro || null);
    ok(a.answer === cls, `${key} ${cls} ${sym} ${day}: rules now say ${a.answer}`);
    if (i === 0) { // no lookahead: truncating at the decision bar must not change the verdict
      const cut = analyze(key, market(m1.slice(0, cur + 1), cur, D.SYMBOLS[sym].tick), macro || null);
      ok(cut.answer === a.answer, `${key} ${cls} ${day}: lookahead leak, truncated says ${cut.answer}`);
      if (key === 'dtr' && cls === 'long') ok(analyze(key, market(m1, cur, D.SYMBOLS[sym].tick), 'short').answer !== 'long', 'dtr macro restriction');
    }
    // the practice promise: every valid moment wins, and no wait moment's tempting trade does
    if (a.best.plan) {
      const r = playModel(key, m1, cur, a.best.side, a.best.plan, D.SYMBOLS[sym].tick, pt);
      const won = r.result === 'target' || (r.result === 'stop' && r.r >= 1);
      ok(cls === 'wait' ? !won : won, `${key} ${cls} ${sym} ${day} ${t}: ${r.result} ${r.r}R`);
    }
    if (cls !== 'wait' && a.best.plan) {
      const p = a.best.plan, long = cls === 'long';
      ok(long ? p.sl < p.entry && p.tp > p.entry : p.sl > p.entry && p.tp < p.entry, `${key} ${cls} ${day} plan is on the wrong side`);
    }
  }
}
// DTR sequences: the leg launches from the M30 area, and grading follows the candle order
{
  const { dtrScenes, cut, judge } = await imp('dtrscene.js'), { gradeFib } = await imp('drills.js');
  const m1 = await D.loadWindow('NQ', '2025-06-16', 1), list = dtrScenes(m1);
  ok(list.filter(x => x.kind === 'valid').length >= 2 && list.length >= 3, `dtr scenes: ${list.length}`);
  for (const sc of list) {
    const k = sc.side === 'long' ? 1 : -1, w = cut(m1, sc, (sc.confirm ?? sc.invalid) + 1);
    ok((sc.c - sc.o) * k > 0 && Math.abs(sc.level - (sc.o + sc.c) / 2) < 1e-6 && sc.touch > sc.e, `scene ${sc.t} leg`);
    ok(Math.abs(sc.o - sc.mid.p) <= sc.size + 4 * sc.mid.w && w.s >= 0 && w.e < w.bars.length, `scene ${sc.t} starts near its M30 area`);
    if (sc.kind === 'valid') ok(judge(w, 'valid', w.confirm, 'enter').ok && !judge(w, 'valid', w.e, 'enter').ok && judge(w, 'valid', w.confirm + 4, 'enter').v === 'late' && judge(w, 'valid', w.confirm, 'skip').v === 'missed', `scene ${sc.t} grading`);
    else ok(judge(w, 'invalid', w.invalid, 'skip').ok && !judge(w, 'invalid', w.invalid, 'enter').ok && judge(w, 'invalid', w.e, 'skip').v === 'lucky', `scene ${sc.t} grading`);
  }
  // close counts for a fib, a clearly different leg does not
  const q = { fib: { o: 100, c: 120, level: 110 }, bars: [], decimals: 2 };
  ok(gradeFib(100, 120, q).exact && gradeFib(120, 100, q).ok, 'exact fib, either direction');
  ok(gradeFib(98, 121.5, q).ok && gradeFib(102, 122, q).ok, 'near fib passes');
  ok(!gradeFib(100, 140, q).ok && !gradeFib(90, 110, q).ok && !gradeFib(110, 120, q).ok, 'wrong fib fails');
}
// every skill drill must build a question that can be answered and is internally consistent
{
  const { useOptions } = await imp('drills.js'), { HINTS } = await imp('coach.js');
  const reps = +(process.env.DRILL_REPS || 4);
  for (const set of [null, { sym: 'GC', tf: '1' }, { sym: 'ES', tf: '60' }]) {
    useOptions(set);
    for (const d of DRILLS) {
      if (!d.id.startsWith('rules-')) ok(HINTS[d.id], `drill ${d.id} has no hint`);
      for (let r = 0; r < (set ? 1 : reps); r++) {
        let q; try { q = await d.make(); } catch (e) { ok(false, `drill ${d.id} ${JSON.stringify(set)}: ${e.message}`); continue; }
        const at = `drill ${d.id}`, n = q.bars?.length ?? 0, inside = i => Number.isInteger(i) && i >= 0 && i < n;
        ok(q.prompt && q.explain && !/undefined|NaN/.test(q.prompt + q.explain), `${at} text: ${q.prompt} | ${q.explain}`);
        if (q.kind === 'choice') { const v = q.options.map(o => o[0]); ok(v.includes(q.answer) && new Set(v).size === v.length && v.length >= 2, `${at} options ${v} answer ${q.answer}`); }
        else if (q.kind === 'tapOne' || q.kind === 'tapMany') ok(q.targets.length && q.targets.every(inside) && !q.targets.some(i => (q.neutral || []).includes(i)), `${at} targets ${q.targets} of ${n}`);
        else if (q.kind === 'tapPrice') ok(Number.isFinite(q.target) && q.tol > 0, `${at} price target`);
        else if (q.kind === 'draw') ok(q.tool === 'fib' ? Math.abs(q.fib.c - q.fib.o) > 0 && Math.abs((q.fib.o + q.fib.c) / 2 - q.fib.level) < 1e-6 : q.tool === 'hline' ? Number.isFinite(q.line) && q.tol > 0 : q.zone.top > q.zone.bot && inside(q.zone.from) && inside(q.zone.to), `${at} draw target`);
        else ok(false, `${at} unknown kind`);
      }
    }
  }
  useOptions(null);
}
// the personal path: weak skills come first and mistakes send you back
{
  const { state } = await imp('ui.js'), P = await imp('path.js');
  for (const k of P.CORE) for (const s of P.PATHS[k]) {
    for (const d of s.drills || []) ok(drills.has(d), `path ${k}.${s.id} -> missing drill ${d}`);
    if (s.learn?.includes('/concept/')) ok(ids.has(s.learn.split('/').pop()), `path ${k}.${s.id} -> missing lesson`);
  }
  const log = (id, n, good, at = 1000) => (state.skills[id] = { n, ok: good, last: [], log: Array.from({ length: n }, (_, i) => [at + i, i < good ? 1 : 0]) });
  ok(P.status('mslsd').current.id === 'swings', 'a new person starts at swings');
  log('highs', 10, 9); ok(P.status('mslsd').current.id === 'trend', 'passing a step moves on');
  state.path.placement['mslsd.trend'] = 2; ok(P.status('mslsd').current.id === 'breaks', 'placement skips a known step');
  state.tradeDrills = [1, 2, 3].map(i => ({ key: 'mslsd', ok: false, mistakes: ['zone'], at: 5000 + i }));
  ok(P.status('mslsd').current.id === 'ob', 'repeated order block misses jump the queue');
  log('draw-ob', 10, 10, 9000); ok(P.status('mslsd').current.id === 'breaks', 'drilling it clears the flag');
  state.tradeDrills = [];
}
// the published backtest: the files agree with the rules, the shortcut in the runner changes nothing, losers are kept
{
  const B = await import(path.join(root, 'tools', 'backtest.mjs')), S = await imp('btstats.js');
  const cwd = process.cwd(); process.chdir(root);
  const summary = JSON.parse(fs.readFileSync('data/backtest/summary.json'));
  for (const key of B.KEYS) for (const sym of B.SYMS) {
    const j = JSON.parse(fs.readFileSync(`data/backtest/${key}-${sym}.json`)), t = j.trades.map(r => Object.fromEntries(j.cols.map((k, i) => [k, r[i]])));
    const s = S.summarize(t, sym), m = summary[key].markets[sym];
    ok(s.n === m.n && s.usd === m.usd && s.r === m.r, `backtest ${key} ${sym}: summary matches its trades`);
    ok(s.wins < s.n && t.every((x, i) => !i || x.t > t[i - 1].tExit), `backtest ${key} ${sym}: losers kept, one position at a time`);
  }
  const m1 = B.loadAll('NQ'), at = d => m1.findIndex(b => D.tradingDay(b.t) >= d), from = at('2023-03-01'), to = at('2023-03-09');
  for (const key of B.KEYS) {
    const { skip } = B.skipDays('NQ', key), a = B.run(key, 'NQ', m1, { from, to, skip }), b = B.run(key, 'NQ', m1, { from, to, skip, useGate: false });
    ok(JSON.stringify(a) === JSON.stringify(b), `backtest ${key}: the shortcut changes nothing`);
    const saved = JSON.parse(fs.readFileSync(`data/backtest/${key}-NQ.json`)).trades.filter(r => r[0] >= m1[from].t && r[0] < m1[to].t);
    ok(JSON.stringify(a) === JSON.stringify(saved), `backtest ${key}: saved trades are what the rules give today`);
  }
  process.chdir(cwd);
}
console.log(`${checks - fails} of ${checks} checks passed`);
process.exit(fails ? 1 : 0);
