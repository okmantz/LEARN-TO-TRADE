// More ways to practice. Every chart is a real moment and every grade comes from the rule engine.
import { h, state, save, head, row, toast, logRep, seg } from './ui.js';
import * as D from './data.js';
import * as E from './engine.js';
import { SETUPS, market, analyze, macroOf, pt } from './setups.js';
import { playModel } from './outcome.js';
import { CORE, pathKey } from './path.js';
import { loadBank } from './tradedrill.js';
import { bankMoment, loadAt, chartBox, planLines, rnd } from './moment.js';
import { noteDecision, noteTier, srsNote, shortRate } from './metrics.js';

const WORD = { long: 'buy', short: 'sell', wait: 'wait' };
const signed = r => `${r > 0 ? '+' : ''}${r.toFixed(2)}R`;
const tally = (id, ok, score = ok ? 1 : 0) => {
  const x = (state.modes ||= {})[id] || (state.modes[id] = { n: 0, k: 0 });
  x.n++; x.k += score; logRep('x-' + id, ok); save();
};
const record = id => { const x = state.modes?.[id]; return x ? `Your record here: ${shortRate(Math.round(x.k * 10) / 10, x.n)}.` : ''; };
const feedback = (ok, title, ...kids) => h('div', { class: `verdict4 ${ok ? 'good' : 'break'}` }, h('strong', {}, title), ...kids);
const ruleList = rules => h('details', { class: 'more-detail' }, h('summary', {}, 'Every rule'), h('ul', { class: 'checks' }, rules.map(r => h('li', { class: r.pass ? 'ok' : 'no' }, h('div', {}, `${r.pass ? '\u2713' : '\u2717'} ${r.label}`, r.detail ? h('small', {}, r.detail) : '')))));
const keyPicker = (value, onPick, keys = CORE) => seg(keys.map(k => [k, SETUPS[k].short]), value, onPick);

// shared frame: a strategy picker, one question at a time, and a clean teardown
function shell(root, { title, sub, params, keys = CORE, pick = true, run }) {
  let key = keys.includes(params.key) ? params.key : keys.includes(pathKey()) ? pathKey() : keys[0], box = null, token = 0;
  const body = h('div'), note = h('p', { class: 'sub' });
  const next = async () => {
    const mine = ++token; box?.destroy(); box = null; body.replaceChildren(h('div', { class: 'loading skeleton' }, 'Loading a real chart'));
    try { await run({ key, body, next, alive: () => mine === token && body.isConnected, keep: b => (box = b) }); note.textContent = record(params.mode); }
    catch (e) { console.error(e); if (mine === token) body.replaceChildren(h('p', {}, e.message), h('button', { class: 'btn', onclick: next }, 'Try again')); }
  };
  root.append(head(title, sub, '#/practice/trade'), pick ? keyPicker(key, v => { key = v; next(); }, keys) : '', note, body);
  next();
  return () => { token++; box?.destroy(); };
}
const context = m => h('p', { class: 'context' }, `${m.sym}. The last candle has just closed.${m.macro ? ` Assume your macro is ${m.macro === 'long' ? 'bullish' : 'bearish'}.` : ''}`);
const nextButtons = next => h('div', { class: 'actions' }, h('button', { class: 'btn primary grow', onclick: next }, 'One more like this'), h('a', { class: 'btn quiet', href: '#/' }, 'Done for today'));

