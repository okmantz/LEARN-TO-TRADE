// Interactive lesson tools: valid-or-not cases, graded "find it on a real chart", and
// "run the checklist yourself" for a whole strategy.
import { h, icon, state, save, toast, logRep, today } from './ui.js';
import * as D from './data.js';
import * as E from './engine.js';
import { Chart } from './chart.js';
import { toolbar, place, expander } from './tools.js';
import { CASES } from './cases.js';
import { SETUPS, market, analyze } from './setups.js';
import { loadBank } from './tradedrill.js';
import { playModel } from './outcome.js';
import { checklistPanel } from './checklist.js';
import { pt } from './setups.js';
import { COACH } from './coach.js';
import { noteDecision } from './metrics.js';

const rnd = n => Math.floor(Math.random() * n);
const tfName = v => D.TFS.find(x => x[0] === v)[1];

// A chart that sits inside a scrolling page: swipe up and down to scroll, pick a tool to draw.
function lessonChart(opts = {}) {
  const chartEl = h('div', { class: 'chart example' }), tools = h('div'), box = h('div', { class: 'lesson-chart' }, chartEl, tools);
  let chart = null, leave = () => {};
  return {
    box, chartEl,
    get chart() { return chart; },
    make(extra = {}) {
      this.destroy(); chartEl.replaceChildren();
      chart = new Chart(chartEl, { tz: state.settings.tz, scrollPage: true, ...opts, ...extra });
      tools.replaceChildren(toolbar(chart)); leave = expander(box, chart);
      return chart;
    },
    loading(text = 'Loading chart') { this.destroy(); tools.replaceChildren(); chartEl.replaceChildren(h('div', { class: 'loading' }, text)); },
    destroy() { leave(); chart?.destroy(); chart = null; },
  };
}

// ---- hand-built cases ----
export function casesView(id) {
  const list = CASES[id]; if (!list) return null;
  let n = 0, right = 0, chart = null;
  const chartEl = h('div', { class: 'chart case-chart' }), head = h('p', { class: 'sub' }), q = h('p', { class: 'ask' }), answers = h('div', { class: 'actions' }), out = h('div', { 'aria-live': 'polite' });
  function show() {
    const x = list[n];
    const bars = x.candles.map(([o, hi, l, c], i) => ({ t: 1700000000 + i * 900, o, h: hi, l, c }));
    head.textContent = `Case ${n + 1} of ${list.length}`; q.textContent = x.q; out.replaceChildren();
    chart?.destroy();
    chart = new Chart(chartEl, { static: true, axisTime: false, decimals: 0 });
    const fit = () => { chart.bars = bars; chart.bw = Math.min(40, chart.pw / (bars.length + 1.5)); chart.offset = (chart.pw / chart.bw - bars.length) / 2 + .5; chart.draw(); };
    chart.onResize = fit; chart.pad = .16; fit();
    answers.className = `actions ${x.options.length > 2 ? 'stack' : ''}`;
    answers.replaceChildren(...x.options.map(o => h('button', { class: 'btn choice grow', onclick: e => {
      if (out.children.length) return;
      const ok = o === x.answer; if (ok) right++;
      e.currentTarget.classList.add(ok ? 'good' : 'bad');
      if (!ok) [...answers.children].find(b => b.textContent === x.answer)?.classList.add('good');
      chart.overlays = x.ov; chart.draw();
      out.replaceChildren(h('div', { class: `feedback ${ok ? 'good' : 'bad'}` }, h('strong', {}, ok ? 'Correct' : `No. The answer is: ${x.answer}`), h('p', {}, x.why)),
        h('button', { class: 'btn wide', onclick: () => { n = (n + 1) % list.length; if (!n) right = 0; show(); } }, n === list.length - 1 ? `${right} of ${list.length} right. Start again` : 'Next case'));
    } }, o)));
  }
  const node = h('div', {}, head, q, chartEl, answers, out);
  queueMicrotask(show);
  return { el: node, destroy() { chart?.destroy(); } };
}

