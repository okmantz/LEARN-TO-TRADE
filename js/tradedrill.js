// Trade drills: a real moment from the data. Mark it up, choose buy, sell or wait, set the stop and
// target, then watch what happened. Decisions are graded on the rules, separately from the result.
import { h, $, icon, state, save, sheet, toast, seg, logRep, head, row } from './ui.js';
import * as D from './data.js';
import * as E from './engine.js';
import { Chart } from './chart.js';
import { toolbar, place } from './tools.js';
import { SETUPS, market, analyze, analyzeSide, keyLevels, pt } from './setups.js';
import { simulate } from './outcome.js';

let bankPromise;
export const loadBank = () => (bankPromise ||= fetch('data/scenarios.json').then(r => { if (!r.ok) throw new Error('Drill bank not found'); return r.json(); }).catch(e => { bankPromise = null; throw e; }));
const rnd = n => Math.floor(Math.random() * n);
const sym$ = s => D.SYMBOLS[s];
const r2 = x => `${x > 0 ? '+' : ''}${x.toFixed(2)}R`;
export const TIPS = { orb: 'orb', mslsd: 'ob', m15: 'choch', dtr: 'midpoint', sweep: 'sweep', fvg: 'fvg', ob: 'ob' };

export function stats(key) {
  const a = state.tradeDrills.filter(x => !key || x.key === key);
  const trades = a.filter(x => x.r !== null), waits = a.filter(x => x.pick === 'wait');
  const pct = (n, d) => d ? Math.round(n / d * 100) : null;
  return { n: a.length, read: pct(a.filter(x => x.ok).length, a.length), trades: trades.length, avgR: trades.length ? trades.reduce((s, x) => s + x.r, 0) / trades.length : null,
    win: pct(trades.filter(x => x.r > 0).length, trades.length), wait: pct(waits.filter(x => x.ok).length, waits.length), proc: a.length ? Math.round(a.reduce((s, x) => s + x.proc, 0) / a.length) : null };
}
const MISTAKES = { trend: 'Trading against the trend', zone: 'No valid zone', sweep: 'No liquidity sweep yet', choch: 'Entering before the CHoCH', trigger: 'Entering before the trigger', poi: 'No point of interest', window: 'Outside the time window', asia: 'Trading the Asian session', room: 'Not enough room to target', range: 'Trading before the range is set', break: 'No fresh close outside the range', chase: 'Chasing', time: 'Too late in the day', h4: 'H4 not delivering', mid: 'Not at an M30 midpoint', disp: 'No displacement', retrace: 'No 0.50 rejection close', valid: 'Setup already invalid', level: 'No clear level swept', back: 'Level broke, not swept', body: 'No rejection candle', htf: 'Fighting the 1H trend', react: 'No reaction close', 'stop-tight': 'Stop inside the structure', 'stop-wide': 'Stop far too wide', 'rr-low': 'Reward too small for the risk', missed: 'Missing a valid setup' };
export function topMistakes(n = 3) {
  const count = {};
  for (const x of state.tradeDrills.slice(-100)) for (const m of x.mistakes) count[m] = (count[m] || 0) + 1;
  return Object.entries(count).sort((a, b) => b[1] - a[1]).slice(0, n).map(([id, c]) => ({ id, label: MISTAKES[id] || id, count: c }));
}

