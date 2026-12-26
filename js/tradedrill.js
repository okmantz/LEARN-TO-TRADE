// Trade practice: a real moment from the data. Mark it up, choose buy, sell or wait, set the stop and
// target, then watch it play out. Free reps are scored on the result alone. Strategy drills also grade
// the decision against the written rules, separately from whether it won.
import { h, icon, state, save, sheet, toast, seg, logRep, head, row } from './ui.js';
import * as D from './data.js';
import * as E from './engine.js';
import { Chart } from './chart.js';
import { toolbar, place } from './tools.js';
import { SETUPS, market, analyze, analyzeSide, keyLevels, priorCloses, pt } from './setups.js';
import { simulate, playModel, beTriggerFor } from './outcome.js';
import { checklistPanel } from './checklist.js';
import { BRUSHUP, brushupHtml } from './brushup.js';
import { CORE } from './path.js';

let bankPromise;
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
const MISTAKES = { macro: 'Counter-macro trade', entry: 'Entry far from the trigger', trend: 'Trading against the trend', zone: 'No valid zone', sweep: 'No liquidity sweep yet', choch: 'Entering before the CHoCH', trigger: 'Entering before the trigger', poi: 'No point of interest', window: 'Outside the time window', asia: 'Trading the Asian session', room: 'Not enough room to target', range: 'Trading before the range is set', colour: 'Range candle color disagrees', break: 'No fresh close outside the range', chase: 'Chasing', tap: 'Entering before the pullback to the zone', h4: 'H4 not delivering', mid: 'Not at an M30 midpoint', disp: 'No displacement', retrace: 'No 0.50 rejection close', valid: 'Setup already invalid', level: 'No clear level swept', back: 'Level broke, not swept', body: 'No rejection candle', htf: 'Fighting the 1H trend', react: 'No reaction close', 'stop-tight': 'Stop inside the structure', 'stop-wide': 'Stop far too wide', 'rr-low': 'Reward too small for the risk', missed: 'Missing a valid setup' };
export function topMistakes(n = 3) {
  const count = {};
  for (const x of state.tradeDrills.slice(-100)) for (const m of x.mistakes) count[m] = (count[m] || 0) + 1;
  return Object.entries(count).sort((a, b) => b[1] - a[1]).slice(0, n).map(([id, c]) => ({ id, label: MISTAKES[id] || id, count: c }));
}
const ledger = (k, v, cls = '') => h('div', {}, h('span', {}, k), h('strong', { class: cls }, v));
function curve() {
  const rs = state.tradeDrills.filter(x => x.r !== null).slice(-100).map(x => x.r);
  if (rs.length < 3) return '';
  let t = 0; const pts = [0, ...rs.map(r => (t += r))], lo = Math.min(...pts), hi = Math.max(...pts), span = hi - lo || 1;
  const xy = pts.map((v, i) => `${(i / (pts.length - 1) * 300).toFixed(1)},${(88 - (v - lo) / span * 80).toFixed(1)}`).join(' ');
  return h('figure', { class: 'curve', html: `<svg viewBox="0 0 300 96" preserveAspectRatio="none" role="img" aria-label="Cumulative R"><line x1="0" x2="300" y1="${(88 - (0 - lo) / span * 80).toFixed(1)}" y2="${(88 - (0 - lo) / span * 80).toFixed(1)}" stroke="var(--line)"/><polyline points="${xy}" fill="none" stroke="var(--accent)" stroke-width="2" vector-effect="non-scaling-stroke"/></svg><figcaption>Running total in R, last ${rs.length} trades</figcaption>` });
}