// ---- graded identification on real charts ----
const boxOv = (from, to, z, color, label) => ({ kind: 'box', from, to, bot: z.bot, top: z.top, color, label });
const eventTask = (type, name) => ({
  mode: 'tap', ask: `Tap every candle that printed a ${name}.`,
  build(bars, hist, a) {
    const all = E.smc(hist).events.filter(e => e.type === type && e.k >= a && e.k < a + bars.length).map(e => ({ ...e, k: e.k - a, from: Math.max(0, e.from - a) }));
    const t = all.filter(e => e.k > 14); if (!t.length || t.length > 4) return null;
    return { targets: t.map(e => ({ i: e.k, ov: [{ kind: 'seg', from: e.from, to: e.k, price: e.price, color: type === 'sweep' ? 'accent' : e.dir, label: type === 'sweep' ? 'Swept' : type, dash: type === 'sweep' }] })), neutral: all.filter(e => e.k <= 14).map(e => e.k) };
  },
  explain: type === 'sweep' ? 'A sweep trades beyond a confirmed swing and closes back on the original side.' : type === 'BOS' ? 'A break of structure is the first close beyond a confirmed swing, in the direction structure was already going. A swing needs a three candle pullback.' : 'A change of character is the first close beyond a confirmed swing against the direction structure was going. A swing needs a three candle pullback.',
});
const swingsIn = (hist, a, len) => E.smc(hist).swings.filter(p => p.i >= a && p.i < a + len && p.at < a + len).map(p => ({ ...p, i: p.i - a }));
const TASKS = {
  swings: () => { const type = rnd(2) ? 'H' : 'L', word = type === 'H' ? 'high' : 'low'; return {
    mode: 'tap', n: 44, ask: `Tap every confirmed swing ${word}.`,
    build(bars, hist, a) { const p = swingsIn(hist, a, bars.length).filter(x => x.type === type); return p.length < 3 || p.length > 8 ? null : { targets: p.map(x => ({ i: x.i, ov: [{ kind: 'mark', i: x.i, pos: type === 'H' ? 'above' : 'below', color: 'ink', label: x.label }] })), neutral: [] }; },
    explain: `A swing ${word} is confirmed once three candles in a row fail to go ${type === 'H' ? 'above' : 'below'} it.` }; },
  trend: () => ({
    mode: 'choice', n: 70, ask: 'Which way is market structure pointing?', options: [['up', 'Bullish'], ['down', 'Bearish']],
    build(bars, hist, a) { const sw = swingsIn(hist, a, bars.length), ev = E.smc(hist).events.filter(e => e.k < a + bars.length && e.type !== 'sweep').pop();
      if (!ev || ev.from < a || sw.length < 4) return null; return { answer: ev.dir, ov: [...sw.map(s => ({ kind: 'mark', i: s.i, pos: s.type === 'H' ? 'above' : 'below', color: 'ink', label: s.label })), { kind: 'seg', from: ev.from - a, to: ev.k - a, price: ev.price, color: ev.dir, label: ev.type }] }; },
    explain: 'The direction of the last close through a confirmed swing sets the bias. Above a swing high is bullish, below a swing low is bearish.' }),
  BOS: () => eventTask('BOS', 'break of structure'),
  CHoCH: () => eventTask('CHoCH', 'change of character'),
  sweep: () => eventTask('sweep', 'liquidity sweep'),
  liquidity: () => ({
    mode: 'line', n: 48, ask: 'Draw a horizontal line at every set of equal highs or equal lows that has not been taken.',
    build(bars) { const lv = E.equalLevels(bars).filter(x => !x.taken); if (!lv.length || lv.length > 3) return null; const a = E.atr(bars); return { tol: a[a.length - 1] * .25, targets: lv.map(x => ({ price: x.price, ov: [{ kind: 'seg', from: x.idx[0], price: x.price, color: 'accent', label: x.type === 'H' ? 'Equal highs' : 'Equal lows', dash: true }] })), neutral: E.equalLevels(bars).filter(x => x.taken).map(x => x.price) }; },
    explain: 'Two or more swings at nearly the same price with nothing trading beyond them since.' }),
  fvg: () => ({
    mode: 'box', n: 36, ask: 'Draw a box over every clear fair value gap.',
    build(bars) { const all = E.fvgs(bars), big = all.filter(g => g.size >= .35), as = g => ({ from: g.i - 1, to: g.i + 1, bot: g.bot, top: g.top, ov: [boxOv(g.i - 1, g.i + 1, g, g.dir, 'FVG')] }); return !big.length || big.length > 3 ? null : { targets: big.map(as), neutral: all.filter(g => g.size < .35).map(as) }; },
    explain: 'The box goes from the wick of candle 1 to the wick of candle 3. Gaps under 0.35 ATR are not counted either way.' }),
  ob: () => ({
    mode: 'box', n: 50, ask: 'Draw a box over each order block: the small cluster before a move that broke a swing and left a gap.',
    build(bars) { const z = E.orderBlocks(bars).filter(z => z.d > 8 && z.d < bars.length - 3); return !z.length || z.length > 2 ? null : { targets: z.map(z => ({ from: z.s, to: z.e, bot: z.bot, top: z.top, ov: [boxOv(z.s, undefined, z, z.dir, z.dir === 'up' ? 'Bullish OB' : 'Bearish OB'), { kind: 'seg', from: z.levelFrom, to: z.d, price: z.level, color: 'ink', label: 'BOS' }, { kind: 'focus', i: z.d }] })), neutral: [] }; },
    explain: 'Find the displacement candle first, then step left. The box runs wick to wick over the cluster just before it.' }),
  sd: () => ({
    mode: 'box', n: 40, ask: 'Draw a box over the base of every supply or demand pattern.',
    build(bars) { const p = E.sdPatterns(bars).filter(p => p.s > 4 && p.e < bars.length - 4); return !p.length || p.length > 2 ? null : { targets: p.map(p => ({ from: p.s, to: p.e, bot: p.bot, top: p.top, ov: [boxOv(p.s, undefined, p, p.demand ? 'up' : 'down', `${p.code} ${p.demand ? 'demand' : 'supply'}`)] })), neutral: [] }; },
    explain: 'A strong leg in, one to three small candles, a strong leg out. Demand runs from the lowest wick to the top of the bodies, supply from the highest wick to the bottom of the bodies.' }),
};
// which tasks each concept page offers
export const IDENTIFY = { swings: ['swings'], trend: ['trend'], bos: ['BOS'], choch: ['CHoCH'], liquidity: ['liquidity'], sweep: ['sweep'], fvg: ['fvg'], ob: ['ob'], breaker: ['ob'], sd: ['sd'] };