// ---- close calls: near-misses mixed with valid setups, with partial credit for naming the rule ----
function closecalls(root, params) {
  return shell(root, { title: 'Close calls', sub: 'Half of these are one rule short. Naming the missing rule is worth full credit.', params, async run({ key, body, next, alive, keep }) {
    const cls = Math.random() < .5 ? 'wait' : Math.random() < .5 ? 'long' : 'short';
    const m = await bankMoment(key, cls, 'cc:'); if (!alive()) return;
    const a = analyze(key, market(m.m1, m.cur, m.tick), m.macro), side = a.best.side, box = keep(chartBox(m, { tfs: SETUPS[key].tfs, tf: SETUPS[key].tf })), ask = h('div');
    body.replaceChildren(context(m), box.el, ask); box.mount();
    const done = (score, title, text) => {
      const ok = score === 1;
      tally('closecalls', ok, score); noteDecision(state, !a.best.valid, title.startsWith('Waited')); noteTier(state, 't-' + key, ok);
      for (const r of a.best.rules) if (!r.pass && !ok) srsNote(state, `m:${key}:${r.id}`, false);
      save();
      box.set(a.best.rules.flatMap(r => r.ov).filter(o => o.kind !== 'focus'), a.best.plan && a.best.valid ? planLines(a.best.plan.entry, a.best.plan.sl, a.best.plan.tp) : []);
      ask.replaceChildren(feedback(ok, ok ? 'Good process' : score ? 'Half credit' : 'Rule break', h('p', {}, text)), ruleList(a.best.rules), nextButtons(next));
    };
    const missing = a.best.rules.filter(r => !r.pass);
    ask.replaceChildren(h('p', { class: 'ask' }, `A possible ${WORD[side]}. Take it or stand aside?`), h('div', { class: 'actions' },
      h('button', { class: 'btn grow', onclick: () => {
        if (a.best.valid) return done(0, 'Waited on a valid setup', 'Every rule was met. This one was a take.');
        ask.replaceChildren(h('p', { class: 'ask' }, 'Which rule is missing?'), h('div', { class: 'actions stack' }, a.best.rules.map(r => h('button', { class: 'btn choice', onclick: () =>
          (!r.pass ? done(1, 'Waited, right rule', `Right: "${r.label}" was not met. ${r.detail || ''}`) : done(.5, 'Waited, wrong rule', `Standing aside was right, but "${r.label}" was met. The missing one: ${missing.map(x => x.label).join('; ')}.`)) }, r.label))));
      } }, 'Stand aside'),
      h('button', { class: `btn grow ${side === 'long' ? 'buy' : 'sell'}`, onclick: () => (a.best.valid ? done(1, 'Took it', 'Every rule was met.') : done(0, 'Took a near-miss', `Not met: ${missing.map(x => x.label).join('; ')}.`)) }, side === 'long' ? '\u25b2 Buy' : '\u25bc Sell')));
  } });
}

