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
const { floorFor } = await import(path.join(root, 'tools', 'floors.mjs'));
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

// live orders (take or skip): the same conservative fills, stepped one candle at a time
{
  const B = await imp('broker.js');
  const c = (o, h, l, cl) => ({ o, h, l, c: cl });
  let p = B.placeOrder({ side: 'long', entry: 100, sl: 98, tp: 104 }, 100, .25);
  ok(p.status === 'open' && p.entry === 100.25, 'market order fills with a tick of slippage');
  B.stepOrder(p, c(100, 105, 99, 104)); ok(p.result === 'target' && p.r > 1.6 && p.r < 1.8, `live target ${p.r}`);
  p = B.placeOrder({ side: 'long', entry: 100, sl: 98, tp: 104 }, 100, .25);
  B.stepOrder(p, c(100, 105, 97, 100)); ok(p.result === 'stop' && p.r <= -1, 'stop wins when both are inside one candle');
  p = B.placeOrder({ side: 'short', entry: 102, sl: 104, tp: 96 }, 100, .25);
  ok(p.type === 'limit' && p.status === 'working', 'short above the market is a limit');
  B.stepOrder(p, c(100, 101, 99, 100)); ok(p.status === 'working', 'limit waits');
  B.stepOrder(p, c(101, 102.5, 95, 96)); ok(p.status === 'open', 'no target credit on the fill candle');
  ok(B.takeHalf(p, 99) && !B.takeHalf(p, 99), 'half comes off once');
  ok(B.moveStop(p, 102, 99) && !B.moveStop(p, 98, 99), 'a stop cannot be moved through the price');
  B.stepOrder(p, c(99, 103, 99, 102)); ok(p.result === 'trailed' && p.r > 0, `half banked then stopped at entry ${p.r}`);
  p = B.placeOrder({ side: 'long', entry: 90, sl: 88, tp: 96 }, 100, .25); B.closeNow(p, 100);
  ok(p.result === 'cancelled' && p.r === null, 'cancel before the fill costs nothing');
}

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
  ok(list.length >= floorFor(key, cls), `${key} ${cls} has only ${list.length}`);
  ok(new Set(list.map(x => `${x[0]}|${x[2]}`)).size === list.length, `${key} ${cls} repeats a moment`);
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
    // valid moments are kept win or lose: the bank must not teach a survivorship win rate.
    // (Outcome is still simulated here so a broken plan cannot hide in the bank.)
    if (a.best.plan) {
      const r = playModel(key, m1, cur, a.best.side, a.best.plan, D.SYMBOLS[sym].tick, pt);
      // a DTR limit rests at the 0.50 and can honestly go unfilled by the end of the session
      ok(['target', 'stop', 'breakeven', 'time', ...(key === 'dtr' ? ['unfilled'] : [])].includes(r.result), `${key} ${cls} ${sym} ${day} ${t}: ${r.result} ${r.r}R`);
    }
    if (cls !== 'wait' && a.best.plan) {
      const p = a.best.plan, long = cls === 'long';
      ok(long ? p.sl < p.entry && p.tp > p.entry : p.sl > p.entry && p.tp < p.entry, `${key} ${cls} ${day} plan is on the wrong side`);
    }
  }
}
// The DTR machine: every trade it takes obeys its own rules, and it never reads ahead.
{
  const { createDTR, RULES } = await imp('dtr.js');
  const m1 = await D.loadWindow('NQ', '2025-06-16', 1);
  const run = (bars, opts) => { const M = createDTR(.25, opts), out = []; for (const b of bars) out.push(...M.push(b)); return out; };
  const cut = Math.floor(m1.length * .6);
  for (const [name, opts] of [['confirmed', {}], ['limit', { confirm: false, target: 'r' }]]) {
    const fills = run(m1, opts), early = run(m1.slice(0, cut), opts);
    ok(fills.length >= 5, `dtr ${name} fills: ${fills.length}`);
    ok(JSON.stringify(early) === JSON.stringify(fills.filter(f => f.fill <= m1[cut - 1].t)), `dtr ${name} gives the same fills without the later candles`);
    for (const f of fills) {
      const s = f.side, risk = (f.entry - f.sl) * s, half = (f.leg.o + f.leg.c) / 2, rr = (f.tp - f.entry) * s / risk;
      ok(risk > 0 && (f.zone.c - f.zone.o) * s > 0, `dtr ${name} trades only the side of the zone candle with a real stop`);
      if (name === 'limit') ok(Math.abs((f.leg.origin - f.sl) * s - RULES.stopTicks * .25) < .01, `dtr limit stop sits past the leg start: ${f.sl} vs ${f.leg.origin}`);
      if (name === 'limit') { ok(Math.abs(rr - RULES.targetR) * risk <= .5, `dtr limit target is ${RULES.targetR}R: ${rr}`); ok(Math.abs(f.entry - half) <= .25, `dtr limit entry is the 0.50: ${f.entry} vs ${half}`); }
      else {
        ok((f.entry - half) * s >= -.25, `dtr confirmed entry closes back on the trade side of the 0.50: ${f.entry} vs ${half}`);
        ok((f.entry - half) * s <= RULES.chase * Math.abs(f.leg.c - f.leg.o) + .25, `dtr confirmed entry does not chase: ${f.entry} vs ${half}`);
        ok(rr >= RULES.minTargetR - .05, `dtr target is never right in front of price: ${rr}`);
      }
    }
  }
}

