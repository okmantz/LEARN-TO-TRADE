// Guided analysis: work a real chart one question at a time. You find things by tapping the chart,
// get a nudge when you miss, see why, and only then make the call. Questions come from walk.js.
import { h, icon, state, save, logRep } from './ui.js';
import * as D from './data.js';
import { Chart } from './chart.js';
import { place } from './tools.js';
import { SETUPS, market, pt } from './setups.js';
import { loadBank, loadWinners } from './tradedrill.js';
import { playModel } from './outcome.js';
import { noteDecision } from './metrics.js';
import { buildWalk, PHASES } from './walk.js';
import { gradeFib } from './dtrscene.js';
import { CHAPTERS } from './chapters.js';

const rnd = n => Math.floor(Math.random() * n);
const tfName = v => D.TFS.find(x => x[0] === v)[1];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const GREY = '#6b7a99';

// closed candles only, so a half-built candle never looks like a signal
const closedBars = (q, v) => (v === 1 ? D.aggregate(q.m1, 1, 0, q.cur + 1) : q.mk.tf(v, 100000));
const idxOf = (bars, t) => { let k = bars.length - 1; while (k > 0 && bars[k].t > t) k--; return k; };
// frame the chart so that what is being asked about is on screen
function frame(chart, bars, s) {
  const n = bars.length;
  let want = s.far ? 90 : s.near ? 28 : 44;
  const ts = [...(s.targets || (s.target ? [s.target] : [])), ...s.overlays.filter(o => o.t !== undefined && o.kind !== 'seg')].map(o => o.t).concat(s.show || []);
  for (const t of ts) { const back = n - idxOf(bars, t) + 8; if (back > want) want = Math.ceil(back / 24) * 24; }
  chart.bars = bars; chart.tfSec = s.tf * 60; chart.manual = null; chart._auto = null; chart.offset = 3;
  chart.minBw = Math.min(chart.minBw, .8); chart.bw = clamp(chart.pw / want, .8, 14);
}

// how far into the analysis a chapter goes: the index of its last phase
const limitOf = (key, upto) => (upto ? PHASES[key].indexOf(upto) : PHASES[key].length - 1);
// a walk cut short at a chapter's last phase
function cut(key, walk, upto) {
  if (!upto) return walk;
  const to = limitOf(key, upto);
  return { ...walk, steps: walk.steps.filter(s => PHASES[key].indexOf(s.phase) <= to) };
}
// the chapter that first teaches a phase, for "you learned this in ..." labels
const chapterOf = (key, phase) => CHAPTERS[key].find(c => c.phase === phase);

// A real moment from the bank. A setup used to teach is one that reached its target side of zero:
// a correct read that lost is a lesson for later, not for the first attempts.
async function moment(key, want, alive) {
  const [bank, winners] = await Promise.all([loadBank(), loadWinners()]);
  const list = winners?.[key]?.[want]?.length ? winners[key][want] : bank[key][want]?.length ? bank[key][want] : bank[key].wait;
  let last = null;
  for (let n = 0; n < 8; n++) {
    const [sym, day, t, macro] = list[rnd(list.length)];
    const m1 = await D.loadWindow(sym, day, 1), cur = m1.findIndex(b => b.t === t);
    if (!alive()) return null;
    if (cur < 0) continue;
    const tick = D.SYMBOLS[sym].tick, mk = market(m1, cur, tick), walk = buildWalk(key, m1, cur, tick, macro || null);
    last = { sym, day, m1, cur, tick, macro, mk, walk, dec: sym === 'GC' ? 1 : 2 };
    if (!walk.valid || !walk.plan || playModel(key, m1, cur, walk.side, walk.plan, tick, pt).r > 0) return last;
  }
  return last;
}