export function tradeHub(root) {
  const cfg = { guided: state.settings.guided ?? true };
  const list = h('div', { class: 'list' }, [['mix', 'Mixed', 'All setups, shuffled'], ...Object.entries(SETUPS).map(([k, s]) => [k, s.name, null])].map(([k, name, sub]) => {
    const s = k === 'mix' ? stats() : stats(k);
    return row(`#/practice/trade/${k}`, name, sub || `${s.n ? `${s.read}% correct reads over ${s.n}` : 'Not practised yet'}`);
  }));
  const s = stats(), miss = topMistakes();
  root.append(head('Trade drills', 'A real chart stopped at a real moment. Buy, sell or wait.', '#/practice'),
    s.n ? h('div', { class: 'ledger' }, ledger('Correct reads', `${s.read}%`), ledger('Average result', s.avgR === null ? 'none yet' : r2(s.avgR)), ledger('Good waits', s.wait === null ? 'none yet' : `${s.wait}%`)) : '',
    miss.length ? h('div', { class: 'callout' }, h('strong', {}, 'Work on this'), h('p', {}, miss.map(m => `${m.label} (${m.count})`).join(', '))) : '',
    h('h2', { class: 'section' }, 'Choose a setup'), list,
    h('h2', { class: 'section' }, 'Mode'), seg([[true, 'Checklist first'], [false, 'On my own']], cfg.guided, v => { state.settings.guided = v; save(); }),
    h('p', { class: 'sub' }, 'Checklist first asks you to tick what you can see before the order goes in. Use it until you stop missing rules.'),
    h('h2', { class: 'section' }, 'How grading works'),
    h('p', { class: 'sub' }, 'About a third of the moments are valid longs, a third valid shorts and a third near-misses where the right answer is wait. Your read is scored against the written rules. The result in R is what the market did next. A correct read can lose and a bad one can win, so judge yourself on the read.'),
    h('p', { class: 'sub' }, 'These moments were chosen to be evenly split for practice. Real sessions contain far more waiting, and drill results say nothing about what a strategy would earn.'));
}
const ledger = (k, v) => h('div', {}, h('span', {}, k), h('strong', {}, v));