// ---- entry timing: early, on confirmation or chase, graded apart from direction ----
function timing(root, params) {
  let stop = () => {};
  const off = shell(root, { title: 'Entry timing', sub: 'Candles arrive one at a time. Press buy or sell on the candle you would enter, or pass.', params, async run({ key, body, next, alive, keep }) {
    stop();
    const cls = Math.random() < .25 ? 'wait' : Math.random() < .5 ? 'long' : 'short';
    const m = await bankMoment(key, cls, 'tm:'); if (!alive()) return;
    const tf = SETUPS[key].tf, a = analyze(key, market(m.m1, m.cur, m.tick), m.macro), confirm = m.cur;
    const start = Math.max(3000, confirm - tf * (8 + rnd(6))), end = Math.min(m.m1.length - 1, confirm + tf * 8);
    let at = start, timer = null, done = false;
    const box = keep(chartBox(m, { tfs: SETUPS[key].tfs, tf })), ask = h('div');
    body.replaceChildren(h('p', { class: 'context' }, `${m.sym}.${m.macro ? ` Assume your macro is ${m.macro === 'long' ? 'bullish' : 'bearish'}.` : ''}`), box.el, ask); box.mount(); box.paint(tf, at, true);
    stop = () => { clearInterval(timer); timer = null; };
    const step = () => { if (done) return; if (at >= end) return answer(null); at = Math.min(end, at + tf); box.paint(undefined, at); };
    const answer = side => {
      if (done) return; done = true; stop();
      const valid = a.answer === 'long' || a.answer === 'short', gap = Math.round((at - confirm) / tf);
      let when, ok;
      if (!side) { ok = !valid; when = valid ? 'You passed on a complete setup' : 'Right to pass: it never completed'; }
      else if (!valid) { ok = false; when = 'There was nothing to confirm: this one never completed'; }
      else if (gap < 0) { ok = false; when = `Early by ${-gap} candle${gap === -1 ? '' : 's'}: the rules were not all met yet`; }
      else if (gap <= 1) { ok = true; when = 'On confirmation'; }
      else { ok = false; when = `Chase: ${gap} candles after the confirmation`; }
      const dirOk = !side || side === a.best.side;
      tally('timing', ok); noteDecision(state, !valid, !side); if (!ok && side && valid) srsNote(state, `m:${key}:${gap < 0 ? 'trigger' : 'chase'}`, false); save();
      box.paint(undefined, Math.min(m.m1.length - 1, confirm + tf * 30));
      box.set(a.best.rules.flatMap(r => r.ov).filter(o => o.kind !== 'focus'), a.best.plan ? planLines(a.best.plan.entry, a.best.plan.sl, a.best.plan.tp) : []);
      ask.replaceChildren(feedback(ok, `Timing: ${ok ? 'good' : 'off'}`, h('p', {}, when + '.'), side ? h('p', {}, `Direction, graded separately: ${dirOk ? 'right' : `wrong, the setup was a ${WORD[a.best.side]}`}.`) : ''), ruleList(a.best.rules), nextButtons(next));
    };
    const play = h('button', { class: 'btn', onclick: () => { if (timer) { stop(); play.textContent = 'Play'; } else { timer = setInterval(step, 800); play.textContent = 'Pause'; } } }, 'Play');
    ask.replaceChildren(h('div', { class: 'actions' }, play, h('button', { class: 'btn grow', onclick: () => { stop(); play.textContent = 'Play'; step(); } }, 'Next candle')),
      h('div', { class: 'order' }, h('button', { class: 'btn sell', onclick: () => answer('short') }, '\u25bc Sell'), h('button', { class: 'btn', onclick: () => answer(null) }, 'Pass'), h('button', { class: 'btn buy', onclick: () => answer('long') }, '\u25b2 Buy')));
  } });
  return () => { stop(); off(); };
}

// ---- grade the setup ----
export const GRADES = [['A+', 'Every rule met, and the 1H trend agrees'], ['A', 'Every rule met, 1H not agreeing'], ['B+', 'Exactly one rule short'], ['B', 'Two or more rules short']];
export function gradeOf(side, oneHour) {
  if (side.valid) return oneHour === (side.side === 'long' ? 'up' : 'down') ? 'A+' : 'A';
  return side.failed <= 1 ? 'B+' : 'B';
}
function grade(root, params) {
  return shell(root, { title: 'Grade the setup', sub: 'An app rubric for judging quality. It is not from the course textbooks.', params, async run({ key, body, next, alive, keep }) {
    const r = Math.random(), m = await bankMoment(key, r < .5 ? (Math.random() < .5 ? 'long' : 'short') : 'wait', 'gr:'); if (!alive()) return;
    const mk = market(m.m1, m.cur, m.tick), a = analyze(key, mk, m.macro), h1 = E.trend(mk.tf(60, 200), 2);
    // some of the time, ask about the weaker side, so B setups turn up
    const side = !a.best.valid && Math.random() < .3 ? a.sides[a.sides.length - 1] : a.best;
    const answer = gradeOf(side, h1), box = keep(chartBox(m, { tfs: [...new Set([60, ...SETUPS[key].tfs])], tf: SETUPS[key].tf })), ask = h('div');
    body.replaceChildren(context(m), box.el, h('details', { class: 'more-detail' }, h('summary', {}, 'The rubric'), h('ul', { class: 'plain' }, GRADES.map(([g, t]) => h('li', {}, `${g}: ${t}`)))), ask); box.mount();
    ask.replaceChildren(h('p', { class: 'ask' }, `Grade the ${WORD[side.side]} side.`), h('div', { class: 'actions' }, GRADES.map(([g]) => h('button', { class: 'btn grow', onclick: () => {
      const ok = g === answer; tally('grade', ok);
      box.set(side.rules.flatMap(x => x.ov).filter(o => o.kind !== 'focus'), []);
      ask.replaceChildren(feedback(ok, ok ? `Right, ${answer}` : `It is ${answer}`, h('p', {}, `${side.rules.filter(x => !x.pass).length} rule(s) not met. 1H trend: ${h1 === 'range' ? 'not clear' : h1}.`)), ruleList(side.rules), nextButtons(next));
    } }, g))));
  } });
}