// opts.upto   run the analysis only as far as this phase (a chapter). Without it, the whole trade.
// opts.onRun  called with { good, total, right } when a run is finished
// opts.next   buttons to show under the result
export function decideView(key, opts = {}) {
  const top = h('div', { class: 'gw-top' }), chartEl = h('div', { class: 'chart gw-chart' }), bar = h('div', { class: 'gw-bar' }),
    panel = h('div', { class: 'gw-panel', 'aria-live': 'polite' }), notes = h('div'), box = h('div', { class: 'lesson-chart' }, chartEl, bar);
  const node = h('div', { class: 'guided gw' }, top, box, panel, notes);
  let chart = null, q = null, run = 0, i = 0, tf = 0, done = false, tries = 0, pick = null, log = [];

  const step = () => q.walk.steps[i];

  async function load() {
    const mine = ++run; chart?.destroy(); chart = null; chartEl.replaceChildren(h('div', { class: 'loading' }, 'Loading a real chart'));
    top.replaceChildren(); panel.replaceChildren(); notes.replaceChildren(); bar.replaceChildren();
    const walked = (state.walked ||= {})[key] || 0, r = Math.random();
    // chapters and a first full walkthrough always have a real setup to find; after that about a third are "wait"
    const want = opts.upto || !walked ? (r < .5 ? 'long' : 'short') : r < .35 ? 'long' : r < .7 ? 'short' : 'wait';
    const m = await moment(key, want, () => mine === run && box.isConnected);
    if (!m) return;
    q = { ...m, walk: cut(key, m.walk, opts.upto), full: m.walk };
    chartEl.replaceChildren();
    chart = new Chart(chartEl, { tz: state.settings.tz, decimals: q.dec, hideDate: true, scrollPage: true });
    i = 0; log = []; show();
  }

  const barsFor = v => closedBars(q, v);
  function paint(to) {
    const s = step();
    chart.bars = to === undefined ? barsFor(tf) : D.aggregate(q.m1, tf, 0, to + 1); chart.tfSec = tf * 60;
    const marks = [...s.overlays, ...(done ? s.reveal : [])];
    const lines = (s.lines || []).map(l => ({ ...l, fit: true }));
    if (pick) {
      if (s.type === 'candle') marks.push({ kind: 'focus', t: pick.t, label: 'Your pick' });
      else lines.push({ price: pick.price, color: GREY, label: 'Your pick', dash: true, fit: true });
    }
    if (done && s.type === 'price' && !s.reveal.length) lines.push({ price: s.price, color: '#23a07c', label: 'Answer', fit: true });
    chart.overlays = place(chart, marks); chart.lines = lines; chart.draw();
  }
  function renderBar() {
    if (!chart || !q) return bar.replaceChildren();
    const s = step(), b = (name, label, onclick) => h('button', { type: 'button', class: 'gw-zoom', 'aria-label': label, title: label, onclick }, icon(name, 17));
    // a candle question stays on its own timeframe; the others can be checked on any of them
    const list = [...new Set([...SETUPS[key].tfs, s.tf])].sort((a, c) => a - c);
    const tfs = s.type === 'candle' && !done ? h('span', { class: 'gw-tf' }, `${tfName(s.tf)} chart`)
      : h('div', { class: 'tfs' }, list.map(v => h('button', { type: 'button', class: v === tf ? 'on' : '', onclick: () => { const at = chart.anchor(); tf = v; chart.bars = barsFor(v); chart.tfSec = v * 60; chart.keepAt(at); paint(); renderBar(); } }, tfName(v))));
    bar.replaceChildren(tfs, h('div', { class: 'gw-zooms' },
      b('back', 'Show earlier candles', () => chart.panCandles(-10)), b('next', 'Show later candles', () => chart.panCandles(10)),
      b('minus', 'Zoom out', () => chart.zoomStep(1 / 1.35)), b('plus', 'Zoom in', () => chart.zoomStep(1.35))));
  }

  // the chain of steps in this run, the current one lit
  const chain = at => h('ol', { class: 'gw-phases', 'aria-label': 'Where you are' }, PHASES[key].slice(0, limitOf(key, opts.upto) + 1).map((p, n) => h('li', { class: n < at ? 'done' : n === at ? 'on' : '', 'aria-current': n === at ? 'step' : false }, p)));
  const isNew = s => !!opts.upto && s.phase === opts.upto;

  function header() {
    const s = step(), at = PHASES[key].indexOf(s.phase);
    const tag = !opts.upto ? `Step ${at + 1} of ${PHASES[key].length}` : isNew(s) ? 'New in this chapter' : `Review: ${chapterOf(key, s.phase)?.title || s.phase}`;
    top.replaceChildren(chain(at),
      h('p', { class: 'gw-context' }, h('span', { class: `gw-tag ${isNew(s) ? 'new' : ''}` }, tag),
        h('span', {}, `${q.sym}${key === 'dtr' ? `, macro ${q.walk.side === 'long' ? 'bullish: buys' : 'bearish: sells'}` : ''}. Question ${i + 1} of ${q.walk.steps.length}`)),
      h('p', { class: 'ask' }, s.ask));
  }

  function show() {
    const s = step(); done = false; tries = 0; pick = null; tf = s.tf;
    chart.drawings.length = 0; chart.setTool('cursor'); chart.onToolDone = null;
    header(); frame(chart, barsFor(tf), step()); paint(); renderBar(); ask();
    const fib = s.type === 'fib';
    chart.placing = s.type !== 'choice' && !fib;
    if (fib) { chart.fibSet = [0, .5, 1]; chart.bodySnap = true; chart.onToolDone = () => { if (!done) ask(); }; chart.setTool('fib'); }
    chart.onTap = s.type === 'choice' || fib ? null : ({ i: k, price, inRange }) => {
      if (done) return;
      if (s.type === 'candle') { if (!inRange) return; pick = { t: chart.bars[k].t }; }
      else pick = { price: Math.round(price / q.tick) * q.tick };
      paint(); ask();
    };
    if (i) top.scrollIntoView({ block: 'start' });
  }

  // help is open for the step being learned and folded away for the ones already learned
  const help = s => h('details', { class: 'gw-how', open: opts.upto ? isNew(s) : !(state.walked?.[key] > 0) }, h('summary', {}, 'Coach: how to find it'), h('ul', {}, s.how.map(x => h('li', {}, x))));

  function nudge(n) {
    const s = step(); if (!pick) return;
    if (s.type === 'candle') { const k = clamp(idxOf(chart.bars, pick.t) + n, 0, chart.bars.length - 1); pick = { t: chart.bars[k].t }; }
    else pick = { price: Math.round((pick.price + n * Math.max(q.tick, Math.round(s.tol / 5 / q.tick) * q.tick)) / q.tick) * q.tick };
    paint(); ask();
  }
  const clockOf = t => chart.fmtTime(t);

  function ask(hint = '') {
    const s = step(), msg = hint ? h('p', { class: 'gw-hint', role: 'status' }, hint) : '';
    if (s.type === 'choice') {
      panel.replaceChildren(msg, h('div', { class: 'actions stack' }, s.options.map(([v, label]) => h('button', { class: 'btn choice', 'data-v': v, disabled: pick?.wrong?.includes(v), onclick: () => grade(v === s.answer, v) }, label))),
        s.how.length ? help(s) : '', h('button', { class: 'btn quiet wide', onclick: () => finishStep(false) }, 'Show me'));
      return;
    }
    if (s.type === 'fib') {
      const drawn = chart.drawings.some(x => x.type === 'fib');
      panel.replaceChildren(msg,
        drawn ? h('button', { class: 'btn primary wide', onclick: check }, 'Check my fib') : h('p', { class: 'gw-tap' }, 'Drag on the chart from the start of the leg to the end. Or tap the start, then the end.'),
        drawn ? h('button', { class: 'btn wide', onclick: () => { chart.clearDrawings(); chart.setTool('fib'); ask(); } }, 'Draw it again') : '',
        s.how.length ? help(s) : '', h('button', { class: 'btn quiet wide', onclick: () => finishStep(false) }, 'Show me'));
      return;
    }
    const candle = s.type === 'candle';
    const picked = pick && (candle ? `Candle at ${clockOf(pick.t)}` : `Price ${pick.price.toFixed(q.dec)}`);
    panel.replaceChildren(msg,
      pick ? h('div', { class: 'gw-pick' }, h('button', { class: 'btn small', 'aria-label': candle ? 'One candle earlier' : 'Move down', onclick: () => nudge(-1) }, candle ? '\u25c0' : '\u25bc'), h('strong', {}, picked), h('button', { class: 'btn small', 'aria-label': candle ? 'One candle later' : 'Move up', onclick: () => nudge(1) }, candle ? '\u25b6' : '\u25b2'))
        : h('p', { class: 'gw-tap' }, candle ? 'Tap a candle on the chart.' : 'Tap the price on the chart.'),
      pick ? h('button', { class: 'btn primary wide', onclick: check }, 'Check my answer') : '',
      s.none ? h('button', { class: 'btn wide', onclick: () => grade(!s.targets.length, 'none') }, s.none) : '',
      s.how.length ? help(s) : '', h('button', { class: 'btn quiet wide', onclick: () => finishStep(false) }, 'Show me'));
  }

  function check() {
    const s = step();
    if (s.type === 'fib') {
      const mine = chart.drawings.filter(x => x.type === 'fib').at(-1); if (!mine) return ask();
      const g = gradeFib(mine.pts[0].p, mine.pts[1].p, { fib: s.fib, bars: barsFor(s.tf) }, chart);
      return grade(g.ok, g.note);
    }
    if (s.type === 'price') return grade(Math.abs(pick.price - s.price) <= s.tol, pick.price > s.price ? 'Lower than that.' : 'Higher than that.');
    const bars = chart.bars, k = idxOf(bars, pick.t);
    if (!s.targets.length) return grade(false, 'Look again: check the steps below. It may not be there.');
    // an entry zone can be read off the candle beside it
    const ok = s.targets.some(g => Math.abs(k - idxOf(bars, g.t)) <= (g.top === undefined ? 0 : 1));
    const near = s.targets.map(g => idxOf(bars, g.t)).sort((a, c) => Math.abs(a - k) - Math.abs(c - k))[0];
    grade(ok, Math.abs(near - k) <= 2 ? 'Very close. Check the candles right beside it.' : near < k ? 'Not that one. Look further left (earlier).' : 'Not that one. Look further right (later).');
  }

  function grade(ok, info) {
    const s = step();
    if (ok) return finishStep(tries === 0);
    tries++;
    const limit = s.type === 'choice' ? (s.options.length > 2 ? 2 : 1) : 3;
    if (tries >= limit) return finishStep(false);
    if (s.type === 'choice') { pick = { wrong: [...(pick?.wrong || []), info] }; return ask('Not that one. Use the steps below and try again.'); }
    ask(info === 'none' ? 'It is there. Use the steps below and tap it.' : info);
  }

  function finishStep(first) {
    const s = step(); done = true; chart.placing = false; chart.onTap = null; chart.onToolDone = null; if (chart.tool !== 'cursor') chart.setTool('cursor');
    const shown = pick; pick = s.type === 'choice' ? null : shown;
    if (s.rule) logRep(`r-${key}-${s.rule}`, first);
    log.push({ s, first });
    paint(); renderBar();
    // make sure the answer is on screen
    const target = s.targets?.[0] || s.target;
    if (target) { const k = idxOf(chart.bars, target.t); if (k < chart.idx(0) + 1) { chart.offset = 3; chart.bw = clamp(chart.pw / (chart.bars.length - k + 8), .8, 14); chart.draw(); } }
    const answer = s.type === 'choice' ? s.options.find(o => o[0] === s.answer)[1] : s.type === 'candle' && !s.targets.length ? s.none : null;
    const lastStep = i === q.walk.steps.length - 1;
    panel.replaceChildren(
      h('div', { class: `feedback ${first ? 'good' : 'bad'}`, role: 'status' }, h('strong', {}, first ? 'Correct' : 'Here is the answer'), answer && !first ? h('p', {}, h('b', {}, answer)) : '', h('p', {}, s.why),
        s.stop ? h('p', { class: 'gw-stop' }, h('b', {}, 'The analysis stops here. '), s.stop === s.why ? '' : s.stop) : ''),
      h('button', { class: 'btn primary wide', onclick: () => { if (lastStep) return opts.upto ? wrap() : call(); i++; show(); } }, lastStep ? (opts.upto ? 'See how you did' : 'Make the call') : 'Next question'));
    renderNotes();
  }

  function renderNotes() {
    notes.replaceChildren(log.length ? h('details', { class: 'gw-notes' }, h('summary', {}, `Your analysis so far (${log.length})`), h('ol', {}, log.map(({ s, first }) => h('li', { class: first ? 'ok' : 'no' }, h('b', {}, `${s.phase}: `), s.why)))) : '');
  }

  const missedList = missed => (missed.length ? h('details', { class: 'gw-notes', open: true }, h('summary', {}, 'Review what you missed'), h('ol', {}, missed.map(({ s }) => h('li', { class: 'no' }, h('b', {}, s.ask), ' ', s.why)))) : '');

  // end of a chapter run: what you built on the chart, and what is next
  function wrap() {
    const good = log.filter(x => x.first).length, total = log.length;
    const res = opts.onRun?.({ good, total, right: true }) || {};
    chart.drawings.length = 0; done = true; pick = null;
    const marks = new Map(log.flatMap(x => x.s.reveal).filter(o => o.kind === 'box' || o.kind === 'seg').map(o => [JSON.stringify([o.kind, o.price, o.bot, o.top]), o]));
    chart.bars = barsFor(tf); chart.overlays = place(chart, [...marks.values()]); chart.lines = []; chart.draw();
    top.replaceChildren(chain(limitOf(key, opts.upto) + 1));
    panel.replaceChildren(
      h('div', { class: `verdict4 ${res.clean ? 'good' : 'break'}` }, h('strong', {}, res.clean ? 'Clean run' : good * 2 >= total ? 'Good work, keep going' : 'Keep at it. Here is what to look for.'),
        h('p', {}, `${good} of ${total} right on the first try.`), h('p', {}, res.done ? 'Chapter complete.' : res.clean ? `${res.left} more clean run to finish this chapter.` : 'A clean run is 3 out of 4 right first time.')),
      missedList(log.filter(x => !x.first)),
      res.done && opts.next ? opts.next() : h('button', { class: 'btn primary wide', onclick: () => load().catch(fail) }, 'Next chart'),
      res.done ? h('button', { class: 'btn wide', onclick: () => load().catch(fail) }, 'One more chart') : '');
    notes.replaceChildren(); panel.scrollIntoView({ block: 'nearest' });
  }

  function call() {
    const w = q.walk;
    chart.drawings.length = 0;
    top.replaceChildren(h('ol', { class: 'gw-phases' }, PHASES[key].map(p => h('li', { class: 'done' }, p))), h('p', { class: 'ask' }, 'You have worked through the chart. What do you do now?'));
    renderBar();
    const choose = take => {
      const right = w.valid ? take === w.side : take === 'wait';
      noteDecision(state, !w.valid, take === 'wait'); logRep('walk-' + key, right);
      (state.walked ||= {})[key] = (state.walked[key] || 0) + 1; save();
      result(right, opts.onRun?.({ good: log.filter(x => x.first).length, total: log.length, right }) || {});
    };
    panel.replaceChildren(h('div', { class: 'order' }, h('button', { class: 'btn sell', onclick: () => choose('short') }, '\u25bc Sell'), h('button', { class: 'btn', onclick: () => choose('wait') }, 'Wait'), h('button', { class: 'btn buy', onclick: () => choose('long') }, '\u25b2 Buy')));
  }

  function result(right, res = {}) {
    const w = q.walk, long = w.side === 'long', good = log.filter(x => x.first).length, missed = log.filter(x => !x.first);
    let line = '';
    done = true; pick = null;
    if (w.plan) {
      const sim = playModel(key, q.m1, q.cur, w.side, w.plan, q.tick, pt), base = SETUPS[key].tf;
      tf = base; chart.bars = D.aggregate(q.m1, tf, 0, Math.min(q.m1.length - 1, Math.max(sim.end, q.cur + tf * 10) + tf * 3) + 1); chart.tfSec = tf * 60;
      chart.resetView(64);
      // just the zones: the entry, stop and target lines say the rest
      const zones = new Map(w.steps.flatMap(s => s.reveal).filter(o => o.kind === 'box').map(o => [`${o.bot}|${o.top}`, o]));
      chart.overlays = place(chart, [...zones.values()]);
      chart.lines = [{ price: w.plan.entry, color: GREY, label: 'Entry', fit: true }, { price: w.plan.sl, color: '#d4586a', label: 'Stop', fit: true }, { price: w.plan.tp, color: '#23a07c', label: 'Target', fit: true }];
      chart.draw(); renderBar();
      line = `${w.valid ? 'The trade' : `Had you ${long ? 'bought' : 'sold'} anyway, it would have`} finished at ${sim.r > 0 ? '+' : ''}${sim.r.toFixed(2)}R.${!w.valid && sim.r > 0 ? ' Making money does not make it a setup.' : ''}`;
    }
    top.replaceChildren();
    panel.replaceChildren(
      h('div', { class: `verdict4 ${right ? 'good' : 'break'}` }, h('strong', {}, `${right ? 'Right call' : 'Wrong call'}: ${w.valid ? `this was a valid ${long ? 'buy' : 'sell'}` : 'the answer was wait'}`),
        h('p', {}, `You got ${good} of ${log.length} questions on the first try.`), w.stop ? h('p', {}, w.stop) : '', line ? h('p', {}, line) : ''),
      missedList(missed),
      res.done && opts.next ? opts.next() : '',
      h('button', { class: `btn wide ${res.done ? '' : 'primary'}`, onclick: () => load().catch(fail) }, 'Another chart'), h('a', { class: 'btn wide', href: `#/course/${key}` }, 'Back to my chapters'));
    notes.replaceChildren(); panel.scrollIntoView({ block: 'nearest' });
  }

  const fail = e => { console.error(e); panel.replaceChildren(h('p', {}, e.message), h('button', { class: 'btn wide', onclick: () => load().catch(fail) }, 'Try again')); };
  queueMicrotask(() => load().catch(fail));
  return { el: node, destroy() { run++; chart?.destroy(); chart = null; } };
}