const overlap = (a, b) => Math.max(0, Math.min(a.top, b.top) - Math.max(a.bot, b.bot)) / (Math.max(a.top, b.top) - Math.min(a.bot, b.bot) || 1);

export function identifyView(conceptId, tf = 15) {
  const kinds = IDENTIFY[conceptId]; if (!kinds) return null;
  const view = lessonChart();
  let task = null, data = null, bars = [], run = 0, answered = false, picked = new Set(), interval = tf;
  const ask = h('p', { class: 'ask' }), note = h('p', { class: 'sub' }), out = h('div', { 'aria-live': 'polite' }), actions = h('div', { class: 'actions' });
  async function load() {
    const mine = ++run; answered = false; picked = new Set(); out.replaceChildren(); actions.replaceChildren(); view.loading();
    task = TASKS[kinds[rnd(kinds.length)]](); ask.textContent = task.ask;
    const sym = ['NQ', 'ES', 'GC'][rnd(3)], { days } = await D.loadDaily(sym), len = task.n || 48;
    for (let t = 0; t < 80; t++) {
      const day = days[40 + rnd(days.length - 42)]; if (day.roll || day.n < 1000) continue;
      const all = D.aggregate(await D.loadWindow(sym, day.d, interval >= 30 ? 1 : 0), interval);
      const first = all.findIndex(b => D.tradingDay(b.t) === day.d); if (first < 0) continue;
      const from = Math.max(0, first + rnd(20)), slice = all.slice(from, from + len); if (slice.length < len) continue;
      const found = task.build(slice, all, from); if (!found) continue;
      if (mine !== run || !view.box.isConnected) return;
      data = found; bars = slice;
      const chart = view.make({ decimals: sym === 'GC' ? 1 : 2, magnet: task.mode !== 'box' });
      chart.setBars(bars, interval * 60, { reset: true, fit: bars.length });
      requestAnimationFrame(() => { if (view.chart === chart && !answered) chart.setBars(bars, interval * 60, { fit: bars.length }); });
      note.textContent = `${sym} ${tfName(interval)}, ${day.d}. The expand button gives you the full screen.`;
      if (task.mode === 'tap') { chart.placing = true; chart.onTap = ({ i, inRange }) => { if (answered || !inRange) return; picked.has(i) ? picked.delete(i) : picked.add(i); chart.overlays = [...picked].map(i => ({ kind: 'mark', i, pos: 'above', color: 'ink' })); chart.draw(); }; }
      if (task.mode === 'box') chart.setTool('rect');
      if (task.mode === 'line') chart.setTool('hline');
      buttons();
      return;
    }
    view.chartEl.replaceChildren(h('div', { class: 'loading' }, 'No clean example found', h('button', { class: 'btn', onclick: load }, 'Try again')));
  }
  function buttons() {
    if (answered) return actions.replaceChildren(h('button', { class: 'btn primary wide', onclick: load }, 'Another chart'));
    if (task.mode === 'choice') return actions.replaceChildren(...task.options.map(([v, label]) => h('button', { class: 'btn grow', onclick: () => grade(false, v) }, label)));
    actions.replaceChildren(h('button', { class: 'btn', onclick: () => grade(true) }, 'Show answer'), h('button', { class: 'btn primary grow', onclick: () => grade(false) }, 'Check my marks'));
  }
  function grade(give, choice) {
    const chart = view.chart; if (!chart) return;
    let hit = 0, wrong = 0, total = 0, ov = [];
    if (task.mode === 'choice') { total = 1; hit = choice === data.answer ? 1 : 0; ov = data.ov; }
    else {
      const t = data.targets, got = new Set(); total = t.length;
      if (task.mode === 'tap') {
        for (const i of picked) {
          const tol = chart.bw < 14 ? [0, -1, 1] : [0];
          const j = tol.map(d => t.findIndex((x, n) => x.i === i + d && !got.has(n))).find(n => n >= 0);
          if (j !== undefined) got.add(j); else if (!data.neutral.includes(i)) wrong++;
        }
      } else if (task.mode === 'box') {
        for (const d of chart.drawings.filter(d => d.type === 'rect')) {
          const u = { bot: Math.min(d.pts[0].p, d.pts[1].p), top: Math.max(d.pts[0].p, d.pts[1].p) }, ix = d.pts.map(p => chart.tToIdx(p.t)), l = Math.min(...ix), r = Math.max(...ix);
          const match = z => overlap(u, z) >= .45 && l <= z.to + 2 && r >= z.from - 2;
          const j = t.findIndex((z, n) => !got.has(n) && match(z));
          if (j >= 0) got.add(j); else if (!data.neutral.some(match)) wrong++;
        }
      } else {
        for (const d of chart.drawings.filter(d => d.type === 'hline' || d.type === 'ray')) {
          const p = d.pts[0].p, j = t.findIndex((x, n) => !got.has(n) && Math.abs(x.price - p) <= data.tol);
          if (j >= 0) got.add(j); else if (!data.neutral.some(x => Math.abs(x - p) <= data.tol)) wrong++;
        }
      }
      if (!give && !picked.size && !chart.drawings.length) return toast('Mark the chart first, or press Show answer');
      hit = got.size; ov = t.flatMap((x, n) => x.ov.map(o => (got.has(n) || o.kind === 'focus' ? o : { ...o, label: o.label ? `${o.label}${give ? '' : ' (missed)'}` : o.label, color: o.kind === 'mark' ? 'accent' : o.color })));
    }
    answered = true; chart.placing = false; chart.setTool('cursor'); chart.overlays = ov; chart.draw();
    const ok = !give && hit === total && !wrong;
    if (!give) logRep('id-' + conceptId, ok);
    if (ok) { (state.studied[conceptId] ||= {}).found = today(); save(); }
    const headline = give ? 'Here is the answer' : ok ? 'All correct' : task.mode === 'choice' ? 'Not this time' : `Found ${hit} of ${total}${wrong ? `, plus ${wrong} that ${wrong === 1 ? 'does' : 'do'} not qualify` : ''}`;
    out.replaceChildren(h('div', { class: `feedback ${ok || give ? 'good' : 'bad'}` }, h('strong', {}, headline), task.mode === 'choice' ? h('p', {}, `Answer: ${task.options.find(o => o[0] === data.answer)[1]}`) : '', h('p', {}, task.explain)));
    buttons();
  }
  const node = h('div', {}, ask,
    h('div', { class: 'tfs' }, [5, 15, 60].map(v => h('button', { class: v === interval ? 'on' : '', onclick: e => { interval = v; [...e.currentTarget.parentNode.children].forEach(b => b.classList.toggle('on', b === e.currentTarget)); load().catch(fail); } }, tfName(v)))),
    view.box, note, actions, out);
  const fail = e => { console.error(e); note.textContent = e.message; };
  queueMicrotask(() => load().catch(fail));
  return { el: node, destroy() { run++; view.destroy(); } };
}

