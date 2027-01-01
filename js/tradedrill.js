// Trade practice: a real moment from the data. Mark it up, choose buy, sell or wait, set the stop and
// target, then watch it play out. Free reps record what happened but grade nothing: a result is not a
// score. Strategy drills grade the decision against the written rules, separately from whether it won.
import { h, icon, state, save, sheet, toast, seg, logRep, head, row } from './ui.js';
import * as D from './data.js';
import * as E from './engine.js';
import { Chart } from './chart.js';
import { toolbar, place } from './tools.js';
import { SETUPS, market, analyze, analyzeSide, keyLevels, priorCloses, pt } from './setups.js';
import { simulate, playModel, beTriggerFor } from './outcome.js';
import { checklistPanel } from './checklist.js';
import { freshMoment } from './fresh.js';
import { BRUSHUP, brushupHtml } from './brushup.js';
import { CORE } from './path.js';
import { MISTAKES, remedyHref } from './remedy.js';
import { pickClass, scoreTrade, scoreWait, brierOf } from './rubric.js';
import { srsNote, noteDecision, noteTier, tierOf, TIERS, shortRate, rate } from './metrics.js';

let bankPromise;
// moments already checked to be valid AND winners (tools/winners.mjs), so no chart is built only to be thrown away
let winnersPromise;
export const loadWinners = () => (winnersPromise ||= fetch('data/winners.json').then(r => (r.ok ? r.json() : null)).catch(() => { winnersPromise = null; return null; }));
export const loadBank = () => (bankPromise ||= fetch('data/scenarios.json').then(r => { if (!r.ok) throw new Error('Drill bank not found'); return r.json(); }).catch(e => { bankPromise = null; throw e; }));
const rnd = n => Math.floor(Math.random() * n);
const sym$ = s => D.SYMBOLS[s];
const r2 = x => `${x > 0 ? '+' : ''}${x.toFixed(2)}R`;
const money = v => `${v < 0 ? '-' : v > 0 ? '+' : ''}$${Math.abs(Math.round(v)).toLocaleString('en-US')}`;
export const TIPS = { orb: 'orb', mslsd: 'ob', m15: 'choch', dtr: 'midpoint', sweep: 'sweep', fvg: 'fvg', ob: 'ob' };
const FREE_TIMES = { ny: ['New York', 585, 900], london: ['London', 135, 420], any: ['Any time', 0, 900] };

export function stats(key) {
  const a = state.tradeDrills.filter(x => !key || x.key === key);
  const trades = a.filter(x => x.r !== null), waits = a.filter(x => x.pick === 'wait' && x.ok !== null), graded = a.filter(x => x.ok !== null);
  const pct = (n, d) => d ? Math.round(n / d * 100) : null;
  const total = trades.reduce((s, x) => s + x.r, 0);
  return { n: a.length, graded: graded.length, read: pct(graded.filter(x => x.ok).length, graded.length), trades: trades.length, total, avgR: trades.length ? total / trades.length : null,
    win: pct(trades.filter(x => x.r > 0).length, trades.length), wait: pct(waits.filter(x => x.ok).length, waits.length), proc: graded.length ? Math.round(graded.reduce((s, x) => s + x.proc, 0) / graded.length) : null };
}
export function topMistakes(n = 3) {
  const count = {};
  for (const x of state.tradeDrills.slice(-100)) for (const m of x.mistakes) count[m] = (count[m] || 0) + 1;
  return Object.entries(count).sort((a, b) => b[1] - a[1]).slice(0, n).map(([id, c]) => ({ id, label: MISTAKES[id] || id, count: c }));
}
const ledger = (k, v, cls = '') => h('div', {}, h('span', {}, k), h('strong', { class: cls }, v));
function sessionChecklist() {
  const day = new Date().toDateString();
  const c = (state.settings.sessionCheck ||= {});
  if (c.day !== day) { c.day = day; c.done = {}; }
  const items = [['macro', 'Macro / bias written in one sentence'], ['news', 'News checked: no entry ±2 min of red-folder (desk rule)'], ['risk', 'Risk set: max $300/trade, halt at -$600 (desk rule)'], ['payout', 'Payout guard: winning days + consistency checked, no forcing a day'], ['flat', 'Flat plan: no overnight hold, done by the close']];
  return h('div', { class: 'brushup' }, h('h3', {}, 'Session checklist'), items.map(([id, label]) =>
    h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: !!c.done[id], onchange: e => { c.done[id] = e.target.checked; save(); } }), h('span', {}, label))));
}
export function tradeHub(root) {
  const free = (state.settings.free ||= { sym: 'any', time: 'ny', tf: 5 });
  const s = stats(), miss = topMistakes();
  const list = h('div', { class: 'list' }, [...CORE.map(k => [k, SETUPS[k].name, null]), ['mix', 'Mixed', 'Your four strategies, shuffled'], ...['sweep', 'fvg', 'ob'].map(k => [k, `Building block: ${SETUPS[k].name}`, null])].map(([k, name, sub]) => {
    const st = k === 'mix' ? null : stats(k);
    return row(`#/practice/trade/${k}`, name, sub || (st.n ? `${shortRate(state.tradeDrills.filter(x => x.key === k && x.ok).length, st.graded)} correct, tier ${TIERS[tierOf(state, 't-' + k)]}` : 'Not practiced yet'));
  }));
  root.append(head('Trade charts', 'A real chart stopped at a real moment. Buy, sell or wait, then see whether you won.', '#/practice'),
    s.graded ? h('div', { class: 'ledger' }, ledger('Correct reads', shortRate(state.tradeDrills.filter(x => x.ok).length, s.graded)), ledger('Process score', `${s.proc}`), ledger('Stand-aside streak', String(state.waits?.streak || 0))) : '',
    s.graded ? h('p', { class: 'sub' }, `Correct reads: ${rate(state.tradeDrills.filter(x => x.ok).length, s.graded)}.`) : '',
    h('a', { class: 'btn wide', href: '#/progress' }, 'Full progress: calibration, mistakes, rank'),
    h('h2', { class: 'section' }, 'Free reps'),
    h('p', { class: 'sub' }, 'No rules and no checklist. Read the chart, take your trade, see what happened. Free reps are screen time only: they are never scored, because one result says nothing about the decision.'),
    h('label', { class: 'field' }, 'Market'), seg([['any', 'Any'], ['NQ', 'Nasdaq'], ['ES', 'S&P'], ['GC', 'Gold']], free.sym, v => { free.sym = v; save(); }),
    h('label', { class: 'field' }, 'Time of day'), seg(Object.entries(FREE_TIMES).map(([k, v]) => [k, v[0]]), free.time, v => { free.time = v; save(); }),
    h('label', { class: 'field' }, 'Entry chart'), seg([[1, '1m'], [3, '3m'], [5, '5m'], [15, '15m']], free.tf, v => { free.tf = v; save(); }),
    h('a', { class: 'btn primary wide', href: '#/practice/trade/free' }, 'Start free reps'),
    h('h2', { class: 'section' }, 'Strategy setups'),
    h('p', { class: 'sub' }, 'About four in five are a setup to execute (buys and sells, split evenly) and one in five is a near-miss where the answer is wait. Valid moments are kept whether they won or lost: a correct read can still lose, here and live. Real sessions have far more waiting.'),
    miss.length ? h('div', { class: 'callout' }, h('strong', {}, 'Your most repeated mistakes'), ...miss.map(m => h('p', {}, h('a', { href: remedyHref(m.id) }, `${m.label} (${m.count}), fix it`)))) : '',
    h('a', { class: 'btn wide', href: '#/routine' }, 'Pre-session routine (3 minutes)'),
    sessionChecklist(),
    forecasts(),
    list,
    h('h2', { class: 'section' }, 'Other ways to practice'),
    h('div', { class: 'list' },
      row('#/practice/closecalls', 'Close calls', 'Valid setups mixed with near-misses. Name the missing rule.'),
      row('#/practice/timing', 'Entry timing', 'Early, on confirmation, or chasing? Graded apart from direction.'),
      row('#/practice/manage', 'Trade management', 'Hold, breakeven, half or out, and what each did across similar trades'),
      row('#/practice/stops', 'Stop placement', 'Tight, structural or wide, tested across similar trades'),
      row('#/practice/grade', 'Grade the setup', 'A+, A, B+ or B by the app rubric'),
      row('#/practice/regime', 'Classify the day first', 'Trend or range, then decide'),
      row('#/practice/multi', 'Three markets, one moment', 'Which of NQ, ES and gold has the setup?'),
      row('#/practice/reversal', 'Advanced: counter-macro reversal', 'Displacement against the macro, 0.50 hold. Separate stats.')),
    h('h2', { class: 'section' }, '60-second brush-ups'),
    h('p', { class: 'sub' }, 'Recap, checklist, traps and a worked example per strategy. Read one, then drill it.'),
    ...Object.keys(SETUPS).map(k => h('details', { class: 'brushup-wrap' }, h('summary', {}, `${SETUPS[k].name} brush-up`), brushupHtml(h, k), h('a', { class: 'btn wide', href: `#/practice/trade/${k}` }, `Drill ${SETUPS[k].short}`))),
    h('p', { class: 'sub' }, 'Drills are weighted toward execution on purpose. Drill results say nothing about what a strategy would earn: the backtest page does.'),
    mixNote());
}