// ---- watch one: the same questions on a setup that was complete, answered for you ----
export function watchView(key, opts = {}) {
  const top = h('div', { class: 'gw-top' }), chartEl = h('div', { class: 'chart gw-chart' }), text = h('div', { 'aria-live': 'polite' }), box = h('div', { class: 'lesson-chart' }, chartEl);
  const prev = h('button', { class: 'btn', onclick: () => { i--; paint(); } }, 'Back'), next = h('button', { class: 'btn primary grow', onclick: () => { i++; paint(); } }, 'Next');
  const node = h('div', { class: 'gw' }, top, box, h('div', { class: 'actions' }, prev, next), text, h('button', { class: 'btn quiet wide', onclick: () => load().catch(fail) }, 'Another real example'));
  let chart = null, q = null, i = 0, run = 0;
  async function load() {
    const mine = ++run; chart?.destroy(); chart = null; chartEl.replaceChildren(h('div', { class: 'loading' }, 'Loading a real example'));
    const side = Math.random() < .5 ? 'long' : 'short';
    const m = await moment(key, side, () => mine === run && box.isConnected);
    if (!m) return;
    q = { ...m, walk: cut(key, m.walk, opts.upto), full: m.walk };
    chartEl.replaceChildren();
    chart = new Chart(chartEl, { tz: state.settings.tz, decimals: q.dec, hideDate: true, scrollPage: true });
    i = 0; paint();
  }
  function paint() {
    const w = q.walk, n = w.steps.length; i = clamp(i, 0, n);
    const s = w.steps[i], phases = PHASES[key].slice(0, limitOf(key, opts.upto) + 1), at = s ? phases.indexOf(s.phase) : phases.length;
    if (i === n) opts.onDone?.();
    top.replaceChildren(h('ol', { class: 'gw-phases' }, phases.map((p, k) => h('li', { class: k < at ? 'done' : k === at ? 'on' : '' }, p))),
      h('p', { class: 'gw-context' }, h('span', { class: `gw-tag ${s && s.phase === opts.upto ? 'new' : ''}` }, s && s.phase === opts.upto ? 'New in this chapter' : 'Worked example'),
        h('span', {}, `${q.sym}, a ${w.side === 'long' ? 'buy' : 'sell'} that met every rule. ${s ? `Step ${i + 1} of ${n}.` : opts.upto ? 'What you have so far.' : 'The finished plan.'}`)),
      h('p', { class: 'ask' }, s ? s.ask : opts.upto ? 'That is as far as this chapter goes.' : `Every check passed: ${w.side === 'long' ? 'buy' : 'sell'} with this plan.`));
    const lines = [], tf = s ? s.tf : SETUPS[key].tf;
    let marks;
    if (s) {
      frame(chart, closedBars(q, tf), s);
      marks = [...s.overlays, ...s.reveal];
      if (s.type === 'candle' && s.targets[0]) marks.push({ kind: 'focus', t: s.targets[0].t });
      lines.push(...(s.lines || []));
      if (s.type === 'price') lines.push({ price: s.price, color: '#23a07c', label: 'Answer' });
    } else {
      frame(chart, closedBars(q, tf), { tf, overlays: [] });
      const zones = new Map(w.steps.flatMap(x => x.reveal).filter(o => o.kind === 'box').map(o => [`${o.bot}|${o.top}`, o]));
      marks = [...zones.values()];
      if (!opts.upto) lines.push({ price: w.plan.entry, color: GREY, label: 'Entry' }, { price: w.plan.sl, color: '#d4586a', label: 'Stop' }, { price: w.plan.tp, color: '#23a07c', label: 'Target' });
    }
    chart.overlays = place(chart, marks); chart.lines = lines.map(l => ({ ...l, fit: true })); chart.draw();
    const answer = !s ? null : s.type === 'fib' ? 'The fib on the leg' : s.type === 'choice' ? s.options.find(o => o[0] === s.answer)[1] : s.type === 'price' ? s.price.toFixed(q.dec) : s.targets.length ? 'The marked candle' : s.none;
    text.replaceChildren(s ? h('div', { class: 'feedback good' }, h('strong', {}, answer), h('p', {}, s.why)) : h('div', { class: 'feedback good' }, h('p', {}, opts.upto ? 'Now do the same on a fresh chart.' : w.plan.why)),
      s?.how.length ? h('details', { class: 'gw-how', open: true }, h('summary', {}, 'How to find it'), h('ul', {}, s.how.map(x => h('li', {}, x)))) : '',
      s ? '' : opts.cta ? opts.cta() : h('a', { class: 'btn primary wide', href: `#/guided/${key}` }, 'Now try one yourself'));
    prev.disabled = i === 0; next.disabled = i === n;
  }
  const fail = e => { console.error(e); text.replaceChildren(h('p', {}, e.message)); };
  queueMicrotask(() => load().catch(fail));
  return { el: node, destroy() { run++; chart?.destroy(); chart = null; } };
}