// ---- run a strategy's checklist yourself on a real chart ----
// the timeframe each rule is read on
export const RULE_TF = { orb: { range: 5, trend: 1440, colour: 15, break: 5, chase: 5 }, mslsd: { trend: 240, zone: 15, sweep: 5, choch: 1, tap: 1, asia: 1, room: 15 }, m15: { trend: 15, window: 15, poi: 5, trigger: 1, tap: 1, room: 15 }, dtr: { macro: 240, h4: 240, mid: 30, disp: 3, retrace: 3, valid: 3, close: 3, room: 30 } };

export function decideView(key, { coach = false } = {}) {
  const view = lessonChart(), tfs = h('div', { class: 'tfs' }), panel = h('div', { 'aria-live': 'polite' }), cap = h('p', { class: 'sub' });
  let q = null, step = 0, score = 0, run = 0, ov = [], lines = [], cl = null;
  const listBox = h('div');
  async function load() {
    const mine = ++run; view.loading('Loading a real moment'); panel.replaceChildren(); step = 0; score = 0; ov = []; lines = [];
    const bank = await loadBank(), classes = ['long', 'short', 'wait'], cls = classes[rnd(3)], list = bank[key][cls].length ? bank[key][cls] : bank[key].wait;
    const [sym, day, t, macro] = list[rnd(list.length)];
    const m1 = await D.loadWindow(sym, day, 1), cur = m1.findIndex(b => b.t === t);
    if (mine !== run || !view.box.isConnected) return;
    const a = analyze(key, market(m1, cur, D.SYMBOLS[sym].tick), macro || null);
    q = { sym, day, m1, cur, t, macro, tick: D.SYMBOLS[sym].tick, side: a.best.side, rules: a.best.rules, plan: a.best.plan, valid: a.best.valid, tf: SETUPS[key].tf, answers: [] };
    const made = view.make({ decimals: sym === 'GC' ? 1 : 2, hideDate: true });
    if (key === 'dtr') { made.fibSet = [0, .5, 1]; made.bodySnap = true; }
    cl = checklistPanel(key); listBox.replaceChildren(cl.el);
    tfs.replaceChildren(...SETUPS[key].tfs.map(v => h('button', { 'data-tf': v, onclick: () => paint(v) }, tfName(v))));
    ask();
  }
  function paint(tf, to = q.cur) {
    const chart = view.chart, at = tf !== q.tf ? chart.anchor() : null; q.tf = tf;
    [...tfs.children].forEach(b => b.classList.toggle('on', +b.dataset.tf === tf));
    chart.bars = D.aggregate(q.m1, tf, 0, to + 1); chart.tfSec = tf * 60;
    chart.resetView(64); chart.keepAt(at); chart.overlays = place(chart, ov); chart.lines = lines; chart.draw();
  }
  const side = () => (q.side === 'long' ? 'buy' : 'sell');
  function ask() {
    const r = q.rules[step]; ov = []; lines = [];
    paint(RULE_TF[key][r.id] || SETUPS[key].tf);
    cap.textContent = `${q.sym}. You are checking a possible ${side()}.${q.macro ? ` Assume your macro is ${q.macro === 'long' ? 'bullish' : 'bearish'}.` : ''} Change timeframes and draw as much as you like.`;
    const answer = said => {
      const ok = said === r.pass; if (ok) score++; ov = r.ov; cl.set(r.id, r.pass); paint(q.tf); logRep(`r-${key}-${r.id}`, ok);
      panel.replaceChildren(h('p', { class: 'sub' }, `Rule ${step + 1} of ${q.rules.length}`), h('p', { class: 'ask' }, r.label),
        h('div', { class: `feedback ${ok ? 'good' : 'bad'}` }, h('strong', {}, `${ok ? 'Correct' : 'Not quite'}: this rule is ${r.pass ? 'met' : 'not met'}`), h('p', {}, r.detail || (r.pass ? 'The chart satisfies it.' : 'The chart does not satisfy it.'))),
        h('button', { class: 'btn primary wide', onclick: () => { step++; step < q.rules.length ? ask() : verdict(); } }, step < q.rules.length - 1 ? 'Next rule' : 'Make the call'));
    };
    const tip = COACH[key]?.[r.id];
    panel.replaceChildren(h('p', { class: 'sub' }, `Rule ${step + 1} of ${q.rules.length}`), h('p', { class: 'ask' }, r.label),
      coach && tip ? h('div', { class: 'coach' }, h('strong', {}, `How to check, on the ${tfName(RULE_TF[key][r.id] || SETUPS[key].tf)}`), h('p', {}, tip),
        r.ov.length ? h('button', { class: 'btn small', onclick: e => { ov = r.ov; paint(q.tf); e.currentTarget.remove(); } }, 'Point to it on the chart') : '') : '',
      h('div', { class: 'actions' }, h('button', { class: 'btn grow', onclick: () => answer(false) }, 'Not met'), h('button', { class: 'btn grow', onclick: () => answer(true) }, 'Met')));
  }
  function verdict() {
    ov = []; paint(SETUPS[key].tf);
    const stopStep = right => {
      lines = [{ price: q.plan.entry, color: '#6b7a99', label: 'Entry', fit: true }]; paint(SETUPS[key].tf); const chart = view.chart; chart.placing = true;
      panel.replaceChildren(h('p', { class: 'ask' }, `${right ? 'Correct, take it.' : 'It was a valid trade.'} Now tap the chart where your stop goes.`), h('div', { class: 'coach' }, h('p', {}, q.plan.why)));
      chart.onTap = ({ price }) => {
        chart.onTap = null; chart.placing = false;
        const need = Math.abs(q.plan.entry - q.plan.sl), mine = (q.plan.entry - price) * (q.side === 'long' ? 1 : -1);
        const note = mine <= 0 ? 'That is on the wrong side of the entry.' : mine < need * .8 ? 'Too tight: it sits inside the structure, so ordinary noise takes you out.' : mine > need * 2 ? 'Too wide: you would be risking far more than the idea needs.' : 'Well placed.';
        outcome(true, right, `Your stop: ${note}`);
      };
    };
    const call = take => {
      const right = take === q.valid;
      noteDecision(state, !q.valid, !take); logRep('walk-' + key, right);
      if (coach && q.valid && q.plan) return stopStep(right);
      outcome(take, right);
    };
    const outcome = (take, right, stopNote = '') => {
      ov = q.rules.flatMap(x => x.ov).filter(o => o.kind !== 'focus');
      let result = '';
      let to = q.cur;
      if (q.plan) {
        const res = playModel(key, q.m1, q.cur, q.side, q.plan, D.SYMBOLS[q.sym].tick, pt);
        lines = [{ price: q.plan.entry, color: '#6b7a99', label: 'Entry', fit: true }, { price: q.plan.sl, color: '#d4586a', label: 'Stop', fit: true }, { price: q.plan.tp, color: '#23a07c', label: 'Target', fit: true }];
        to = Math.min(q.m1.length - 1, Math.max(res.end, q.cur + q.tf * 10) + q.tf * 3);
        result = `${q.valid ? 'The trade' : `Had you taken the ${side()} anyway, it`} finished at ${res.r > 0 ? '+' : ''}${res.r.toFixed(2)}R.${!q.valid && res.r > 0 ? ' It crept ahead but never reached its target, and it was not a setup.' : ''}`;
      }
      paint(q.tf, to);
      const missing = q.rules.filter(r => !r.pass);
      panel.replaceChildren(h('div', { class: `verdict4 ${right ? 'good' : 'break'}` }, h('strong', {}, `${right ? 'Right call' : 'Wrong call'}: ${q.valid ? `this was a valid ${side()}` : 'the answer was wait'}`),
        h('p', {}, `You read ${score} of ${q.rules.length} rules correctly.`), stopNote ? h('p', {}, stopNote) : '', missing.length ? h('p', {}, `Missing: ${missing.map(r => r.label).join('. ')}.`) : h('p', {}, 'Every rule was met.'), result ? h('p', {}, result) : ''),
        h('button', { class: 'btn primary wide', onclick: () => load().catch(fail) }, 'Another chart'), coach ? h('a', { class: 'btn wide', href: '#/' }, 'Back to my path') : '');
    };
    panel.replaceChildren(h('p', { class: 'ask' }, `You have checked every rule. Do you ${side()} here, or wait?`),
      h('div', { class: 'actions' }, h('button', { class: 'btn grow', onclick: () => call(false) }, 'Wait'), h('button', { class: `btn grow ${q.side === 'long' ? 'buy' : 'sell'}`, onclick: () => call(true) }, q.side === 'long' ? 'Buy' : 'Sell')));
  }
  const fail = e => { console.error(e); cap.textContent = e.message; };
  const node = h('div', { class: 'guided' }, cap, listBox, tfs, view.box, panel);
  queueMicrotask(() => load().catch(fail));
  return { el: node, destroy() { run++; view.destroy(); } };
}