function sessionChecklist() {
  const day = new Date().toDateString();
  const c = (state.settings.sessionCheck ||= {});
  if (c.day !== day) { c.day = day; c.done = {}; }
  const items = [['macro', 'Macro / bias written in one sentence'], ['news', 'News checked: no entry ±2 min of red-folder (desk rule)'], ['risk', 'Risk set: max $300/trade, halt at -$600 (desk rule)'], ['payout', 'Payout guard: winning days + consistency checked, no forcing a day'], ['flat', 'Flat plan: no overnight hold, done by the close']];
  return h('div', { class: 'brushup' }, h('h3', {}, 'Session checklist'), items.map(([id, label]) =>
    h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: !!c.done[id], onchange: e => { c.done[id] = e.target.checked; save(); } }), h('span', {}, label))));
}
function calibration() {
  const g = state.tradeDrills.filter(x => x.ok !== null && x.confidence);
  if (g.length < 10) return '';
  const avg = a => a.length ? (a.reduce((s, x) => s + x.confidence, 0) / a.length).toFixed(1) : '—';
  return h('p', { class: 'sub' }, `Confidence calibration (last ${g.length} graded): correct reads averaged ${avg(g.filter(x => x.ok))}/5 confidence, wrong reads ${avg(g.filter(x => !x.ok))}/5. If wrong reads feel as confident as right ones, slow down and use the checklist.`);
}
export function tradeHub(root) {
  const free = (state.settings.free ||= { sym: 'any', time: 'ny', tf: 5 });
  const s = stats(), miss = topMistakes();
  const list = h('div', { class: 'list' }, [...CORE.map(k => [k, SETUPS[k].name, null]), ['mix', 'Mixed', 'Your four strategies, shuffled'], ...['sweep', 'fvg', 'ob'].map(k => [k, `Building block: ${SETUPS[k].name}`, null])].map(([k, name, sub]) => {
    const st = k === 'mix' ? null : stats(k);
    return row(`#/practice/trade/${k}`, name, sub || (st.n ? `${st.read}% correct reads over ${st.n}` : 'Not practiced yet'));
  }));
  root.append(head('Trade charts', 'A real chart stopped at a real moment. Buy, sell or wait, then see whether you won.', '#/practice'),
    s.trades ? h('div', { class: 'ledger' }, ledger('Trades', String(s.trades)), ledger('Win rate', `${s.win}%`), ledger('Total', r2(s.total), s.total > 0 ? 'up' : s.total < 0 ? 'down' : ''), ledger('Per trade', r2(s.avgR))) : '',
    curve(),
    h('h2', { class: 'section' }, 'Free reps'),
    h('p', { class: 'sub' }, 'No rules and no checklist. Read the chart, take your trade, get the result. The fastest way to stack up screen time.'),
    h('label', { class: 'field' }, 'Market'), seg([['any', 'Any'], ['NQ', 'Nasdaq'], ['ES', 'S&P'], ['GC', 'Gold']], free.sym, v => { free.sym = v; save(); }),
    h('label', { class: 'field' }, 'Time of day'), seg(Object.entries(FREE_TIMES).map(([k, v]) => [k, v[0]]), free.time, v => { free.time = v; save(); }),
    h('label', { class: 'field' }, 'Entry chart'), seg([[1, '1m'], [3, '3m'], [5, '5m'], [15, '15m']], free.tf, v => { free.tf = v; save(); }),
    h('a', { class: 'btn primary wide', href: '#/practice/trade/free' }, 'Start free reps'),
    h('h2', { class: 'section' }, 'Strategy setups'),
    h('p', { class: 'sub' }, 'About a third of the moments are valid buys, a third valid sells and a third near-misses where the answer is wait. Every valid moment in this bank went on to reach its target, so a correct read is a winning trade here. Live markets are different: a correct setup can still lose.'),
    miss.length ? h('div', { class: 'callout' }, h('strong', {}, 'Review queue — your most repeated mistakes'), h('p', {}, miss.map(m => `${m.label} (${m.count})`).join(', ')), h('p', { class: 'sub' }, 'Drill the setup below, read its 60-second brush-up first, and only count the rep if you can say the missing rule out loud before you pick.')) : '',
    sessionChecklist(),
    calibration(),
    list,
    h('h2', { class: 'section' }, '60-second brush-ups'),
    h('p', { class: 'sub' }, 'Recap, checklist, traps and a worked example per strategy. Read one, then drill it.'),
    ...Object.keys(SETUPS).map(k => h('details', { class: 'brushup-wrap' }, h('summary', {}, `${SETUPS[k].name} brush-up`), brushupHtml(h, k), h('a', { class: 'btn wide', href: `#/practice/trade/${k}` }, `Drill ${SETUPS[k].short}`))),
    h('p', { class: 'sub' }, 'Practice moments are hand-filtered to winners and evenly split. Real sessions contain far more waiting and include losses, so drill results say nothing about what a strategy would earn.'));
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
  const seen = new Set(state.tradeDrills.map(x => x.id));
  const classes = ['long', 'short', 'wait'].filter(c => bank[k][c].length);
  const cls = bank[k][classes[rnd(classes.length)]];
  const fresh = cls.filter(x => !seen.has(`${k}|${x[0]}|${x[2]}`));
  const [sym, day, t, macro] = (fresh.length ? fresh : cls)[rnd(fresh.length || cls.length)];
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

// The trading screen. `moment` trades one specific chart (used from the skill drills).
export function trader(wrap, { key = 'free', moment = null, onBack = null } = {}) {
  let chart = null, timer = null, dead = false, q = null, count = 0, score = { ok: 0, r: 0, trades: 0 };
  let tfRow, panel, ctx, chartEl;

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
    chartEl = h('div', { class: 'chart' }); panel = h('div', { class: 'panel' });
    tfRow = h('div', { class: 'tfs' }, [1, 3, 5, 15, 30, 60, 240].map(v => h('button', { class: v === q.tf ? 'on' : '', 'data-tf': v, onclick: () => { q.tf = v; paintTfs(); show(false, q.cur, true); } }, D.TFS.find(x => x[0] === v)[1])));
    ctx = h('p', { class: 'context' });
    const back = onBack ? h('button', { class: 'iconbtn', 'aria-label': 'Back to the drill', onclick: onBack }, icon('back')) : h('a', { class: 'iconbtn', href: '#/practice/trade', 'aria-label': 'Back' }, icon('back'));
    const sub = free() ? (score.trades ? `${score.trades} trade${score.trades === 1 ? '' : 's'} this run, ${r2(score.r)}` : 'Result counts, no rules') : `${score.ok} of ${count - 1} read correctly`;
    wrap.replaceChildren(h('header', { class: 'subhead' }, back,
      h('div', { class: 'grow' }, h('div', { class: 'title' }, free() ? (moment ? 'Trade this chart' : `Free rep ${count}`) : `${cfg.short} drill ${count}`), h('div', { class: 'sub' }, sub)),
      free() ? '' : h('button', { class: 'btn small', onclick: rulesSheet }, 'Rules')), ctx, tfRow, chartEl);
    chart = new Chart(chartEl, { decimals: dec(), tz: state.settings.tz, hideDate: true, drawings: q.drawings });
    if (q.key === 'dtr') { chart.fibSet = [0, .5, 1]; chart.bodySnap = true; } // DTR textbook: 0 / 0.50 / 1 only
    if (cfg) { q.list = checklistPanel(q.key); wrap.insertBefore(q.list.el, chartEl); }
    wrap.append(toolbar(chart, [h('button', { type: 'button', class: 'tool', 'aria-label': 'Show previous day and session levels', 'aria-pressed': 'false', onclick: e => { q.hint = !q.hint; e.currentTarget.classList.toggle('on', q.hint); e.currentTarget.setAttribute('aria-pressed', String(q.hint)); show(); } }, icon('eye', 19), h('span', {}, 'Levels')),
      h('button', { type: 'button', class: 'tool', 'aria-label': 'Show market structure: swings, BOS and CHoCH', 'aria-pressed': 'false', onclick: e => { q.struct = !q.struct; e.currentTarget.classList.toggle('on', q.struct); e.currentTarget.setAttribute('aria-pressed', String(q.struct)); show(); } }, icon('layers', 19), h('span', {}, 'Structure'))]), panel);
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
    const centreT = preserve && chart.bars.length ? chart.idxToT(chart.idx(chart.pw / 2)) : null;
    chart.bars = bars(to); chart.tfSec = q.tf * 60;
    if (reset) chart.resetView(64);
    else if (centreT !== null) { // timeframe switch keeps the same moment centered (H4 -> M30 -> M3)
      const i = chart.tToIdx(centreT);
      chart.offset = i - (chart.bars.length - 1) + (chart.pw / 2) / chart.bw;
      chart.clampView();
    }
    const ov = [];
    if (q.hint) { const t = q.m1[market(q.m1, q.from, q.tick).start].t; for (const l of keyLevels(market(q.m1, q.cur, q.tick))) ov.push({ kind: 'seg', t, price: l.price, label: l.name, color: 'ink', dash: true }); }
    ov.push(...(q.overlay || []), ...(q.marks || []).filter(m => m.at <= to));
    if (q.struct) { const st = E.smc(chart.bars);
      for (const e of st.events.filter(e => e.type !== 'sweep').slice(-4)) ov.push({ kind: 'seg', from: e.from, to: e.k, price: e.price, color: e.dir, label: e.type });
      for (const p of st.swings.slice(-10)) ov.push({ kind: 'mark', i: p.i, pos: p.type === 'H' ? 'above' : 'below', color: 'ink', label: p.label }); }
    chart.overlays = place(chart, ov);
    for (const l of chart.lines) if (l.key === 'entry') l.from = chart.tToIdx(q.m1[q.from].t);
    const b = q.m1[q.cur];
    ctx.replaceChildren(h('strong', {}, `${q.sym}, ${chart.fmtTime.call({ tz: chart.tz, hideDate: true, tfSec: 60 }, b.t + 60, true)}`), q.macro ? ` Assume your macro is ${q.macro === 'long' ? 'bullish' : 'bearish'}.` : q.done ? '' : ' The last candle has just closed.');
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
  function paintDock() {
    if (q.done) return;
    if (!q.pick) {
      chart.placing = false;
      return panel.replaceChildren(
        h('div', { class: 'order' }, h('button', { class: 'btn sell', onclick: () => choose('short') }, 'Sell'), h('button', { class: 'btn', onclick: () => submit('wait') }, 'Wait'), h('button', { class: 'btn buy', onclick: () => choose('long') }, 'Buy')),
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
      q.tp !== null ? h('div', {}, h('p', { class: 'sub' }, 'Confidence in this read (1 guessing, 5 textbook)'),
        h('div', { class: 'chips' }, [1, 2, 3, 4, 5].map(n => h('button', { class: (q.confidence || 3) === n ? 'on' : '', onclick: () => { q.confidence = n; paintDock(); } }, String(n))))) : '',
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
    let ok = null, proc = null, res = null, model = null, shown = null;
    const beTrigger = q.key === 'm15' && pick !== 'wait' ? beTriggerFor(q.m1, q.cur, pick) : null;
    const run = () => simulate(q.m1, q.cur, { side: pick, entry: q.entry, sl: q.sl, tp: q.tp }, { tick: q.tick, breakeven: q.key === 'dtr' && q.be, minute: pt, maxBars: 480, manage: ['dtr', 'm15', 'mslsd'].includes(q.key) ? q.key : null, beTrigger });
    if (free()) {
      if (pick !== 'wait') res = run();
    } else {
      const mk = market(q.m1, q.cur, q.tick), a = analyze(q.key, mk, q.macro);
      const mine = pick === 'wait' ? null : analyzeSide(q.key, mk, pick);
      shown = mine || a.best;
      const anyValid = a.sides.find(s => s.valid);
      if (pick === 'wait') {
        ok = !anyValid && !q.missed; proc = ok ? 100 : 0;
        if (!ok) { mistakes.push('missed'); notes.push(anyValid ? `There was a valid ${anyValid.side === 'long' ? 'buy' : 'sell'} here. All rules were met.` : 'A valid setup printed while you were watching, and it passed.'); }
        else notes.push(shown.failed === 1 ? 'Right. It looked close, but one rule was missing.' : 'Right. Too many rules were missing.');
        model = shown.plan;
      } else {
        const counterMacro = q.key === 'dtr' && q.macro && pick !== q.macro;
        ok = mine.valid && !counterMacro; proc = ok ? 60 : 0;
        if (counterMacro) { mistakes.push('macro'); notes.push(`Counter-macro: your stated macro was ${q.macro === 'long' ? 'bullish' : 'bearish'}. DTR standard trades are macro-aligned; the counter-macro exception is advanced, large-range only, and is not graded as a standard setup.`); }
        const chase = Math.abs(q.entry - q.m1[q.cur].c) > Math.abs(q.entry - q.sl) * .5 && (pick === 'long' ? q.entry > q.m1[q.cur].c : q.entry < q.m1[q.cur].c);
        if (chase) { mistakes.push('entry'); proc = Math.max(0, proc - 10); notes.push('Entry: dragged far past the trigger close. That is chasing, not the planned entry.'); }
        if (!ok) { mine.rules.filter(r => !r.pass).forEach(r => mistakes.push(r.id)); notes.push(anyValid && anyValid.side !== pick ? `The valid trade here was the other side: a ${anyValid.side === 'long' ? 'buy' : 'sell'}.` : anyValid ? '' : 'The rules said wait.'); }
        model = mine.plan;
        if (ok && model) q.setup = playModel(q.key, q.m1, q.cur, pick, model, q.tick, pt);
        const risk = Math.abs(q.entry - q.sl), rr = Math.abs(q.tp - q.entry) / risk, min = SETUPS[q.key].minRR;
        if (model) {
          const need = Math.abs(q.entry - model.sl);
          if (risk < need * .8) { mistakes.push('stop-tight'); notes.push(`Stop: inside the structure. The level that proves you wrong is ${fmt(model.sl)}.`); }
          else if (risk > need * 2) { mistakes.push('stop-wide'); proc += 10; notes.push(`Stop: much wider than needed. ${fmt(model.sl)} would have been enough.`); }
          else { proc += 20; notes.push('Stop: well placed.'); }
        } else proc += 10;
        if (rr >= min - .05) proc += 20; else { mistakes.push('rr-low'); notes.push(`Target: 1:${rr.toFixed(1)} is under the 1:${min} this drill asks for.`); }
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
    state.tradeDrills.push({ id: q.id, key: q.key, pick, ok, proc, r, mistakes, hint: q.hint, confidence: q.confidence || null, at: Date.now() });
    if (state.tradeDrills.length > 1000) state.tradeDrills.shift();
    if (free()) logRep(null, true, 'drill'); else logRep('t-' + q.key, ok);
    q.list?.reveal(shown.rules);
    // a correct setup is always played to its own result, even if your orders ended earlier
    const far = q.setup && (!res || q.setup.end > res.end) ? { ...res, ...(res || {}), end: q.setup.end } : res;
    reveal(far, () => showReview({ pick, ok, proc, res, shown, model, notes: notes.filter(Boolean) }));
  }

  // play the future forward one candle at a time
  function reveal(res, then) {
    chart.setTool('cursor'); chart.manual = null; if (chart.offset < 6 || chart.offset > 20) chart.offset = 8;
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
    const title = res.result === 'breakeven' ? 'Breakeven' : res.r > 0 ? 'You won' : res.r < 0 ? 'You lost' : 'Flat';
    const how = { target: 'Target hit', stop: 'Stop hit', breakeven: 'Stopped at entry', time: 'Still open at the cut-off, closed there' }[res.result];
    return { title, cls: res.r > 0 ? 'up' : res.r < 0 ? 'down' : '', big: r2(res.r), small: `${how}. ${money(usd)} on ${size} ${spec.code}, before fees.` };
  }

  function showReview({ pick, ok, proc, res, shown, model, notes }) {
    wrap.classList.add('reviewing');
    let o = outcome(res, pick);
    // right setup, but your own stop, target or entry missed out: show both, clearly labeled
    if (ok && q.setup && pick !== 'wait' && !(res && res.r > 0)) {
      notes.unshift(`Your own orders: ${res && res.result !== 'unfilled' ? r2(res.r) : 'never filled'}. The setup was right; fix the order placement. Tap "Show the model trade" to compare.`);
      o = { title: 'Setup won · your orders did not', cls: 'up', big: r2(q.setup.r), small: 'Result of the model entry, stop and target.' };
    }
    let hypothetical = '';
    if (!free() && pick === 'wait' && model) {
      const h2 = playModel(q.key, q.m1, q.from, shown.side, model, q.tick, pt);
      hypothetical = `${shown.valid ? 'The rule-based trade' : `The tempting ${shown.side === 'long' ? 'buy' : 'sell'}`} would have made ${r2(h2.r)}.`;
    }
    const banner = h('div', { class: `banner ${o.cls}` }, h('span', {}, o.title), h('strong', {}, o.big), h('small', {}, o.small));
    let rules = '';
    if (!free()) {
      rules = h('ul', { class: 'rules' }, shown.rules.map(x => h('li', { class: x.pass ? 'ok' : 'no' }, h('button', { onclick: e => {
        [...rules.querySelectorAll('button')].forEach(b => b.classList.remove('on')); e.currentTarget.classList.add('on');
        q.overlay = x.ov; show(false, q.shownTo);
        if (!x.ov.length) toast('This rule is about time or risk, nothing to draw');
      } }, icon(x.pass ? 'check' : 'x', 16), h('span', {}, x.label, x.detail ? h('small', {}, x.detail) : '')))));
      q.overlay = shown.rules.flatMap(x => x.ov).filter((v, i, a) => v.kind !== 'focus' && a.findIndex(p => p.kind === v.kind && p.label === v.label) === i);
      show(false, q.shownTo);
    }
    const selfTags = !free() && pick !== 'wait' ? h('div', { class: 'reflect' }, h('p', { class: 'sub' }, 'Tag what actually happened. Honest tags build your review queue.'),
      h('div', { class: 'chips' }, ['Chased it', 'Counter-macro', 'Entered early', 'Oversized stop', 'Should have waited', 'Followed the plan'].map(t => h('button', { onclick: e => { const rec = state.tradeDrills[state.tradeDrills.length - 1]; rec.tags ||= []; const i = rec.tags.indexOf(t); i < 0 ? rec.tags.push(t) : rec.tags.splice(i, 1); e.currentTarget.classList.toggle('on'); save(); } }, t)))) : '';
    const reflect = free() && pick !== 'wait' ? h('div', { class: 'reflect' }, h('p', { class: 'sub' }, 'Why did you take it? Tagging it builds your own record of what works.'),
      h('div', { class: 'chips' }, ['With the trend', 'At a zone', 'After a sweep', 'Break of structure', 'Range edge', 'Gut feel', 'Chased it'].map(t => h('button', { onclick: e => { const rec = state.tradeDrills[state.tradeDrills.length - 1]; rec.tags ||= []; const i = rec.tags.indexOf(t); i < 0 ? rec.tags.push(t) : rec.tags.splice(i, 1); e.currentTarget.classList.toggle('on'); save(); } }, t))), tagRecord()) : '';
    panel.replaceChildren(banner,
      ...(free() ? [] : [h('div', { class: `verdict ${ok ? 'good' : 'bad'}` }, h('div', {}, h('span', {}, 'Your read'), h('strong', {}, ok ? 'Correct' : 'Not this one'), h('small', {}, `Process score ${proc}`)))]),
      h('div', { class: 'order sticky' },
        h('button', { class: 'btn', onclick: () => { const to = Math.min(q.m1.length - 1, q.shownTo + q.tf * 20); if (to === q.shownTo) return toast('No more data on this chart'); q.shownTo = to; show(false, to); } }, 'More candles'),
        onBack ? h('button', { class: 'btn primary grow', onclick: onBack }, 'Back to the drill') : h('button', { class: 'btn primary grow', onclick: () => { q = null; next(); } }, 'Next chart')),
      h('div', { class: 'review' }, ...notes.map(n => h('p', {}, n)), hypothetical ? h('p', {}, hypothetical) : '', reflect, selfTags,
        ...(free() ? [] : [h('h3', {}, pick === 'wait' ? `Rules for the ${shown.side === 'long' ? 'buy' : 'sell'} side` : `Rules for your ${shown.side === 'long' ? 'buy' : 'sell'}`),
          h('p', { class: 'sub' }, 'Tap a rule to see it on the chart.'), rules,
          model ? h('button', { class: 'btn wide', onclick: e => {
            chart.lines = [...chart.lines.filter(l => !l.model), { price: model.entry, color: '#8c7a4f', label: 'Model entry', dash: true, model: true, fit: true }, { price: model.sl, color: '#d4586a', label: 'Model stop', dash: true, model: true, fit: true }, { price: model.tp, color: '#23a07c', label: 'Model target', dash: true, model: true, fit: true }];
            chart.draw(); e.currentTarget.replaceWith(h('p', { class: 'note' }, model.why));
          } }, 'Show the model trade') : '',
          h('a', { class: 'btn wide', href: `#/learn/concept/${TIPS[q.key]}` }, shown.rules.some(x => !x.pass) ? 'Study this setup' : 'Review the concept')])));
    panel.scrollTop = 0;
  }
  function tagRecord() {
    const by = {};
    for (const x of state.tradeDrills) if (x.r !== null) for (const t of x.tags || []) { const v = by[t] || (by[t] = { n: 0, r: 0 }); v.n++; v.r += x.r; }
    const rows = Object.entries(by).filter(([, v]) => v.n >= 3).sort((a, b) => b[1].r / b[1].n - a[1].r / a[1].n);
    return rows.length ? h('p', { class: 'sub' }, `Your average by reason: ${rows.map(([t, v]) => `${t} ${r2(v.r / v.n)} (${v.n})`).join(', ')}.`) : '';
  }

  next();
  return () => { dead = true; clearInterval(timer); chart?.destroy(); };
}