// how well your two stated probabilities match what happened (0 is perfect, 0.25 is guessing)
function forecasts() {
  const v = brierOf(state.tradeDrills, 'pValid', 'wasValid'), w = brierOf(state.tradeDrills, 'pWin', 'won');
  if (v.n < 10) return '';
  return h('p', { class: 'sub' }, `Your forecasts (Brier, lower is better, 0.25 is a coin flip): setup is valid ${v.brier.toFixed(2)} over ${v.n}${w.n >= 10 ? `, trade wins ${w.brier.toFixed(2)} over ${w.n}` : ''}.`);
}

// what the stored moments are made of, so the mix is not hidden
function mixNote() {
  const out = h('p', { class: 'sub' });
  fetch('data/tags.json').then(r => r.json()).then(t => {
    const c = {}; for (const v of Object.values(t)) for (const k of [v.r, v.v]) c[k] = (c[k] || 0) + 1;
    const n = Object.keys(t).length, p = k => `${Math.round(100 * (c[k] || 0) / n)}%`;
    out.textContent = `Stored chart mix (${n} moments): ${p('trend')} trend days, ${p('range')} range, ${p('news')} 8:30 release spike; volatility ${p('low')} low, ${p('normal')} normal, ${p('high')} high. Holidays and roll days are left out.`;
  }).catch(() => {});
  return out;
}

// pick a random real moment with enough data after it to play the trade out
async function randomMoment() {
  const f = state.settings.free || { sym: 'any', time: 'ny', tf: 5 };
  const [, from, to] = FREE_TIMES[f.time] || FREE_TIMES.ny;
  for (let t = 0; t < 30; t++) {
    const sym = f.sym === 'any' ? ['NQ', 'ES', 'GC'][rnd(3)] : f.sym;
    const { days } = await D.loadDaily(sym);
    const d = days[40 + rnd(days.length - 41)];
    if (d.roll || d.n < 1200) continue;
    const m1 = await D.loadWindow(sym, d.d, 1);
    const marks = [];
    for (let i = 3000; i < m1.length - 90; i++) {
      if (D.tradingDay(m1[i].t) !== d.d) continue;
      const m = pt(m1[i].t);
      if (m >= from && m < to && D.etMin(m1[i].t) % f.tf === f.tf - 1 && D.tradingDay(m1[i + 90].t) === d.d) marks.push(i);
    }
    if (marks.length) return { sym, day: d.d, m1, cur: marks[rnd(marks.length)], tf: f.tf };
  }
  throw new Error('Could not find a moment, try again');
}
async function setupMoment(key) {
  const bank = await loadBank();
  const k = key === 'mix' ? CORE[rnd(CORE.length)] : key;
  const seen = new Set([...state.tradeDrills.map(x => x.id), ...Object.keys(state.seen || {})]);
  const classes = ['long', 'short', 'wait'].filter(c => bank[k][c].length);
  // most drills are a trade to execute; a few are waits
  const cls = bank[k][pickClass(classes)];
  const fresh = cls.filter(x => !seen.has(`${k}|${x[0]}|${x[2]}`));
  let pick_ = fresh.length ? fresh[rnd(fresh.length)] : null, made = false;
  // every stored chart of this kind has been seen: look for a new one in the price history first
  if (!pick_) { pick_ = await freshMoment(k, cls === bank[k].wait ? 'wait' : cls === bank[k].long ? 'long' : 'short', seen); made = !!pick_; }
  if (!pick_) { pick_ = cls[rnd(cls.length)]; toast('You have seen every stored chart of this kind, so this one is a repeat'); }
  const [sym, day, t, macro] = pick_;
  (state.seen ||= {})[`${k}|${sym}|${t}`] = 1;
  if (made) toast('Stored charts used up: this one is newly found in the price history');
  const m1 = await D.loadWindow(sym, day, 1);
  const cur = m1.findIndex(b => b.t === t);
  if (cur < 0) throw new Error('That moment is missing from the data');
  return { sym, day, m1, cur, tf: SETUPS[k].tf, key: k, macro: macro || null, t };
}