// ---- classify the day first ----
async function tags() { const r = await fetch('data/tags.json'); if (!r.ok) throw new Error('The chart tags have not been saved on this device yet'); return r.json(); }
const REGIMES = [['trend', 'Trend'], ['range', 'Range'], ['news', 'News spike']];
function regime(root, params) {
  return shell(root, { title: 'Classify the day first', sub: 'What kind of day is it so far? Then take it or stand aside.', params, async run({ key, body, next, alive, keep }) {
    const t = await tags(), cls = ['long', 'short', 'wait'][rnd(3)], m = await bankMoment(key, cls, 'rg:'); if (!alive()) return;
    const tag = t[`${m.sym}|${m.t}`], a = analyze(key, market(m.m1, m.cur, m.tick), m.macro), box = keep(chartBox(m, { tfs: [5, 15, 60], tf: 15 })), ask = h('div');
    if (!tag) return next();
    body.replaceChildren(context(m), box.el, ask); box.mount();
    ask.replaceChildren(h('p', { class: 'ask' }, 'What kind of day is this so far?'), h('div', { class: 'actions' }, REGIMES.map(([v, l]) => h('button', { class: 'btn grow', onclick: () => {
      const dayOk = v === tag.r;
      ask.replaceChildren(h('p', { class: 'ask' }, `${dayOk ? 'Yes' : 'No'}: ${REGIMES.find(x => x[0] === tag.r)[1].toLowerCase()} day, ${tag.v} volatility. Now, the ${WORD[a.best.side]} side:`), h('div', { class: 'actions' },
        ...[[false, 'Stand aside'], [true, a.best.side === 'long' ? '\u25b2 Buy' : '\u25bc Sell']].map(([take, label]) => h('button', { class: 'btn grow', onclick: () => {
          const ok = take === a.best.valid; tally('regime', ok && dayOk, (dayOk ? .5 : 0) + (ok ? .5 : 0)); noteDecision(state, !a.best.valid, !take); save();
          box.set(a.best.rules.flatMap(x => x.ov).filter(o => o.kind !== 'focus'), []);
          ask.replaceChildren(feedback(ok && dayOk, ok && dayOk ? 'Good process' : 'Look again', h('p', {}, `Day: ${dayOk ? 'right' : 'wrong'}. Call: ${ok ? 'right' : 'wrong'}.`), h('p', {}, 'A trend day here means the net move since 18:00 ET is at least half of the distance between the high and low so far, using only candles you could see.')), ruleList(a.best.rules), nextButtons(next));
        } }, label))));
    } }, l))));
  } });
}