export function tradeRun(root, key) {
  let chart = null, timer = null, dead = false, q = null, count = 0, score = { ok: 0, r: 0 };
  const wrap = h('div', { class: 'run' });
  root.append(wrap);

  async function next() {
    clearInterval(timer); chart?.destroy(); chart = null; count++;
    wrap.classList.remove('reviewing');
    wrap.replaceChildren(h('div', { class: 'loading' }, 'Loading a real chart'));
    try {
      const bank = await loadBank();
      const k = key === 'mix' || !SETUPS[key] ? Object.keys(SETUPS)[rnd(7)] : key;
      const seen = new Set(state.tradeDrills.map(x => x.id));
      const classes = ['long', 'short', 'wait'].filter(c => bank[k][c].length);
      const cls = bank[k][classes[rnd(classes.length)]];
      const fresh = cls.filter(x => !seen.has(`${k}|${x[0]}|${x[2]}`));
      const [sym, day, t, macro] = (fresh.length ? fresh : cls)[rnd(fresh.length || cls.length)];
      const m1 = await D.loadWindow(sym, day, 1);
      const cur = m1.findIndex(b => b.t === t);
      if (cur < 0) throw new Error('That moment is missing from the data');
      if (dead) return;
      q = { key: k, id: `${k}|${sym}|${t}`, sym, day, macro: macro || null, m1, cur, from: cur, tick: sym$(sym).tick, tf: SETUPS[k].tf, pick: null, entry: null, sl: null, tp: null, be: k === 'dtr', drawings: [], hint: false, missed: false, waited: 0, done: false };
      build();
    } catch (e) { if (!dead) wrap.replaceChildren(h('div', { class: 'loading' }, e.message, h('button', { class: 'btn', onclick: next }, 'Try again'), h('a', { class: 'btn', href: '#/practice/trade' }, 'Back'))); }
  }

  const bars = (to = q.cur) => D.aggregate(q.m1, q.tf, Math.max(0, to - Math.max(3000, q.tf * 500)), to + 1);
  const dec = () => (q.sym === 'GC' ? 1 : 2);
  const fmt = v => v.toFixed(dec());
  let tfRow, dock, review, ctx, chartEl;

  function build() {
    const cfg = SETUPS[q.key];
    chartEl = h('div', { class: 'chart' }); dock = h('div', { class: 'dock' }); review = h('div', { class: 'review' });
    tfRow = h('div', { class: 'tfs' }, cfg.tfs.map(v => h('button', { class: v === q.tf ? 'on' : '', onclick: e => { q.tf = v; [...tfRow.children].forEach(b => b.classList.remove('on')); e.currentTarget.classList.add('on'); show(true); } }, D.TFS.find(x => x[0] === v)[1])));
    ctx = h('p', { class: 'context' });
    wrap.replaceChildren(h('header', { class: 'subhead' }, h('a', { class: 'iconbtn', href: '#/practice/trade', 'aria-label': 'Back' }, icon('back')),
      h('div', { class: 'grow' }, h('div', { class: 'title' }, `${cfg.short} drill ${count}`), h('div', { class: 'sub' }, `${score.ok} of ${count - 1} read correctly`)),
      h('button', { class: 'btn small', onclick: rulesSheet }, 'Rules')), ctx, tfRow, chartEl);
    chart = new Chart(chartEl, { decimals: dec(), tz: state.settings.tz, hideDate: true, drawings: q.drawings });
    wrap.append(toolbar(chart, [h('button', { class: 'iconbtn', 'aria-label': 'Show key levels', title: 'Show previous day and session levels', onclick: e => { q.hint = !q.hint; e.currentTarget.classList.toggle('on', q.hint); show(); } }, icon('eye'))]), dock, review);
    chart.onTap = ({ price }) => {
      if (q.done) return;
      const p = E.roundTick(price, q.tick), long = q.pick === 'long';
      if (q.pick && q.sl === null) { if (long ? p >= q.entry : p <= q.entry) return toast(`A stop for a ${long ? 'buy' : 'sell'} goes ${long ? 'below' : 'above'} the entry`); q.sl = p; }
      else if (q.pick && q.tp === null) { if (long ? p <= q.entry : p >= q.entry) return toast(`A target for a ${long ? 'buy' : 'sell'} goes ${long ? 'above' : 'below'} the entry`); q.tp = p; }
      else return;
      lines(); paintDock();
    };
    chart.onLineDrag = (l, done) => {
      if (q.done) return;
      l.price = E.roundTick(l.price, q.tick); q[l.key] = l.price;
      if (done) paintDock();
    };
    show(true); paintDock();
  }
  function show(reset, to = q.cur) {
    chart.bars = bars(to); chart.tfSec = q.tf * 60;
    if (reset) { chart.offset = 8; chart.yShift = 0; chart.yZoom = 1; chart.bw = Math.max(4, Math.min(12, (chart.pw || 300) / 70)); }
    const ov = [];
    if (q.hint) { const t = q.m1[market(q.m1, q.from, q.tick).start].t; for (const l of keyLevels(market(q.m1, q.cur, q.tick))) ov.push({ kind: 'seg', t, price: l.price, label: l.name, color: 'ink', dash: true }); }
    ov.push(...(q.overlay || []));
    chart.overlays = place(chart, ov);
    const b = q.m1[q.cur];
    ctx.replaceChildren(h('strong', {}, `${q.sym}, ${chart.fmtTime.call({ tz: chart.tz, hideDate: true, tfSec: 60 }, b.t + 60, true)}`), q.macro ? ` Assume your macro is ${q.macro === 'long' ? 'bullish' : 'bearish'}.` : ' The last candle has just closed.');
    chart.draw();
  }
  function lines() {
    const out = [];
    if (q.pick && q.entry !== null) {
      out.push({ price: q.entry, key: 'entry', color: '#6b7a99', label: q.done ? 'Entry' : 'Entry, drag for limit', drag: !q.done, fit: true });
      if (q.sl !== null) out.push({ price: q.sl, key: 'sl', color: '#d4586a', label: 'Stop', drag: !q.done, fit: true });
      if (q.tp !== null) out.push({ price: q.tp, key: 'tp', color: '#23a07c', label: 'Target', drag: !q.done, fit: true });
    }
    chart.lines = out; chart.draw();
  }
  function choose(side) {
    q.pick = side; q.entry = q.m1[q.cur].c; q.sl = null; q.tp = null; chart.setTool('cursor'); lines(); paintDock();
  }
  function paintDock() {
    if (q.done) return;
    if (!q.pick) return dock.replaceChildren(
      h('div', { class: 'order' }, h('button', { class: 'btn sell', onclick: () => choose('short') }, 'Sell'), h('button', { class: 'btn', onclick: () => submit('wait') }, 'Wait'), h('button', { class: 'btn buy', onclick: () => choose('long') }, 'Buy')),
      h('button', { class: 'btn quiet', onclick: advance }, icon('step', 16), 'Not sure yet, show one more candle'));
    const long = q.pick === 'long', risk = q.sl === null ? null : Math.abs(q.entry - q.sl), spec = sym$(q.sym).micro;
    const max = state.settings.account * state.settings.riskPct / 100;
    const step = q.sl === null ? 'Tap the chart where your stop goes.' : q.tp === null ? 'Now tap your target.' : 'Drag any line to adjust it.';
    const ready = q.sl !== null && q.tp !== null && (long ? q.sl < q.entry && q.tp > q.entry : q.sl > q.entry && q.tp < q.entry);
    dock.replaceChildren(
      h('p', { class: 'step' }, step),
      risk ? h('div', { class: 'ledger' }, ledger('Risk', `${fmt(risk)} pts`), ledger('Reward to risk', q.tp === null ? '...' : `1:${(Math.abs(q.tp - q.entry) / risk).toFixed(1)}`), ledger(`${spec.code} size`, `${Math.floor(max / (risk * spec.point))} max`)) : '',
      q.tp !== null ? h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: q.be, onchange: e => (q.be = e.target.checked) }), h('span', {}, 'Move stop to entry when price is halfway to target')) : '',
      h('div', { class: 'order' }, h('button', { class: 'btn', onclick: () => { q.pick = null; q.sl = q.tp = q.entry = null; lines(); paintDock(); } }, 'Cancel'),
        h('button', { class: `btn grow ${long ? 'buy' : 'sell'}`, disabled: !ready, onclick: () => submit(q.pick) }, `Place ${long ? 'buy' : 'sell'}`)));
  }
  function advance() {
    if (q.waited >= 40) return toast('That is enough watching. Make the call.');
    if (analyze(q.key, market(q.m1, q.cur, q.tick), q.macro).sides.some(s => s.valid)) q.missed = true;
    let c = q.cur; do c++; while (c < q.m1.length - 1 && D.etMin(q.m1[c].t) % SETUPS[q.key].tf !== SETUPS[q.key].tf - 1);
    q.cur = c; q.waited++;
    if (q.pick) { q.entry = q.m1[c].c; lines(); }
    show();
  }
  function rulesSheet() {
    const a = analyzeSide(q.key, market(q.m1, q.cur, q.tick), q.pick || q.macro || 'long');
    sheet(`${SETUPS[q.key].name} rules`, h('div', {}, h('p', { class: 'sub' }, q.pick || q.macro ? 'Every line must be true before you enter.' : 'Written for a buy. Mirror them for a sell. Every line must be true.'), h('ul', { class: 'plain' }, a.rules.map(r => h('li', {}, r.label)))));
  }
  function submit(pick) {
    if (pick !== 'wait' && state.settings.guided !== false) {
      const a = analyzeSide(q.key, market(q.m1, q.cur, q.tick), pick);
      const ticks = a.rules.map(() => false);
      const close = sheet('Before you send it', h('div', {}, h('p', { class: 'sub' }, 'Tick only what you can see on the chart.'),
        a.rules.map((r, i) => h('label', { class: 'check' }, h('input', { type: 'checkbox', onchange: e => (ticks[i] = e.target.checked) }), h('span', {}, r.label))),
        h('button', { class: `btn wide ${pick === 'long' ? 'buy' : 'sell'}`, onclick: () => { close(); grade(pick, ticks); } }, 'Send order'),
        h('button', { class: 'btn wide', onclick: () => close() }, 'Back to the chart')));
      return;
    }
    grade(pick);
  }

  function grade(pick, ticks) {
    q.pick = pick === 'wait' ? null : pick; q.done = true;
    const mk = market(q.m1, q.cur, q.tick), a = analyze(q.key, mk, q.macro);
    const mine = pick === 'wait' ? null : analyzeSide(q.key, mk, pick);
    const shown = mine || a.best, notes = [], mistakes = [];
    let ok, proc, res = null, model = null;
    const anyValid = a.sides.find(s => s.valid);
    if (pick === 'wait') {
      ok = !anyValid && !q.missed; proc = ok ? 100 : 0;
      if (!ok) { mistakes.push('missed'); notes.push(anyValid ? `There was a valid ${anyValid.side === 'long' ? 'buy' : 'sell'} here. All rules were met.` : 'A valid setup printed while you were watching, and it passed.'); }
      else notes.push(shown.failed === 1 ? 'Right. It looked close, but one rule was missing.' : 'Right. Too many rules were missing.');
      model = shown.plan;
    } else {
      ok = mine.valid; proc = ok ? 60 : 0;
      if (!ok) { mine.rules.filter(r => !r.pass).forEach(r => mistakes.push(r.id)); notes.push(anyValid && anyValid.side !== pick ? `The valid trade here was the other side: a ${anyValid.side === 'long' ? 'buy' : 'sell'}.` : anyValid ? '' : 'The rules said wait.'); }
      model = mine.plan;
      const risk = Math.abs(q.entry - q.sl), rr = Math.abs(q.tp - q.entry) / risk, min = SETUPS[q.key].minRR;
      if (model) {
        const need = Math.abs(q.entry - model.sl);
        if (risk < need * .8) { mistakes.push('stop-tight'); notes.push(`Stop: inside the structure. The level that proves you wrong is ${fmt(model.sl)}, ${fmt(need - risk)} points further.`); }
        else if (risk > need * 2) { mistakes.push('stop-wide'); proc += 10; notes.push(`Stop: much wider than needed. ${fmt(model.sl)} would have been enough.`); }
        else { proc += 20; notes.push('Stop: well placed.'); }
      } else proc += 10;
      if (rr >= min - .05) proc += 20; else { mistakes.push('rr-low'); notes.push(`Target: 1:${rr.toFixed(1)} is under the 1:${min} this setup asks for.`); }
      res = simulate(q.m1, q.cur, { side: pick, entry: q.entry, sl: q.sl, tp: q.tp }, { tick: q.tick, breakeven: q.be, minute: pt, maxBars: 480 });
      if (res.result === 'stop') { const later = q.m1.slice(res.end, res.end + 180).some(b => pick === 'long' ? b.h >= q.tp : b.l <= q.tp); if (later) notes.push('Price stopped you out and then reached your target. Compare your stop with the structure.'); }
      if (res.result === 'stop' && res.mfe >= 1) notes.push(`Price went ${res.mfe.toFixed(1)}R your way before coming back.`);
    }
    if (ticks) {
      const wrong = mine.rules.filter((r, i) => ticks[i] !== r.pass);
      if (wrong.length) notes.push(`Checklist: you misread ${wrong.length} of ${mine.rules.length}. Check ${wrong.map(r => `"${r.label}"`).join(' and ')}.`);
      else notes.push('Checklist: you read every rule correctly.');
    }
    const r = res && res.result !== 'unfilled' ? res.r : null;
    if (ok) score.ok++;
    state.tradeDrills.push({ id: q.id, key: q.key, pick, ok, proc, r, mistakes, hint: q.hint, at: Date.now() });
    if (state.tradeDrills.length > 1000) state.tradeDrills.shift();
    logRep('t-' + q.key, ok);
    reveal(res, () => showReview({ pick, ok, proc, res, shown, model, notes: notes.filter(Boolean) }));
  }

  // play the future forward in the entry timeframe
  function reveal(res, then) {
    q.tf = SETUPS[q.key].tf; [...tfRow.children].forEach(b => b.classList.toggle('on', b.textContent === D.TFS.find(x => x[0] === q.tf)[1]));
    chart.setTool('cursor');
    const from = q.cur, stopAt = Math.min(q.m1.length - 1, res ? Math.max(res.end + q.tf * 6, from + q.tf * 12) : from + q.tf * 30);
    const step = Math.max(q.tf, Math.ceil((stopAt - from) / 36));
    let c = from;
    const finish = () => { clearInterval(timer); timer = null; q.shownTo = stopAt; show(false, stopAt); lines(); then(); };
    dock.replaceChildren(h('button', { class: 'btn wide', onclick: finish }, 'Skip to result'));
    lines(); show(true, from);
    timer = setInterval(() => { c = Math.min(stopAt, c + step); show(false, c); if (c >= stopAt) finish(); }, 90);
  }

  function showReview({ pick, ok, proc, res, shown, model, notes }) {
    wrap.classList.add('reviewing'); dock.replaceChildren();
    const outcome = !res ? 'No trade' : res.result === 'unfilled' ? 'Order never filled' : r2(res.r);
    const how = !res ? 'You stayed flat' : ({ target: 'Target hit', stop: 'Stopped out', breakeven: 'Stopped at entry', time: 'Closed on time', unfilled: 'Price did not reach your entry' })[res.result];
    let hypothetical = '';
    if (pick === 'wait' && model) {
      const h2 = simulate(q.m1, q.cur, { side: shown.side, entry: model.entry, sl: model.sl, tp: model.tp }, { tick: q.tick, breakeven: q.key === 'dtr', minute: pt, maxBars: 480 });
      hypothetical = `${shown.valid ? 'The rule-based trade' : `The tempting ${shown.side === 'long' ? 'buy' : 'sell'}`} would have made ${r2(h2.r)}.${!shown.valid && h2.r > 0 ? ' It won anyway, which does not make it a setup.' : ''}${shown.valid && h2.r < 0 ? ' It lost, and it was still the right trade to take.' : ''}`;
    }
    const rules = h('ul', { class: 'rules' }, shown.rules.map(x => h('li', { class: x.pass ? 'ok' : 'no' }, h('button', { onclick: e => {
      [...rules.querySelectorAll('button')].forEach(b => b.classList.remove('on')); e.currentTarget.classList.add('on');
      q.overlay = x.ov; show(false, q.shownTo);
      if (!x.ov.length) toast('This rule is about time or risk, nothing to draw');
      chartEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } }, icon(x.pass ? 'check' : 'x', 16), h('span', {}, x.label, x.detail ? h('small', {}, x.detail) : '')))));
    const failed = shown.rules.find(x => !x.pass);
    q.overlay = shown.rules.flatMap(x => x.ov).filter((o, i, a) => o.kind !== 'focus' && a.findIndex(p => p.kind === o.kind && p.label === o.label) === i);
    show(false, q.shownTo);
    review.replaceChildren(
      h('div', { class: `verdict ${ok ? 'good' : 'bad'}` },
        h('div', {}, h('span', {}, 'Your read'), h('strong', {}, ok ? 'Correct' : 'Not this one'), h('small', {}, `Process score ${proc}`)),
        h('div', {}, h('span', {}, 'What happened'), h('strong', { class: res && res.r > 0 ? 'up' : res && res.r < 0 ? 'down' : '' }, outcome), h('small', {}, how))),
      ...notes.map(n => h('p', {}, n)), hypothetical ? h('p', {}, hypothetical) : '',
      h('h3', {}, pick === 'wait' ? `Rules for the ${shown.side === 'long' ? 'buy' : 'sell'} side` : `Rules for your ${shown.side === 'long' ? 'buy' : 'sell'}`),
      h('p', { class: 'sub' }, 'Tap a rule to see it on the chart.'), rules,
      model && !q.showModel ? h('button', { class: 'btn wide', onclick: e => {
        chart.lines = [...chart.lines.filter(l => !l.model), { price: model.entry, color: '#8c7a4f', label: 'Model entry', dash: true, model: true, fit: true }, { price: model.sl, color: '#d4586a', label: 'Model stop', dash: true, model: true, fit: true }, { price: model.tp, color: '#23a07c', label: 'Model target', dash: true, model: true, fit: true }];
        chart.draw(); e.currentTarget.replaceWith(h('p', { class: 'note' }, model.why)); chartEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      } }, 'Show the model trade') : '',
      h('a', { class: 'btn wide', href: `#/learn/concept/${TIPS[q.key]}` }, failed ? 'Study this setup' : 'Review the concept'),
      h('button', { class: 'btn primary wide', onclick: () => { q = null; next(); window.scrollTo(0, 0); } }, 'Next chart'));
    review.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  next();
  return () => { dead = true; clearInterval(timer); chart?.destroy(); };
}