export function tradeRun(root, key) {
  const wrap = h('div', { class: 'run' });
  root.append(wrap);
  return trader(wrap, { key: SETUPS[key] || key === 'free' ? key : 'mix' });
}

// where London and New York open on the chart's trading day
export function sessionMarks(m1, cur) {
  const day = D.tradingDay(m1[cur].t), out = [];
  let i = cur; while (i > 0 && D.tradingDay(m1[i - 1].t) === day) i--;
  const want = [[-360, 'Day'], [120, 'London'], [570, 'NY open']];
  for (; i <= cur && want.length; i++) if (pt(m1[i].t) >= want[0][0]) out.push({ kind: 'session', t: m1[i].t, label: want.shift()[1] });
  return out;
}

// The trading screen. `moment` trades one specific chart (used from the skill drills).
export function trader(wrap, { key = 'free', moment = null, onBack = null } = {}) {
  let chart = null, timer = null, dead = false, q = null, count = 0, score = { ok: 0, r: 0, trades: 0 };
  let tfRow, panel, ctx, chartEl, tier = 0;
  // 1 buy, 2 sell, 3 wait
  const onKey = e => {
    if (!q || q.done || q.pick || !wrap.isConnected || wrap.hidden || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.metaKey || e.ctrlKey) return;
    if (e.key === '1') choose('long'); else if (e.key === '2') choose('short'); else if (e.key === '3') submit('wait');
  };
  addEventListener('keydown', onKey);

  async function next() {
    clearInterval(timer); timer = null; chart?.destroy(); chart = null; count++;
    wrap.classList.remove('reviewing');
    wrap.replaceChildren(h('div', { class: 'loading' }, 'Loading a real chart'));
    try {
      const m = moment || (key === 'free' ? await randomMoment() : await setupMoment(key));
      if (dead) return;
      const k = m.key || (moment ? 'free' : key);
      q = { key: k, id: `${k}|${m.sym}|${m.t ?? m.m1[m.cur].t}`, sym: m.sym, macro: m.macro || null, m1: m.m1, cur: m.cur, from: m.cur, tick: sym$(m.sym).tick, tf: m.tf, pick: null, entry: null, sl: null, tp: null, list: null, be: k === 'dtr', drawings: m.drawings ? structuredClone(m.drawings) : [], hint: false, missed: false, waited: 0, done: false, speed: state.settings.speed || 1 };
      build();
    } catch (e) { console.error(e); if (!dead) wrap.replaceChildren(h('div', { class: 'loading' }, e.message, h('button', { class: 'btn', onclick: next }, 'Try again'), h('a', { class: 'btn', href: '#/practice/trade' }, 'Back'))); }
  }

  const free = () => q.key === 'free';
  const bars = (to = q.cur) => {
    if (q.tf >= 1440) return D.aggregate(q.m1, 1440, 0, to + 1);
    return D.aggregate(q.m1, q.tf, Math.max(0, to - Math.max(3000, q.tf * 600)), to + 1);
  };
  const dec = () => (q.sym === 'GC' ? 1 : 2);
  const fmt = v => v.toFixed(dec());

  function build() {
    const cfg = SETUPS[q.key];
    tier = free() ? 1 : tierOf(state, 't-' + q.key);
    if (tier === 0 && !free()) q.hint = true;
    chartEl = h('div', { class: 'chart' }); panel = h('div', { class: 'panel' });
    tfRow = h('div', { class: 'tfs' }, [1, 3, 5, 15, 30, 60, 240].map(v => h('button', { class: v === q.tf ? 'on' : '', 'data-tf': v, onclick: () => { q.tf = v; paintTfs(); show(false, q.cur, true); } }, D.TFS.find(x => x[0] === v)[1])));
    ctx = h('p', { class: 'context' });
    const back = onBack ? h('button', { class: 'iconbtn', 'aria-label': 'Back to the drill', onclick: onBack }, icon('back')) : h('a', { class: 'iconbtn', href: '#/practice/trade', 'aria-label': 'Back' }, icon('back'));
    const sub = free() ? (score.trades ? `${score.trades} trade${score.trades === 1 ? '' : 's'} this run, ${r2(score.r)}` : 'Result counts, no rules') : `${score.ok} of ${count - 1} read correctly`;
    wrap.replaceChildren(h('header', { class: 'subhead' }, back,
      h('div', { class: 'grow' }, h('div', { class: 'title' }, free() ? (moment ? 'Trade this chart' : `Free rep ${count}`) : `${cfg.short} drill ${count}`), h('div', { class: 'sub' }, free() ? sub : `${sub}, ${TIERS[tier]} tier`)),
      free() ? '' : h('button', { class: 'btn small', onclick: rulesSheet }, 'Rules')), ctx, tfRow, chartEl);
    chart = new Chart(chartEl, { decimals: dec(), tz: state.settings.tz, hideDate: true, drawings: q.drawings });
    if (q.key === 'dtr') { chart.fibSet = [0, .5, 1]; chart.bodySnap = true; } // DTR textbook: 0 / 0.50 / 1 only
    if (cfg && tier < 2) { q.list = checklistPanel(q.key); if (tier === 0 && window.innerWidth >= 900) q.list.el.open = true; wrap.insertBefore(q.list.el, chartEl); }
    wrap.append(toolbar(chart, tier === 2 ? [] : [h('button', { type: 'button', class: 'tool', 'aria-label': 'Show previous day and session levels', 'aria-pressed': 'false', onclick: e => { q.hint = !q.hint; e.currentTarget.classList.toggle('on', q.hint); e.currentTarget.setAttribute('aria-pressed', String(q.hint)); show(); } }, icon('eye', 19), h('span', {}, 'Levels')),
      h('button', { type: 'button', class: 'tool', 'aria-label': 'Show market structure: swings, BOS and CHoCH', 'aria-pressed': 'false', onclick: e => { q.struct = !q.struct; e.currentTarget.classList.toggle('on', q.struct); e.currentTarget.setAttribute('aria-pressed', String(q.struct)); show(); } }, icon('layers', 19), h('span', {}, 'Structure'))]), panel);
    if (tier === 0 && !free()) wrap.querySelectorAll('.tool[data-tool=ray], .tool[data-tool=trend], .tool[data-tool=brush]').forEach(b => b.remove());
    if (q.hint) wrap.querySelector('[aria-label="Show previous day and session levels"]')?.classList.add('on');
    chart.onTap = ({ price }) => {
      if (q.done || !q.pick) return;
      const p = E.roundTick(price, q.tick), long = q.pick === 'long';
      if (q.sl === null) { if (long ? p >= q.entry : p <= q.entry) return toast(`A stop for a ${long ? 'buy' : 'sell'} goes ${long ? 'below' : 'above'} the entry`); q.sl = p; }
      else if (q.tp === null) { if (long ? p <= q.entry : p >= q.entry) return toast(`A target for a ${long ? 'buy' : 'sell'} goes ${long ? 'above' : 'below'} the entry`); q.tp = p; }
      else return;
      lines(); paintDock();
    };
    chart.onLineDrag = (l, done) => {
      if (q.done || !l.key) return;
      l.price = E.roundTick(l.price, q.tick); q[l.key] = l.price;
      if (done) { lines(); paintDock(); }
    };
    requestAnimationFrame(() => { if (dead || !chart) return; show(true); });
    show(true); paintDock();
  }
  const paintTfs = () => [...tfRow.children].forEach(b => b.classList.toggle('on', +b.dataset.tf === q.tf));
  function show(reset, to = q.cur, preserve = false) {
    const at = preserve ? chart.anchor() : null;
    chart.bars = bars(to); chart.tfSec = q.tf * 60;
    if (reset) chart.resetView((tier === 0 ? 44 : 54) + rnd(20)); // a different amount of history each time
    else if (preserve) { if (at === null) chart.toEnd(); else chart.keepAt(at); } // the same moment stays on screen
    const ov = [];
    if (q.hint) { const t = q.m1[market(q.m1, q.from, q.tick).start].t; for (const l of keyLevels(market(q.m1, q.cur, q.tick))) ov.push({ kind: 'seg', t, price: l.price, label: l.name, color: 'ink', dash: true }); }
    ov.push(...(q.overlay || []), ...(q.marks || []).filter(m => m.at <= to));
    if (!free() && q.tf <= 30) ov.push(...sessionMarks(q.m1, q.cur));
    if (q.struct) { const st = E.smc(chart.bars);
      for (const e of st.events.filter(e => e.type !== 'sweep').slice(-4)) ov.push({ kind: 'seg', from: e.from, to: e.k, price: e.price, color: e.dir, label: e.type });
      for (const p of st.swings.slice(-10)) ov.push({ kind: 'mark', i: p.i, pos: p.type === 'H' ? 'above' : 'below', color: 'ink', label: p.label }); }
    chart.overlays = place(chart, ov);
    for (const l of chart.lines) if (l.key === 'entry') l.from = chart.tToIdx(q.m1[q.from].t);
    const b = q.m1[q.cur];
    ctx.replaceChildren(h('strong', {}, `${tier === 2 && !q.done ? 'Instrument hidden' : q.sym}, ${chart.fmtTime.call({ tz: chart.tz, hideDate: true, tfSec: 60 }, b.t + 60, true)}`), q.macro ? ` Assume your macro is ${q.macro === 'long' ? 'bullish' : 'bearish'}.` : q.done ? '' : ' The last candle has just closed.');
    // the ORB trend filter needs daily closes, which the intraday chart cannot show
    if (q.key === 'orb') { const c = priorCloses(q.m1, q.cur); if (c.length === 20) ctx.append(` Yesterday closed ${fmt(c[19])}; its 20-day average is ${fmt(c.reduce((a, b) => a + b, 0) / 20)}.`); }
    chart.draw();
  }
  function lines() {
    const out = [];
    if (q.pick && q.entry !== null) {
      const from = chart.tToIdx(q.m1[q.from].t);
      out.push({ price: q.entry, key: 'entry', from, color: '#6b7a99', label: 'Entry', drag: !q.done, fit: true });
      if (q.sl !== null) out.push({ price: q.sl, key: 'sl', color: '#d4586a', label: 'Stop', drag: !q.done, fit: true });
      if (q.tp !== null) out.push({ price: q.tp, key: 'tp', color: '#23a07c', label: 'Target', drag: !q.done, fit: true });
    }
    chart.lines = out; chart.placing = !q.done && !!q.pick && (q.sl === null || q.tp === null); chart.draw();
  }
  function choose(side) {
    q.pick = side; q.entry = q.m1[q.cur].c; q.sl = null; q.tp = null; chart.setTool('cursor'); chart.manual = null; lines(); paintDock();
  }
  const orderType = () => { const m = q.m1[q.cur].c, long = q.pick === 'long'; return Math.abs(q.entry - m) <= q.tick * 2 ? 'at market' : (long ? q.entry < m : q.entry > m) ? 'limit' : 'stop order'; };
  // a stated probability, one tap; untouched stays empty and is not scored
  function chance(label, key) {
    return h('div', { class: 'chance' }, h('p', { class: 'sub' }, label),
      h('div', { class: 'chips' }, [10, 30, 50, 70, 90].map(n => h('button', { type: 'button', class: q[key] === n / 100 ? 'on' : '', onclick: () => { q[key] = q[key] === n / 100 ? null : n / 100; paintDock(); } }, `${n}%`))));
  }
  function paintDock() {
    if (q.done) return;
    if (!q.pick) {
      chart.placing = false;
      return panel.replaceChildren(
        h('div', { class: 'order' }, h('button', { class: 'btn sell', onclick: () => choose('short') }, '\u25bc Sell'), h('button', { class: 'btn', onclick: () => submit('wait') }, 'Wait'), h('button', { class: 'btn buy', onclick: () => choose('long') }, '\u25b2 Buy')),
        free() ? '' : chance('Chance a valid setup is here', 'pValid'),
        free() ? h('button', { class: 'btn quiet wide', onclick: advance }, icon('step', 16), 'Not sure yet, show one more candle') : h('p', { class: 'step hint' }, 'Step 1: tick your checklist. Step 2: call it.'));
    }
    const long = q.pick === 'long', risk = q.sl === null ? null : Math.abs(q.entry - q.sl), spec = sym$(q.sym).micro;
    const max = state.settings.account * state.settings.riskPct / 100;
    const step = q.sl === null ? 'Tap the chart where your stop goes.' : q.tp === null ? 'Now tap your target, or pick a ratio.' : 'Drag any line to adjust. Drag Entry to use a limit or stop order.';
    const ready = q.sl !== null && q.tp !== null && (long ? q.sl < q.entry && q.tp > q.entry : q.sl > q.entry && q.tp < q.entry);
    panel.replaceChildren(
      h('p', { class: 'step' }, step),
      risk ? h('div', { class: 'ledger' }, ledger('Risk', `${fmt(risk)} pts`), ledger('Reward to risk', q.tp === null ? 'not set' : `1:${(Math.abs(q.tp - q.entry) / risk).toFixed(1)}`), ledger(`${spec.code} size`, `${Math.floor(max / (risk * spec.point))} max`)) : '',
      risk ? h('div', { class: 'chips' }, (q.key === 'orb' ? [0.5, 1, 2] : [1, 1.5, 2, 3]).map(n => h('button', { onclick: () => { q.tp = E.roundTick(q.entry + (long ? 1 : -1) * risk * n, q.tick); lines(); paintDock(); } }, `Target 1:${n}`))) : '',
      q.tp !== null && q.key === 'dtr' ? h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: q.be, onchange: e => (q.be = e.target.checked) }), h('span', {}, 'DTR halfway rule: move stop to entry halfway to target')) : '',
      q.tp !== null && q.key === 'm15' ? h('p', { class: 'note' }, 'Management simulated: 50% off halfway to target, stop to entry after the entry swing breaks.') : '',
      q.tp !== null && q.key === 'mslsd' ? h('p', { class: 'note' }, 'Management simulated: breakeven after the 2nd new 5m swing, then trail behind each new swing.') : '',
      q.tp !== null && q.key === 'orb' ? h('p', { class: 'note' }, 'Playbook target is 0.5R. Leave stop and target alone; flat at 16:00.') : '',
      q.tp !== null && !free() ? h('div', {}, chance('Chance this setup is valid', 'pValid'), chance('Chance it wins', 'pWin')) : '',
      h('div', { class: 'order sticky' }, h('button', { class: 'btn', onclick: () => { q.pick = null; q.sl = q.tp = q.entry = null; lines(); paintDock(); } }, 'Cancel'),
        h('button', { class: `btn grow ${long ? 'buy' : 'sell'}`, disabled: !ready, onclick: () => submit(q.pick) }, `Place ${long ? 'buy' : 'sell'} ${orderType()}`)));
  }
  function advance() {
    if (q.waited >= 40) return toast('That is enough watching. Make the call.');
    let c = q.cur; do c++; while (c < q.m1.length - 1 && D.etMin(q.m1[c].t) % q.tf !== q.tf - 1);
    q.cur = Math.min(c, q.m1.length - 2); q.from = q.cur; q.waited++;
    show();
  }
  function rulesSheet() {
    const a = analyzeSide(q.key, market(q.m1, q.cur, q.tick), q.pick || q.macro || 'long');
    sheet(`${SETUPS[q.key].name} rules`, h('div', {}, brushupHtml(h, q.key), h('p', { class: 'sub' }, q.pick || q.macro ? 'Every line must be true before you enter.' : 'Written for a buy. Mirror them for a sell. Every line must be true.'), h('ul', { class: 'plain' }, a.rules.map(r => h('li', {}, r.label)))));
  }
  function submit(pick) {
    if (free() || !q.list) return grade(pick);
    const a = pick === 'wait' ? null : analyzeSide(q.key, market(q.m1, q.cur, q.tick), pick);
    grade(pick, a && q.list.ticks.size ? q.list.answers(a.rules) : null);
  }

  function grade(pick, ticks) {
    q.pick = pick === 'wait' ? null : pick; q.done = true; q.from = q.cur;
    const notes = [], mistakes = [];
    let ok = null, proc = null, res = null, model = null, shown = null, breakdown = null;
    const beTrigger = q.key === 'm15' && pick !== 'wait' ? beTriggerFor(q.m1, q.cur, pick) : null;
    const run = () => simulate(q.m1, q.cur, { side: pick, entry: q.entry, sl: q.sl, tp: q.tp }, { tick: q.tick, breakeven: q.key === 'dtr' && q.be, minute: pt, maxBars: 480, manage: ['dtr', 'm15', 'mslsd'].includes(q.key) ? q.key : null, beTrigger, slip: state.settings.costs === false ? 0 : q.tick });
    if (free()) {
      if (pick !== 'wait') res = run();
    } else {
      const mk = market(q.m1, q.cur, q.tick), a = analyze(q.key, mk, q.macro);
      const mine = pick === 'wait' ? null : analyzeSide(q.key, mk, pick);
      shown = mine || a.best;
      const anyValid = a.sides.find(s => s.valid);
      if (pick === 'wait') {
        ok = !anyValid && !q.missed; breakdown = scoreWait({ anyValid: !!anyValid, missed: q.missed }); proc = breakdown.score;
        if (!ok) { mistakes.push('missed'); notes.push(anyValid ? `There was a valid ${anyValid.side === 'long' ? 'buy' : 'sell'} here. All rules were met.` : 'A valid setup printed while you were watching, and it passed.'); }
        else notes.push(shown.failed === 1 ? 'Right. It looked close, but one rule was missing.' : 'Right. Too many rules were missing.');
        model = shown.plan;
      } else {
        const counterMacro = q.key === 'dtr' && q.macro && pick !== q.macro;
        ok = mine.valid && !counterMacro;
        if (counterMacro) { mistakes.push('macro'); notes.push(`Counter-macro: your stated macro was ${q.macro === 'long' ? 'bullish' : 'bearish'}. DTR standard trades are macro-aligned; the counter-macro exception is advanced, large-range only, and is not graded as a standard setup.`); }
        const chase = Math.abs(q.entry - q.m1[q.cur].c) > Math.abs(q.entry - q.sl) * .5 && (pick === 'long' ? q.entry > q.m1[q.cur].c : q.entry < q.m1[q.cur].c);
        if (chase) { mistakes.push('entry'); notes.push('Entry: dragged far past the trigger close. That is chasing, not the planned entry.'); }
        if (!ok) { mine.rules.filter(r => !r.pass).forEach(r => mistakes.push(r.id)); notes.push(anyValid && anyValid.side !== pick ? `The valid trade here was the other side: a ${anyValid.side === 'long' ? 'buy' : 'sell'}.` : anyValid ? '' : 'The rules said wait.'); }
        model = mine.plan;
        if (ok && model) q.setup = playModel(q.key, q.m1, q.cur, pick, model, q.tick, pt);
        const risk = Math.abs(q.entry - q.sl), rr = Math.abs(q.tp - q.entry) / risk, min = SETUPS[q.key].minRR;
        let stop = 'none';
        if (ok && model) {
          const need = Math.abs(q.entry - model.sl);
          if (risk < need * .8) { stop = 'tight'; mistakes.push('stop-tight'); notes.push(`Stop: inside the structure. The level that proves you wrong is ${fmt(model.sl)}.`); }
          else if (risk > need * 2) { stop = 'wide'; mistakes.push('stop-wide'); notes.push(`Stop: much wider than needed. ${fmt(model.sl)} would have been enough.`); }
          else { stop = 'ok'; notes.push('Stop: well placed.'); }
        }
        if (rr < min - .05) { mistakes.push('rr-low'); notes.push(`Target: 1:${rr.toFixed(1)} is under the 1:${min} this drill asks for.`); }
        breakdown = scoreTrade({ valid: mine.valid, counterMacro, chase, stop, rr, minRR: min }); proc = breakdown.score;
        res = run();
      }
      if (ticks) {
        const wrong = mine.rules.filter((r, i) => ticks[i] !== r.pass);
        if (wrong.length) notes.push(`Checklist: you misread ${wrong.length} of ${mine.rules.length}. Check ${wrong.map(r => `"${r.label}"`).join(' and ')}.`);
        else notes.push('Checklist: you read every rule correctly.');
      }
    }
    if (res) {
      if (res.result === 'stop') { const later = q.m1.slice(res.end, res.end + 180).some(b => pick === 'long' ? b.h >= q.tp : b.l <= q.tp); if (later) notes.push('Price stopped you out and then reached your target. Compare your stop with the structure behind it.'); }
      if (res.result !== 'unfilled') notes.push(`Before you were out, price went ${res.mfe.toFixed(1)}R your way at best and ${res.mae.toFixed(1)}R against you at worst.`);
      // where the order filled and where it ended
      q.marks = res.entry === null ? [] : [{ kind: 'mark', t: q.m1[res.at].t, at: res.at, pos: pick === 'long' ? 'below' : 'above', color: 'ink', label: 'In' }, { kind: 'mark', t: q.m1[res.end].t, at: res.end, pos: pick === 'long' ? 'above' : 'below', color: res.r > 0 ? 'up' : 'down', label: 'Out' }];
    }
    const r = res && res.result !== 'unfilled' ? res.r : null;
    if (ok) score.ok++;
    if (r !== null) { score.r += r; score.trades++; }
    state.tradeDrills.push({ id: q.id, key: q.key, pick, ok, proc, r, mistakes, hint: q.hint, confidence: q.pValid === undefined || q.pValid === null ? null : Math.max(1, Math.round((pick === 'wait' ? 1 - q.pValid : q.pValid) * 5)),
      pValid: q.pValid ?? null, pWin: q.pWin ?? null, wasValid: free() ? null : !!(analyze(q.key, market(q.m1, q.cur, q.tick), q.macro).sides.some(x => x.valid)), won: r === null ? null : r > 0, parts: breakdown?.parts || null, at: Date.now() });
    if (state.tradeDrills.length > 1000) state.tradeDrills.shift();
    if (free()) logRep(null, true, 'drill'); else logRep('t-' + q.key, ok);
    let shouldWait = null;
    if (!free()) {
      shouldWait = !analyze(q.key, market(q.m1, q.cur, q.tick), q.macro).sides.some(x => x.valid) && !q.missed;
      noteDecision(state, shouldWait, pick === 'wait');
      const moved = noteTier(state, 't-' + q.key, ok);
      if (moved) toast(moved > 0 ? `Promoted to the ${TIERS[tierOf(state, 't-' + q.key)]} tier` : `Moved back to the ${TIERS[tierOf(state, 't-' + q.key)]} tier`);
      // misses join the review queue; a correct read advances anything due that this chart tested
      for (const m of new Set(mistakes)) srsNote(state, `m:${q.key}:${m}`, false);
      if (ok) for (const x of shown.rules) srsNote(state, `m:${q.key}:${x.id}`, true);
      if (ok && shouldWait) srsNote(state, `m:${q.key}:missed`, true);
      save();
    }
    q.list?.reveal(shown.rules);
    // a correct setup is always played to its own result, even if your orders ended earlier
    const far = q.setup && (!res || q.setup.end > res.end) ? { ...res, ...(res || {}), end: q.setup.end } : res;
    const data = { breakdown, pick, ok, proc, res, far, shown, model, shouldWait, mistakes, notes: notes.filter(Boolean), rec: state.tradeDrills[state.tradeDrills.length - 1] };
    if (free()) return reveal(far, () => showReview(data, true));
    // the read is judged first; the result plays only after you have judged it yourself
    if (state.settings.askFirst === false) reveal(far, () => showReview(data, true));
    else showReview(data, false);
  }

  // play the future forward one candle at a time
  function reveal(res, then) {
    chart.dim = null; q.overlay = null; chart.setTool('cursor'); chart.manual = null; if (chart.offset < 6 || chart.offset > 20) chart.offset = 8;
    const from = q.cur, end = Math.min(q.m1.length - 1, res ? Math.max(res.end + q.tf * 4, from + q.tf * 8) : from + q.tf * 30);
    let c = from, paused = false;
    const stride = () => q.tf * Math.max(1, Math.ceil((end - from) / q.tf / 90));
    const finish = () => { clearInterval(timer); timer = null; q.shownTo = end; lines(); show(false, end); then(); };
    const tick = () => { if (paused) return; c = Math.min(end, c + stride()); show(false, c); if (c >= end) finish(); };
    const start = () => { clearInterval(timer); timer = setInterval(tick, 220 / q.speed); };
    const pauseBtn = h('button', { class: 'btn', onclick: () => { paused = !paused; pauseBtn.textContent = paused ? 'Play' : 'Pause'; } }, 'Pause');
    panel.replaceChildren(h('p', { class: 'step' }, res ? 'Playing it out' : 'You stayed flat. Here is what happened next.'),
      seg([[1, '1x'], [3, '3x'], [8, '8x']], q.speed, v => { q.speed = v; state.settings.speed = v; save(); start(); }),
      h('div', { class: 'order' }, pauseBtn, h('button', { class: 'btn primary grow', onclick: finish }, 'Skip to result')));
    lines(); show(false, from); start();
  }

  function outcome(res, pick) {
    if (!res) {
      const base = q.m1[q.from].c, after = q.m1.slice(q.from + 1, (q.shownTo ?? q.from) + 1);
      const up = after.length ? Math.max(...after.map(b => b.h)) - base : 0, dn = after.length ? base - Math.min(...after.map(b => b.l)) : 0;
      return { title: 'No trade', cls: '', big: 'Flat', small: `Price then reached ${fmt(Math.max(0, up))} points above and ${fmt(Math.max(0, dn))} points below.` };
    }
    if (res.result === 'unfilled') return { title: 'Not filled', cls: '', big: '0R', small: 'Price never reached your entry, so there was no trade.' };
    const spec = sym$(q.sym).micro, risk = Math.abs(res.entry - q.sl), max = state.settings.account * state.settings.riskPct / 100;
    const size = Math.max(1, Math.floor(max / (risk * spec.point))), usd = res.r * risk * spec.point * size;
    const title = res.result === 'breakeven' && res.r < 1 ? 'Breakeven' : res.r > 0 ? 'You won' : res.r < 0 ? 'You lost' : 'Flat';
    const how = { target: 'Target hit', stop: 'Stop hit', breakeven: 'Stopped at entry', time: 'Still open at the cut-off, closed there' }[res.result];
    const fees = state.settings.costs === false ? 0 : 2 * spec.fee * size;
    return { title, cls: res.r > 0 ? 'up' : res.r < 0 ? 'down' : '', big: r2(res.r), small: `${how}. ${money(usd - fees)} on ${size} ${spec.code}, ${fees ? `after $${fees.toFixed(0)} commissions and 1 tick slippage` : 'with no costs counted'}.` };
  }

  function showReview(data, played) {
    const { breakdown, pick, ok, proc, res, far, shown, model, shouldWait, mistakes, rec } = data;
    const notes = [...data.notes];
    wrap.classList.add('reviewing');
    const waitRight = !free() && pick === 'wait' && ok;
    // the one thing that decided it
    const failed = shown ? shown.rules.filter(x => !x.pass) : [];
    const trigger = ['break', 'choch', 'trigger', 'retrace', 'react', 'back', 'tap', 'zone', 'mid'];
    const key_ = free() ? null : failed[0] || trigger.map(id => shown.rules.find(x => x.id === id)).find(Boolean) || shown.rules[shown.rules.length - 1];
    let sentence = '';
    if (!free()) sentence = ok ? (waitRight ? `Right to stand aside: ${failed[0] ? `"${failed[0].label}" was not met.` : 'no side had every rule.'}` : `Every rule was met. The deciding one: ${key_.label}.`)
      : failed[0] ? `${failed[0].label}: not met. ${failed[0].detail || ''}` : mistakes[0] ? `${MISTAKES[mistakes[0]] || mistakes[0]}.` : 'The rules did not support this call.';
    if (key_ && !q.expanded) {
      q.overlay = key_.ov; show(false, q.shownTo ?? q.cur);
      const idx = chart.overlays.map(o => o.i ?? o.from).filter(v => v !== undefined && v < chart.bars.length);
      chart.dim = idx.length ? Math.max(0, Math.floor(Math.min(...idx)) - 3) : null; chart.draw();
    }
    let o = played ? outcome(res, pick) : null;
    // right setup, but your own stop, target or entry missed out: show both, clearly labeled
    if (played && ok && q.setup && pick !== 'wait' && !(res && res.r > 0)) {
      notes.unshift(`Your own orders: ${res && res.result !== 'unfilled' ? r2(res.r) : 'never filled'}. The setup was right; fix the order placement.`);
      o = { title: 'Setup won, your orders did not', cls: 'up', big: r2(q.setup.r), small: 'Result of the model entry, stop and target.' };
    }
    let hypothetical = '';
    if (played && !free() && pick === 'wait' && model) {
      const h2 = playModel(q.key, q.m1, q.from, shown.side, model, q.tick, pt);
      hypothetical = `${shown.valid ? 'The rule-based trade' : `The tempting ${shown.side === 'long' ? 'buy' : 'sell'}`} would have made ${r2(h2.r)}.`;
    }
    const verdict = free() ? '' : h('div', { class: `verdict4 ${ok ? 'good' : 'break'}` },
      h('strong', {}, ok ? 'Good process' : 'Rule break'),
      h('span', {}, ok ? `Process score ${proc} of 100` : `${[...new Set(mistakes)].slice(0, 2).map(m => MISTAKES[m] || m).join(', ') || 'Wrong call'}. Process score ${proc}`),
      h('p', {}, sentence), breakdown ? h('p', { class: 'sub' }, breakdown.parts.map(([n, got, of]) => `${n} ${got}/${of}`).join(', ') + (breakdown.fatal.length ? `. Capped at 39: ${breakdown.fatal.join(', ')}.` : '')) : '');
    const playIt = () => reveal(far, () => showReview(data, true));
    const judge = v => { rec.self = v; save(); playIt(); };
    const result = !played
      ? h('div', { class: 'judge' }, h('p', { class: 'ask' }, 'Before the result: was that a good trade?'),
        h('div', { class: 'actions' }, h('button', { class: 'btn grow', onclick: () => judge('yes') }, 'Yes'), h('button', { class: 'btn grow', onclick: () => judge('no') }, 'No'), h('button', { class: 'btn grow', onclick: () => judge('unsure') }, 'Not sure')))
      : free() ? h('div', { class: `banner ${o.cls}` }, h('span', {}, o.title), h('strong', {}, o.big), h('small', {}, o.small))
      : h('div', { class: 'outcome-line' }, h('p', {}, h('b', {}, `${o.big} `), `(outcome does not grade the read). ${o.title}. ${o.small}`), hypothetical ? h('p', {}, hypothetical) : '',
        rec.self === 'yes' || rec.self === 'no' ? h('p', {}, (rec.self === 'yes') === ok ? 'Your judgment of the trade matched the rules.' : 'Your judgment of the trade did not match the rules. That gap is worth a second look.') : '');
    const rules = free() ? '' : h('ul', { class: 'rules' }, shown.rules.map(x => h('li', { class: x.pass ? 'ok' : 'no' }, h('button', { onclick: e => {
      [...rules.querySelectorAll('button')].forEach(b => b.classList.remove('on')); e.currentTarget.classList.add('on');
      q.expanded = true; chart.dim = null; q.overlay = x.ov; show(false, q.shownTo ?? q.cur);
      if (!x.ov.length) toast('This rule is about time or risk, nothing to draw');
    } }, icon(x.pass ? 'check' : 'x', 16), h('span', {}, x.label, x.detail ? h('small', {}, x.detail) : '')))));
    const tagButtons = tags => h('div', { class: 'chips' }, tags.map(t => h('button', { onclick: e => { rec.tags ||= []; const i = rec.tags.indexOf(t); i < 0 ? rec.tags.push(t) : rec.tags.splice(i, 1); e.currentTarget.classList.toggle('on'); save(); } }, t)));
    const another = () => { q = null; next(); };
    const nextRow = onBack ? h('button', { class: 'btn primary grow', onclick: onBack }, 'Back to the drill')
      : h('button', { class: 'btn primary grow', onclick: another }, free() ? 'Next chart' : 'One more like this');
    const fix = !free() && mistakes[0] ? mistakes[0] : null;
    panel.replaceChildren(verdict, result,
      h('div', { class: 'order sticky' }, nextRow,
        fix ? h('a', { class: 'btn', href: remedyHref(fix, q.key) }, `Review: ${MISTAKES[fix] || fix}`) : free() || onBack ? '' : h('a', { class: 'btn', href: `#/learn/concept/${TIPS[q.key]}` }, 'Review the concept'),
        onBack ? '' : h('a', { class: 'btn quiet', href: '#/' }, 'Done for today')),
      h('details', { class: 'more-detail', open: free() }, h('summary', {}, 'Full breakdown'),
        h('div', { class: 'review' }, ...(played ? notes.map(n => h('p', {}, n)) : []),
          h('button', { class: 'btn wide', onclick: () => { const to = Math.min(q.m1.length - 1, (q.shownTo ?? q.cur) + q.tf * 20); if (to === q.shownTo) return toast('No more data on this chart'); if (!played) return toast('Answer the question first'); q.shownTo = to; show(false, to); } }, 'More candles'),
          free() && pick !== 'wait' ? h('div', { class: 'reflect' }, h('p', { class: 'sub' }, 'Why did you take it? Tagging it builds your own record of what works.'), tagButtons(['With the trend', 'At a zone', 'After a sweep', 'Break of structure', 'Range edge', 'Gut feel', 'Chased it']), tagRecord()) : '',
          !free() && pick !== 'wait' ? h('div', { class: 'reflect' }, h('p', { class: 'sub' }, 'Tag what actually happened.'), tagButtons(['Chased it', 'Counter-macro', 'Entered early', 'Oversized stop', 'Should have waited', 'Followed the plan'])) : '',
          ...(free() ? [] : [h('h3', {}, pick === 'wait' ? `Rules for the ${shown.side === 'long' ? 'buy' : 'sell'} side` : `Rules for your ${shown.side === 'long' ? 'buy' : 'sell'}`),
            h('p', { class: 'sub' }, 'Tap a rule to see it on the chart.'), rules,
            model ? h('button', { class: 'btn wide', onclick: e => {
              chart.lines = [...chart.lines.filter(l => !l.model), { price: model.entry, color: '#8c7a4f', label: 'Model entry', dash: true, model: true, fit: true }, { price: model.sl, color: '#d4586a', label: 'Model stop', dash: true, model: true, fit: true }, { price: model.tp, color: '#23a07c', label: 'Model target', dash: true, model: true, fit: true }];
              chart.draw(); e.currentTarget.replaceWith(h('p', { class: 'note' }, model.why));
            } }, 'Show the model trade') : '',
            h('a', { class: 'btn wide', href: `#/learn/concept/${TIPS[q.key]}` }, failed.length ? 'Study this setup' : 'Review the concept')]))));
    panel.scrollTop = 0;
  }
  function tagRecord() {
    const by = {};
    for (const x of state.tradeDrills) if (x.r !== null) for (const t of x.tags || []) { const v = by[t] || (by[t] = { n: 0, r: 0 }); v.n++; v.r += x.r; }
    const rows = Object.entries(by).filter(([, v]) => v.n >= 3).sort((a, b) => b[1].r / b[1].n - a[1].r / a[1].n);
    return rows.length ? h('p', { class: 'sub' }, `Your average by reason: ${rows.map(([t, v]) => `${t} ${r2(v.r / v.n)} (${v.n})`).join(', ')}.`) : '';
  }

  next();
  return () => { dead = true; clearInterval(timer); removeEventListener('keydown', onKey); chart?.destroy(); };
}