// ---- three markets at the same minute ----
function multi(root, params) {
  return shell(root, { title: 'Three markets, one moment', sub: 'The same minute on NQ, ES and gold. Which one has the setup?', params, async run({ key, body, next, alive, keep }) {
    const base = await bankMoment(key, Math.random() < .8 ? (Math.random() < .5 ? 'long' : 'short') : 'wait', 'mu:');
    const all = [];
    for (const sym of ['NQ', 'ES', 'GC']) {
      let m = sym === base.sym ? base : null;
      if (!m) { try { m = await loadAt(sym, base.day, base.t); } catch { continue; } }
      const mk = market(m.m1, m.cur, m.tick), macro = key === 'dtr' ? base.macro : null;
      all.push({ ...m, a: analyze(key, mk, macro) });
    }
    if (!alive()) return;
    if (all.length < 2) return next();
    const boxes = all.map(m => chartBox(m, { tfs: [SETUPS[key].tf, 60], tf: SETUPS[key].tf, height: 'mini-chart' })), ask = h('div');
    keep({ destroy: () => boxes.forEach(b => b.destroy()) });
    body.replaceChildren(h('p', { class: 'context' }, base.macro ? `Assume your macro is ${base.macro === 'long' ? 'bullish' : 'bearish'}.` : 'The last candle has just closed on all of them.'), ...all.flatMap((m, i) => [h('h3', {}, m.sym), boxes[i].el]), ask);
    boxes.forEach(b => b.mount());
    const valid = all.filter(m => m.a.answer !== 'wait').map(m => m.sym);
    const answer = pick => {
      const ok = pick ? valid.includes(pick) : !valid.length; tally('multi', ok); noteDecision(state, !valid.length, !pick); save();
      all.forEach((m, i) => boxes[i].set(m.a.best.rules.flatMap(x => x.ov).filter(o => o.kind !== 'focus'), m.a.answer !== 'wait' ? planLines(m.a.best.plan.entry, m.a.best.plan.sl, m.a.best.plan.tp) : []));
      ask.replaceChildren(feedback(ok, ok ? 'Good process' : 'Rule break', h('p', {}, valid.length ? `A complete setup: ${all.filter(m => m.a.answer !== 'wait').map(m => `${WORD[m.a.answer] || 'either side'} on ${m.sym}`).join(', ')}.` : 'None of the three had every rule. Standing aside was the answer.')), nextButtons(next));
    };
    ask.replaceChildren(h('p', { class: 'ask' }, 'Which market has a complete setup?'), h('div', { class: 'actions' }, ...all.map(m => h('button', { class: 'btn grow', onclick: () => answer(m.sym) }, m.sym)), h('button', { class: 'btn grow', onclick: () => answer(null) }, 'None')));
  } });
}