// the course arithmetic
{
  const M = await imp('dtrmath.js');
  ok(M.size('MNQ', 14, 100).contracts === 3 && M.size('MNQ', 30, 100).contracts === 1 && M.size('MNQ', 60, 100).contracts === 0, 'course sizing examples');
  ok(M.size('MNQ', 20, 120).contracts === 3 && M.halfway(3628, 3614) === 3621, 'course quiz numbers');
  ok(M.lossesSurvived(2000, 200) === 10 && M.requiredTotal(3000, 1800, 50) === 3600 && M.trailingFloor(50000, 50900, 2000) === 48900, 'course evaluation numbers');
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
        else if (q.kind === 'custom') {
          ok(typeof q.mount === 'function' && n > 10 && q.sym, `${at} custom drill`);
          if (q.type === 'plan') { const k = q.plan.side === 'long' ? 1 : -1; ok((q.plan.entry - q.plan.sl) * k > 0 && (q.plan.tp - q.plan.entry) * k > 0 && q.stopTol > 0 && q.tpTol > 0, `${at} plan levels`); }
          if (q.type === 'audit') ok(q.rules.length > 2 && q.rules.every(x => x.pass) === q.valid, `${at} checklist disagrees with the call`);
          if (q.type === 'live') ok(['valid', 'invalid'].includes(q.scene), `${at} live scene`);
        }
        else ok(false, `${at} unknown kind`);
      }
    }
  }
  useOptions(null);
}
// the coached path: one chapter per rule, in order, finished by clean runs on real charts
{
  const { state } = await imp('ui.js'), P = await imp('path.js'), W = await imp('walk.js'), C = await imp('course.js'), G = await imp('guides.js'), A = await imp('scenes.js');
  for (const k of P.CORE) {
    const list = P.PATHS[k], phases = list.filter(c => c.kind === 'chapter').map(c => c.phase);
    ok(new Set(list.map(c => c.id)).size === list.length && list.at(-2).kind === 'full' && list.at(-1).kind === 'solo', `path ${k}: unique chapters, ending full then solo`);
    ok(phases.length >= 4 && G.GUIDES[k], `path ${k}: a chapter for every phase`);
    for (const c of list.filter(c => c.kind === 'chapter')) {
      const sc = A.SCENES[c.scene[0]];
      ok(sc && c.scene[2] < sc.steps.length, `path ${k}.${c.id}: animation exists`);
      ok(c.see.length === 3, `path ${k}.${c.id}: three things to look for`);
    }
    const [one, two] = list;
    ok(P.status(k).current.id === one.id, `path ${k}: starts at chapter 1`);
    P.recordRun(k, one.id, { good: 1, total: 4, right: true }); ok(!P.status(k).steps[0].done, `path ${k}: a messy run does not count`);
    for (let i = 0; i < P.NEED.chapter; i++) P.recordRun(k, one.id, { good: 4, total: 4, right: true });
    ok(P.status(k).current.id === two.id, `path ${k}: clean runs move on`);
    P.checkOff(k, two.id); ok(P.status(k).steps[1].done, `path ${k}: a chapter can be checked off`);
  }
  state.coach = {};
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
// every saved trade can be redrawn: the same setup, stop and target come back at its decision candle
{
  const B = await import(path.join(root, 'tools', 'backtest.mjs')), T = await imp('trademarkup.js'), cwd = process.cwd(); process.chdir(root);
  for (const sym of B.SYMS) {
    const all = B.loadAll(sym), month = t => new Date(t * 1000).toISOString().slice(0, 7);
    for (const key of B.KEYS) {
      const j = JSON.parse(fs.readFileSync(`data/backtest/${key}-${sym}.json`));
      let good = 0, tried = 0;
      for (let n = 0; n < j.trades.length; n += Math.ceil(j.trades.length / 25)) {
        const t = Object.fromEntries(j.cols.map((k, i) => [k, j.trades[n][i]]));
        const d = new Date(t.day.slice(0, 7) + '-15T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() - 3);
        const m1 = all.filter(b => month(b.t) >= month(d.getTime() / 1000) && D.tradingDay(b.t).slice(0, 7) <= t.day.slice(0, 7));
        const m = T.buildMarkup(key, m1, t, D.SYMBOLS[sym].tick); tried++;
        if (m?.valid && Math.abs(m.plan.sl - t.sl) < .006 && Math.abs(m.plan.tp - t.tp) < .006 && m.rules.some(r => r.items.length)) good++;
      }
      ok(good === tried, `trade page ${key} ${sym}: ${good} of ${tried} sampled trades redraw`);
    }
  }
  process.chdir(cwd);
}
// fill rules added for the tests in docs/preregistration.md
{
  const bar = (o, h, l, c, i) => ({ t: 1.7e9 + i * 60, o, h, l, c });
  // the candle that reaches halfway and closes back through the entry is out at entry, not at a later open
  const x = simulate([bar(100, 100, 100, 100, 0), bar(100, 104, 99, 99.5, 1), bar(99, 99, 98.5, 99, 2)], 0, { side: 'long', entry: 100, sl: 98, tp: 106 }, { tick: .25, minute: () => 600, manage: 'dtr' });
  ok(x.result === 'breakeven' && x.end === 1 && x.exit === x.entry - .25, `same-candle breakeven ${JSON.stringify(x)}`);
  ok(x.mfe === 1.67 && x.events.length === 1 && x.events[0][1] === 'be', `excursion and events are stored ${JSON.stringify(x)}`);
  const F = await imp('fwdstats.js');
  const lock = { sym: 'NQ', size: 'micro', risk: 300 };
  ok(F.contracts(lock, 20000, 19900) === 1 && F.contracts(lock, 20000, 19800) === 0 && F.contracts(lock, 20000, 19970) === 5, 'ORB sizing rounds down');
  const trades = (n, r) => Array.from({ length: n }, () => ({ outcome: { r, usd: r * 300 } }));
  ok(F.orbReport(trades(39, .5)).status === 'running' && F.orbReport(trades(40, .05)).status === 'continue' && F.orbReport(trades(40, .049)).status === 'end', 'ORB decision at 40 trades');
  ok(F.orbReport(trades(13, -1)).status === 'drawdown' && F.orbReport(trades(12, -1)).status === 'running', 'ORB drawdown stop past 12R');
  const log = (grade, r, n) => Array.from({ length: n }, () => ({ grade, taken: true, outcome: { r }, void: null }));
  ok(F.gradeReport([...log('A', 1, 25), ...log('B', 0, 24)]).verdict === null && F.gradeReport([...log('A', 1, 25), ...log('B', 0, 25)]).verdict === 'informative' && F.gradeReport([...log('A', 0, 41), ...log('B', 0, 9)]).ready === false, 'graded log reads only at 50, with 10 in each group');
  ok(F.planError({ side: 'long', entry: 100, stop: 101, target: 105 }) && !F.planError({ side: 'short', entry: 100, stop: 101, target: 95 }), 'a plan needs its stop and target on the right sides');
}
// progress numbers, the review queue, tiers, onboarding, prop rules and journal flags
{
  const M = await imp('metrics.js'), P = await imp('prop.js'), O = await imp('onramp.js'), R = await imp('routine.js'), F = await imp('define.js'), Mo = await imp('modes.js'), Mg = await imp('manage.js'), Off = await imp('offline.js'), { REMEDY, MISTAKES } = await imp('remedy.js');
  ok(M.rate(3, 3).includes('n=3') && M.rate(3, 3).includes('too few') && M.rate(0, 0) === 'no data yet', 'a percentage carries its sample size');
  const s = {};
  M.srsNote(s, 'd:trend', false, '2026-01-01'); ok(s.srs['d:trend'].due === '2026-01-02', 'a miss is due tomorrow');
  M.srsNote(s, 'd:trend', true, '2026-01-01'); ok(s.srs['d:trend'].level === 0, 'right before the due date does not advance');
  for (const [day, next] of [['2026-01-02', '2026-01-05'], ['2026-01-05', '2026-01-12'], ['2026-01-12', '2026-02-02']]) { M.srsNote(s, 'd:trend', true, day); ok(s.srs['d:trend'].due === next, `review interval after ${day}`); }
  M.srsNote(s, 'd:trend', true, '2026-02-02'); ok(!s.srs['d:trend'], 'learned items leave the queue');
  for (let i = 0; i < 15; i++) M.srsNote(s, 'd:x' + i, false, '2026-01-01');
  ok(M.dueItems(s, '2026-01-09').length === M.DAILY_CAP, 'daily cap');
  for (let i = 0; i < 20; i++) M.noteTier(s, 'a', true);
  ok(M.tierOf(s, 'a') === 1, 'promote at 80% over 20');
  for (let i = 0; i < 20; i++) M.noteTier(s, 'a', i % 2 === 0);
  ok(M.tierOf(s, 'a') === 0, 'demote under 60%');
  M.noteDecision(s, true, true); M.noteDecision(s, true, true); ok(s.waits.streak === 2, 'stand-aside streak');
  M.noteDecision(s, true, false); ok(s.waits.streak === 0 && s.waits.best === 2, 'streak resets');
  for (const d of Object.values(REMEDY)) ok(drills.has(d), `remedy -> missing drill ${d}`);
  for (const id of Object.keys(REMEDY)) ok(MISTAKES[id], `remedy for unknown mistake ${id}`);
  ok(O.placeFrom({ from: 't58' }).key === 'dtr' && O.placeFrom({ from: 'other', point: 'right', r: 'right' }).key === 'orb' && !O.placeFrom({ point: 'right', r: 'right' }).vocab, 'placement picks one first strategy');
  let p = P.newProp('50k'); P.endDay(p, 2500); ok(P.floor(p) === 50000 && p.status === 'active', 'trailing floor stops at the start');
  P.endDay(p, 600); ok(p.status === 'active', 'one big day does not pass: consistency and winning days');
  p = P.newProp('50k'); for (let i = 0; i < 5; i++) P.endDay(p, 650); ok(p.status === 'passed', 'five even winning days pass');
  p = P.newProp('50k'); P.endDay(p, -2100); ok(p.status === 'failed' && P.restart(p).attempts.length === 1, 'drawdown fails and the attempt is kept');
  ok(P.overSize(P.newProp('50k'), 6, false) && !P.overSize(P.newProp('50k'), 50, true) && P.inBlackout(511) && !P.inBlackout(600), 'size limit and blackout');
  const e = { date: '2026-01-01', side: 'short', setup: 'm15', entry: 100, stop: 110, qty: 10, point: 20, time: '11:00' };
  const flags = R.deviations(e, { settings: { account: 50000, riskPct: 1 }, routine: { '2026-01-01': { macro: 'long', maxRisk: 300 } } });
  ok(['oversize', 'window', 'macro'].every(f => flags.includes(f)), `journal flags ${flags}`);
  ok(F.findTerm('the fair value gap held')?.term === 'FVG' && !F.findTerm('a bright idea'), 'glossary matching');
  ok(Mo.gradeOf({ valid: true, side: 'long' }, 'up') === 'A+' && Mo.gradeOf({ valid: true, side: 'long' }, 'range') === 'A' && Mo.gradeOf({ valid: false, failed: 1 }) === 'B+', 'grading rubric');
  const bar = (h_, l, i) => ({ t: 1.7e9 + i * 60, o: 100, h: h_, l, c: (h_ + l) / 2 });
  const path_ = [bar(100, 100, 0), bar(106, 101, 1), bar(101, 99, 2), bar(99, 90, 3)];
  const hw = Mg.fromHalfway(path_, { t: path_[0].t, tExit: path_[3].t, side: 1, entry: 100, sl: 95, tp: 110 });
  ok(hw.results.exit === 1 && hw.results.be === 0 && hw.results.hold === -1 && hw.results.half === 0, `management outcomes ${JSON.stringify(hw.results)}`);
  const files = [['js/app.js'], ['data/NQ/2025-01.bin.gz'], ['data/NQ/2025-03.bin.gz'], ['data/backtest/orb-NQ.json']];
  const first = Off.firstWave(files, { orb: { long: [['NQ', '2025-01-05', 1]], short: [], wait: [] } }, 'orb');
  ok(first.has('js/app.js') && first.has('data/NQ/2025-01.bin.gz') && !first.has('data/NQ/2025-03.bin.gz') && !first.has('data/backtest/orb-NQ.json'), 'offline downloads one strategy first');
  // the app shell lists every script
  const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  for (const f of fs.readdirSync(path.join(root, 'js'))) ok(sw.includes(`'${f.replace('.js', '')}'`) || sw.includes(`'js/${f}'`), `sw.js does not cache js/${f}`);
  ok(sw.includes(`ltt-${(await imp('version.js')).VERSION}'`), 'service worker version matches the app');
}

// regression: Owen's screenshot cases (Dec 27 2026) — zone selection, two-sided touch, CHoCH direction
{
  const { bigCandles } = await imp('setups.js');
  const B = (o, h, l, c, i) => ({ t: i * 1800, o, h, l, c, v: 1 });
  // 80 quiet M30 candles, then one huge bullish displacement, travel on, return to midpoint days later
  const quiet = Array.from({ length: 80 }, (_, i) => B(100, 100.6, 99.4, 100.3, i));
  const big = B(100, 121, 99.5, 120, 80); // body 20, midpoint 110
  const after = [B(120, 124, 119, 123, 81), B(123, 125, 121, 122, 82),
    ...Array.from({ length: 40 }, (_, i) => B(122, 124, 120, 123, 83 + i)), // days away
    B(118, 119, 109.5, 112, 123), // return: range intersects midpoint band
    B(112, 118, 111, 117, 124), B(117, 122, 116, 121, 125), // leaves again
    B(115, 116, 109.8, 111, 126)]; // second return re-arms
  const zones = bigCandles([...quiet, big, ...after]);
  ok(zones[0].mid === 110 && zones[0].size === 20, `big displacement candle is the zone, quiet candles are not: ${JSON.stringify(zones.map(z => z.mid))}`);
  ok(zones[0].touches.length === 2, `zone re-arms on a later return, touches=${zones[0].touches}`);
  // plunge far THROUGH the midpoint without intersecting the band is not a touch
  const plunge = bigCandles([...quiet, big, B(120, 124, 119, 123, 81), B(105, 106, 90, 104, 82), B(104, 105, 95, 100.5, 83)]);
  ok(plunge[0].mid === 110 && plunge[0].touches.length === 0, `plunge through midpoint is not a return: ${JSON.stringify(plunge[0]?.touches)}`);
  // climax candle that never travels another body beyond its midpoint still becomes a zone
  const climax = bigCandles([...quiet, big, B(120, 121, 118, 119, 81), B(119, 120, 112, 113, 82), B(113, 114, 109.6, 111, 83)]);
  ok(climax[0].mid === 110 && climax[0].left !== null, 'climax displacement candle is not disabled by the departure gate');
  // direction invariant: a bearish CHoCH sets bearish major bias (sells only), bullish mirror
  const seq = [[100,102,99,101],[101,104,100,103],[103,106,102,105],[105,106,103,104],[104,105,102,103],[103,104,101,102],[102,103,100,101],[101,107,100,106],[106,108,105,107],[107,108,104,105],[105,106,102,103],[103,104,99,100],[100,101,96,97],[97,98,94,95]];
  const barsSeq = seq.map(([o,h,l,c],i)=>({t:i*900,o,h,l,c,v:1}));
  const st = E.major(barsSeq);
  const lastEv = st.events[st.events.length-1];
  ok(!lastEv || (lastEv.dir === 'down') === (st.bias < 0), `major bias agrees with latest event: ${JSON.stringify({bias:st.bias,lastEv})}`);
  for (const e of st.events) ok(e.type === 'BOS' || e.type === 'CHoCH', 'major events are BOS/CHoCH only');
}

// guided analysis: a complete setup walks through every question, a "wait" always says where it stops
const { buildWalk, PHASES } = await imp('walk.js');
for (const key of Object.keys(PHASES)) for (const cls of ['long', 'short', 'wait']) for (const [sym, day, t, macro] of bank[key][cls].slice(0, 8)) {
  const m1 = await D.loadWindow(sym, day, 1), w = buildWalk(key, m1, m1.findIndex(b => b.t === t), D.SYMBOLS[sym].tick, macro || null), id = `walk ${key} ${cls} ${sym} ${day}`;
  ok(cls === 'wait' ? !w.valid && !!w.stop : w.valid && w.side === cls, `${id}: verdict disagrees with the bank`);
  w.steps.forEach((s, i) => ok(PHASES[key].includes(s.phase) && (!s.stop || i === w.steps.length - 1) && (s.type !== 'choice' || s.options.some(o => o[0] === s.answer)) && (s.type !== 'price' || (Number.isFinite(s.price) && s.tol > 0)) && (s.type !== 'candle' || s.targets.length > 0 || !!s.none) && (s.type !== 'fib' || (Number.isFinite(s.fib.o) && Number.isFinite(s.fib.c) && Number.isFinite(s.fib.level))), `${id}: step ${i} cannot be answered`));
}
// labeling pool, queue, self-agreement, process rubric and desk arithmetic
{
  const Q = await imp('labelq.js'), Ru = await imp('rubric.js'), M = await imp('deskmath.js');
  const pool = JSON.parse(fs.readFileSync(path.join(root, 'data/label/pool.json')));
  const list = pool.candidates;
  ok(list.length > 3000 && new Set(list.map(c => c.id)).size === list.length, `labeling pool: ${list.length} unique cards`);
  ok(list.every(c => c.day && !c.day.startsWith('2022') && c.day < '2026-05-11'), 'the sealed holdout is never in the pool');
  ok(list.every(c => c.k === 'S5' || (c.d > 0 ? c.sl < c.e && c.tp > c.e : c.sl > c.e && c.tp < c.e)), 'pool plans are on the right side');
  ok(list.every(c => !('r' in c) && !('result' in c) && !('won' in c)), 'pool carries no outcomes');
  let labels = [], rand = 0;
  for (let i = 0; i < 300; i++) { const n = Q.nextCard(list, labels, { rand: () => (rand = (rand + .6180339887) % 1), now: 1 }); ok(n && (n.dup || !labels.some(l => l.c.id === n.c.id)), 'the loop keeps dealing fresh cards'); labels.push({ id: 'l' + i, at: 1, c: n.c, decision: i % 3 ? 'skip' : 'take', ms: 9000 }); }
  ok(Q.labelStats(labels).calls === 300 && Q.toJSONL(labels).trim().split('\n').length === 300, 'no daily cap, everything exports');
  const rep = [...labels.slice(0, 20), ...labels.slice(0, 20).map(l => ({ ...l, id: 'd' + l.id, dup: l.id }))];
  ok(Q.consistency(rep).n === 20 && Q.consistency(rep).kappa === 1, 'kappa of identical repeats is 1');
  const count = { long: 0, short: 0, wait: 0 }; let x = 0; for (let i = 0; i < 1000; i++) count[Ru.pickClass(['long', 'short', 'wait'], () => (x = (x + .6180339887) % 1))]++;
  ok(count.wait > 170 && count.wait < 230 && count.long > 370 && count.short > 370, `drill mix ${JSON.stringify(count)}`);
  ok(Ru.scoreTrade({ valid: false, counterMacro: false, chase: false, stop: 'ok', rr: 3, minRR: 2 }).score <= Ru.CAP && Ru.scoreTrade({ valid: true, stop: 'ok', rr: 2, minRR: 2 }).score === 100 && Ru.scoreWait({ anyValid: false }).score === 100, 'a bad trade never beats a good wait');
  const z = M.size({ symbol: 'MNQ', entry: 20000, stop: 19980, target: 20060, maxRisk: 300, minTarget: 300 });
  ok(z.qty === 7 && z.risk === 280 && z.reward === 840 && !z.wrongSide, `sizing ${JSON.stringify(z)}`);
  ok(M.size({ symbol: 'NQ', entry: 20000, stop: 19980, target: 0, maxRisk: 300 }).tooSmall, 'a stop too wide for one contract says so');
  const p = M.payout([250, 250, 250, 250, 250]); ok(p.ok && p.request === 625 && p.youGet === 562.5, `payout ${JSON.stringify(p)}`);
  ok(!M.payout([900, 200, 200, 200, 200]).ok && M.payout([900, 200, 200, 200, 200]).moreForConsistency === 550, 'consistency blocks a lopsided run');
  ok(M.dayState([{ date: 'd', pnl: -300 }, { date: 'd', pnl: -300 }], 'd').stop && !M.dayState([], 'd').stop, 'daily halt');
}
console.log(`${checks - fails} of ${checks} checks passed`);
process.exit(fails ? 1 : 0);