// ---- advanced: counter-macro reversal (sweep, displacement, 0.50 hold) ----
export function reversalScene(m1, macro, from = 0) {
  const m3 = D.aggregate(m1, 3), atr = E.atr(m3), k = macro === 'long' ? -1 : 1; // the trade is against the macro
  const events = E.smc(m3).events.filter(e => e.type === 'sweep' && e.k >= Math.max(60, from) && e.k < m3.length - 34 && e.dir === (k > 0 ? 'up' : 'down'));
  const out = [];
  for (const e of events) for (let i = e.k; i <= e.k + 10; i++) {
    const b = m3[i];
    if ((b.c - b.o) * k < 1.5 * atr[i - 1]) continue;
    const g = E.legAt(m3, i, atr[i - 1]); if ((g.up ? 1 : -1) !== k || g.size < 2.5 * atr[i - 1] || g.s < e.k - 3) continue;
    let touch = null, confirm = null, invalid = null;
    for (let j = g.e + 1; j <= g.e + 30 && j < m3.length; j++) {
      const q = m3[j];
      if ((q.c - g.o) * k < 0) { invalid = j; break; }
      if (touch === null && (k > 0 ? q.l <= g.level : q.h >= g.level)) touch = j;
      if (touch !== null && (q.c - q.o) * k > 0 && (q.c - g.level) * k >= 0 && Math.abs(q.c - g.level) <= .3 * g.size) { confirm = j; break; }
    }
    if (touch !== null && (confirm !== null || invalid !== null)) out.push({ ...g, k, sweep: e, touch, confirm, invalid });
    break;
  }
  return { m3, scenes: out };
}
export const reversalOpen = () => state.tradeDrills.filter(x => x.key === 'dtr' && x.ok).length >= 20;
function reversal(root, params) {
  if (!reversalOpen()) {
    root.append(head('Counter-macro reversal', 'Advanced and gated.', '#/practice/trade'), h('div', { class: 'empty' }, h('h3', {}, 'Locked for now'), h('p', {}, `Opens after 20 correct DTR chart reads. You have ${state.tradeDrills.filter(x => x.key === 'dtr' && x.ok).length}. Get the standard, macro-aligned trade solid first.`), h('a', { class: 'btn primary', href: '#/practice/trade/dtr' }, 'Drill DTR')));
    return;
  }
  return shell(root, { title: 'Counter-macro reversal', sub: 'Sweep, then displacement, then a 0.50 that holds. The app’s reading, kept apart from your standard stats.', params: { ...params, key: 'dtr' }, keys: ['dtr'], pick: false, async run({ body, next, alive, keep }) {
    let m1 = null, sym, sc = null, macro, m3;
    for (let t = 0; t < 20 && !sc; t++) {
      sym = ['NQ', 'ES', 'GC'][rnd(3)];
      const { days } = await D.loadDaily(sym), d = days[40 + rnd(days.length - 42)];
      m1 = await D.loadWindow(sym, d.d, 0); macro = macroOf(market(m1, m1.length - 1, D.SYMBOLS[sym].tick)) || (Math.random() < .5 ? 'long' : 'short');
      const found = reversalScene(m1, macro); m3 = found.m3;
      if (found.scenes.length) sc = found.scenes[rnd(found.scenes.length)];
    }
    if (!sc) throw new Error('Could not find a sequence, try again');
    if (!alive()) return;
    const stopAt = sc.touch, cur = m1.findIndex(b => b.t >= m3[stopAt].t + 180) - 1;
    const box = keep(chartBox({ sym, m1, cur }, { tfs: [3, 15, 30, 60], tf: 3 })), ask = h('div');
    body.replaceChildren(h('p', { class: 'context' }, `${sym}. Stated macro: ${macro === 'long' ? 'bullish' : 'bearish'}. A level was swept and price drove the other way. It has just reached the 0.50.`), box.el, ask); box.mount();
    const t = i => m3[i].t, ov = [{ kind: 'seg', t: t(sc.sweep.from), price: sc.sweep.price, label: 'Swept', color: 'accent', dash: true }, { kind: 'seg', t: t(sc.s), price: sc.level, label: '0.50', color: 'accent' }, { kind: 'seg', t: t(sc.s), price: sc.o, label: 'Leg start', color: 'ink', dash: true }];
    box.set(ov, []);
    ask.replaceChildren(h('p', { class: 'ask' }, 'Will the 0.50 hold with a rejection close, or will the whole leg be closed through?'), h('div', { class: 'actions' }, [['hold', 'Holds'], ['fail', 'Closed through']].map(([v, l]) => h('button', { class: 'btn grow', onclick: () => {
      const ok = (v === 'hold') === (sc.confirm !== null); tally('reversal', ok);
      box.paint(3, Math.min(m1.length - 1, cur + 150), true);
      ask.replaceChildren(feedback(ok, ok ? 'You read it' : 'Not this time', h('p', {}, sc.confirm !== null ? 'A candle closed back off the 0.50.' : 'A candle closed beyond the start of the leg. The reversal idea was dead.'), h('p', {}, 'This is a judgment call, not a rule test. Watch the record over many reps.')), nextButtons(next));
    } }, l))));
  } });
}

const MODES = { closecalls, timing, grade, regime, multi, reversal };
export function modeView(root, params) { return MODES[params.mode]?.(root, params); }
export const isMode = m => !!MODES[m];
