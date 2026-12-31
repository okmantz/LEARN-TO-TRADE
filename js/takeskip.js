// Take or skip, for every strategy: a real moment with a proposed trade on it. Mark up the chart, move
// the entry, stop and target (or flip the side), then skip it or take it and manage it candle by candle.
import { h, icon, state, save, sheet, toast, seg, logRep, today } from './ui.js';
import * as D from './data.js';
import * as E from './engine.js';
import { Chart } from './chart.js';
import { toolbar, place } from './tools.js';
import { SETUPS, market, analyze, analyzeSide, keyLevels, priorCloses, pt } from './setups.js';
import { playModel } from './outcome.js';
import { loadBank, sessionMarks, TIPS } from './tradedrill.js';
import { freshMoment, won } from './fresh.js';
import { checklistPanel } from './checklist.js';
import { brushupHtml } from './brushup.js';
import { CORE } from './path.js';
import { itemsFor, tfForRule, VIEWS } from './trademarkup.js';
import { dealSetup, fullOverlays, frameSetup, contextChart, logSheet } from './setupview.js';
import { placeOrder, stepOrder, moveStop, moveTarget, takeHalf, closeNow, liveR, riskOf } from './broker.js';

const rnd = n => Math.floor(Math.random() * n);
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const r2 = x => `${x > 0 ? '+' : ''}${x.toFixed(2)}R`;
const money = v => `${v < 0 ? '-' : v > 0 ? '+' : ''}$${Math.abs(Math.round(v)).toLocaleString('en-US')}`;
const COLOR = { entry: '#6b7a99', sl: '#d4586a', tp: '#23a07c' };
const NAME = { entry: 'Entry', sl: 'Stop', tp: 'Target' };
const HINT = {
  dtr: 'Playbook: stop to entry halfway to the target.',
  m15: 'Playbook: take half at halfway, stop to entry once the entry swing breaks.',
  orb: 'Playbook: leave the stop and target alone. Flat at 16:00.',
  mslsd: 'Playbook: stop to entry after a new 5m swing in your favor, then trail.',
};
const SLOTS = 1000;
// valid setups are dealt as winners unless you ask for the real mix
const winnersOnly = () => state.settings.tsWinners !== false;

export const takeSkipStats = key => {
  const a = (state.takeSkip || []).filter(x => !key || key === 'mix' || x.key === key);
  const took = a.filter(x => x.r !== null && x.r !== undefined);
  return { n: a.length, ok: a.filter(x => x.ok).length, took: took.length, r: took.reduce((s, x) => s + x.r, 0) };
};

async function load(k, sym, day, t, macro) {
  const m1 = await D.loadWindow(sym, day, 1), cur = m1.findIndex(b => b.t === t);
  if (cur < 0) throw new Error('That moment is missing from the data');
  const tick = D.SYMBOLS[sym].tick, a = analyze(k, market(m1, cur, tick), macro || null);
  return { key: k, sym, day, t, macro: macro || null, m1, cur, tick, a };
}
const modelWins = m => !!m.a.best.plan && won(playModel(m.key, m.m1, m.cur, m.a.best.side, m.a.best.plan, m.tick, pt));

// The next card: about four in five are A+ setups from the library, one in five a near-miss to skip.
async function deal(key) {
  const k = key === 'mix' ? CORE[rnd(CORE.length)] : key;
  const seen = (state.tsSeen ||= {});
  const waits = (await loadBank())[k].wait;
  if (Math.random() < .2 && waits.length) {
    const fresh = shuffle(waits.filter(x => !seen[`${k}|${x[0]}|${x[2]}`]));
    for (const x of fresh.length ? fresh : shuffle([...waits])) {
      const m = await load(k, ...x);
      if (m.a.best.valid) continue;
      seen[`${k}|${m.sym}|${m.t}`] = 1;
      return m;
    }
  }
  const m = await dealSetup(k, seen, winnersOnly());
  const rules = m.marks.rules.filter(r => !r.id.startsWith('g-')).map(r => ({ id: r.id, label: r.label, pass: r.pass, detail: r.detail, ov: r.items }));
  const best = { side: m.side, valid: true, plan: m.plan, rules };
  // q.marks holds the In/Out arrows, so the library markup is kept under its own name
  return { ...m, lib: true, setup: m.marks, a: { best, sides: [best] } };
}

// the proposed trade: the rule engine's plan, or a plain one when a near-miss has no plan to show
function proposal(m) {
  const best = m.a.best, side = m.macro && m.key === 'dtr' ? m.macro : best.side, long = side === 'long', entry = m.m1[m.cur].c;
  if (m.lib) return { side: m.side, entry: m.plan.entry, sl: m.plan.sl, tp: m.plan.tp };
  const plan = best.side === side ? best.plan : null;
  if (plan) return { side, entry: E.roundTick(plan.entry, m.tick), sl: E.roundTick(plan.sl, m.tick), tp: E.roundTick(plan.tp, m.tick) };
  const recent = m.m1.slice(Math.max(0, m.cur - 30), m.cur + 1);
  const sl = long ? Math.min(...recent.map(b => b.l)) - 2 * m.tick : Math.max(...recent.map(b => b.h)) + 2 * m.tick;
  return { side, entry, sl: E.roundTick(sl, m.tick), tp: E.roundTick(entry + (long ? 2 : -2) * Math.abs(entry - sl), m.tick) };
}

export function takeSkipView(root, params) {
  const key = SETUPS[params.key] ? params.key : 'mix';
  const wrap = h('div', { class: 'run ts' });
  root.append(wrap);
  let dead = false, q = null, chart = null, timer = null, count = 0, run = { n: 0, ok: 0, r: 0 };
  let ctx, tfRow, panel, list, ctxChart = null;

  const fmt = v => v.toFixed(q.sym === 'GC' ? 1 : 2);
  const bars = to => D.aggregate(q.m1, q.tf, Math.max(0, to - Math.max(3000, q.tf * 600)), to + 1);
  const price = () => q.m1[q.at].c;
  const stopPlay = () => { clearInterval(timer); timer = null; };

  async function next() {
    stopPlay(); ctxChart?.destroy(); ctxChart = null; chart?.destroy(); chart = null; q = null;
    wrap.classList.remove('reviewing');
    wrap.replaceChildren(h('div', { class: 'loading' }, 'Finding a real setup'));
    try {
      const m = await deal(key);
      if (dead) return;
      count++;
      const p = proposal(m);
      q = { ...m, tf: m.key === 'mslsd' || m.key === 'm15' ? 1 : SETUPS[m.key].tf, plan: p, full: false, order: { ...p }, at: m.cur, stage: 'decide', arm: null, drawings: [], levels: false, struct: false, focus: null, marks: [], live: null, speed: state.settings.tsSpeed || 1 };
      build();
    } catch (e) {
      console.error(e);
      if (!dead) wrap.replaceChildren(h('div', { class: 'loading' }, e.message, h('button', { class: 'btn', onclick: next }, 'Try again'), h('a', { class: 'btn', href: '#/practice' }, 'Back')));
    }
  }

  function build() {
    const cfg = SETUPS[q.key], el = h('div', { class: 'chart' });
    panel = h('div', { class: 'panel' });
    ctx = h('p', { class: 'context' });
    tfRow = h('div', { class: 'tfs' }, [1, 3, 5, 15, 30, 60, 240].map(v => h('button', { type: 'button', 'data-tf': v, class: v === q.tf ? 'on' : '', onclick: e => { q.tf = v; q.focus = null; [...tfRow.children].forEach(b => b.classList.toggle('on', b === e.currentTarget)); show(false, true); } }, D.TFS.find(x => x[0] === v)[1])));
    wrap.replaceChildren(h('header', { class: 'subhead' },
      h('a', { class: 'iconbtn', href: key === 'mix' ? '#/practice' : `#/practice/strategy/${key}`, 'aria-label': 'Back' }, icon('back')),
      h('div', { class: 'grow' }, h('div', { class: 'title' }, `${cfg.short}: take or skip`), h('div', { class: 'sub' }, run.n ? `${run.ok} of ${run.n} right, ${r2(run.r)} this run` : `Setup ${count}`)),
      h('button', { type: 'button', class: 'btn small', onclick: rules }, 'Rules'),
      h('button', { type: 'button', class: 'iconbtn lb-more', 'aria-label': 'Options and stats', onclick: menu }, '\u22ef')), ctx, tfRow, el);
    chart = new Chart(el, { decimals: q.sym === 'GC' ? 1 : 2, tz: state.settings.tz, hideDate: true, drawings: q.drawings, onTap: tap, onLineDrag: drag });
    if (q.key === 'dtr') { chart.fibSet = [0, .5, 1]; chart.bodySnap = true; }
    list = checklistPanel(q.key);
    const toggle = (name, label, ic, prop) => h('button', { type: 'button', class: 'tool', 'aria-label': name, 'aria-pressed': 'false', onclick: e => { q[prop] = !q[prop]; e.currentTarget.classList.toggle('on', q[prop]); e.currentTarget.setAttribute('aria-pressed', String(q[prop])); show(); } }, icon(ic, 19), h('span', {}, label));
    wrap.append(toolbar(chart, [toggle('Show previous day and session levels', 'Levels', 'eye', 'levels'), toggle('Show market structure', 'Structure', 'layers', 'struct')]), panel);
    requestAnimationFrame(() => { if (!dead && chart) show(true); });
    show(true); paint();
  }

  function show(reset = false, keep = false) {
    const where = keep ? chart.anchor() : null;
    chart.bars = bars(q.at); chart.tfSec = q.tf * 60;
    if (reset) chart.resetView(54);
    else if (keep) { if (where === null) chart.toEnd(); else chart.keepAt(where); }
    const ov = [];
    const mk = market(q.m1, q.cur, q.tick);
    if (q.levels) for (const l of keyLevels(mk)) ov.push({ kind: 'seg', t: q.m1[mk.start].t, price: l.price, label: l.name, color: 'ink', dash: true });
    if (q.struct) {
      const st = E.smc(chart.bars);
      for (const e of st.events.filter(e => e.type !== 'sweep').slice(-4)) ov.push({ kind: 'seg', from: e.from, to: e.k, price: e.price, color: e.dir, label: e.type });
      for (const p of st.swings.slice(-10)) ov.push({ kind: 'mark', i: p.i, pos: p.type === 'H' ? 'above' : 'below', color: 'ink', label: p.label });
    }
    if (q.tf <= 30) ov.push(...sessionMarks(q.m1, q.cur));
    ov.push(...q.marks.filter(x => x.at <= q.at));
    // after the call: the whole setup, or the one rule that was tapped
    let drawn = [];
    if (q.focus) drawn = place(chart, q.focus);
    else if (q.full && q.lib) drawn = fullOverlays(chart, { ...q, marks: q.setup }, q.tf, { trade: !q.read.took, levels: false }).overlays;
    else if (q.full) drawn = place(chart, [...new Map(q.read.shown.rules.flatMap(r => r.ov || []).map(o => [JSON.stringify(o), o])).values()]);
    chart.overlays = [...place(chart, ov), ...drawn];
    lines(); context();
  }
  function context() {
    const b = q.m1[q.cur];
    ctx.replaceChildren(h('strong', {}, `${q.sym}, ${chart.fmtTime.call({ tz: chart.tz, hideDate: true, tfSec: 60 }, b.t + 60, true)}`),
      q.macro ? ` Your macro is ${q.macro === 'long' ? 'bullish' : 'bearish'}.` : q.stage === 'decide' ? ' The last candle has just closed.' : '');
    if (q.key === 'orb') { const c = priorCloses(q.m1, q.cur); if (c.length === 20) ctx.append(` Yesterday closed ${fmt(c[19])}, 20-day average ${fmt(c.reduce((a, x) => a + x, 0) / 20)}.`); }
  }
  // the three order lines: your plan while deciding, the working order while it runs
  function lines() {
    const o = q.live, set = o ? { entry: o.entry ?? o.asked, sl: o.sl, tp: o.tp } : q.stage === 'skipped' ? q.plan : q.order;
    const from = chart.tToIdx(q.m1[q.cur].t), open = q.stage === 'decide' || q.stage === 'live';
    chart.lines = q.stage === 'skipped' && !(q.lib && q.full) ? [] : ['entry', 'sl', 'tp'].map(k => ({ key: k, price: set[k], from, color: COLOR[k], label: NAME[k], fit: true, drag: open && !(k === 'entry' && o) }));
    chart.placing = q.stage === 'decide' && !!q.arm;
    chart.draw();
  }

  function setLevel(k, v) {
    v = E.roundTick(v, q.tick);
    if (q.stage === 'decide') q.order[k] = v;
    else if (q.stage === 'live' && k !== 'entry') {
      const moved = k === 'sl' ? moveStop(q.live, v, price()) : moveTarget(q.live, v, price());
      if (!moved) toast(`That ${NAME[k].toLowerCase()} is already through the current price`);
    }
  }
  function tap({ price: p }) {
    if (q.stage !== 'decide' || !q.arm) return;
    setLevel(q.arm, p); q.arm = null; lines(); paint();
  }
  function drag(line, done) {
    setLevel(line.key, line.price);
    if (done) { lines(); paint(); } else { const o = q.live || q.order; line.price = line.key === 'entry' ? q.order.entry : o[line.key]; }
  }

  const sound = o => (o.side === 'long' ? o.sl < o.entry && o.tp > o.entry : o.sl > o.entry && o.tp < o.entry);
  const orderType = () => { const m = q.m1[q.cur].c, long = q.order.side === 'long', e = q.order.entry; return Math.abs(e - m) <= q.tick * 2 ? 'at market' : (long ? e < m : e > m) ? 'limit' : 'stop order'; };
  function flip() {
    const o = q.order, entry = o.entry, risk = Math.abs(o.entry - o.sl), reward = Math.abs(o.tp - o.entry), d = o.side === 'long' ? -1 : 1;
    q.order = { side: d > 0 ? 'long' : 'short', entry, sl: E.roundTick(entry - d * risk, q.tick), tp: E.roundTick(entry + d * reward, q.tick) };
    lines(); paint();
  }

  function paint() {
    if (q.stage === 'decide') return paintDecide();
    if (q.stage === 'live') return paintLive();
  }
  function paintDecide() {
    const o = q.order, long = o.side === 'long', spec = D.SYMBOLS[q.sym].micro, risk = Math.abs(o.entry - o.sl);
    const size = risk ? Math.floor(state.settings.account * state.settings.riskPct / 100 / (risk * spec.point)) : 0;
    const ok = sound(o) && risk > 0;
    panel.replaceChildren(
      h('div', { class: 'ts-levels', role: 'group', 'aria-label': 'Order levels' }, ['entry', 'sl', 'tp'].map(k => h('button', { type: 'button', class: `ts-level ${k} ${q.arm === k ? 'on' : ''}`, 'aria-pressed': String(q.arm === k), onclick: () => { q.arm = q.arm === k ? null : k; if (q.arm) chart.setTool('cursor'); lines(); paint(); } }, h('span', {}, NAME[k]), h('b', {}, fmt(o[k]))))),
      h('p', { class: `sub ts-note ${q.arm ? 'armed' : ''}` }, q.arm ? `Now tap the chart where the ${NAME[q.arm].toLowerCase()} goes.` : !ok ? 'The stop must be on the losing side of the entry, the target on the winning side.' : `${(Math.abs(o.tp - o.entry) / risk).toFixed(1)}R, ${fmt(risk)} points risk, up to ${size} ${spec.code}. Drag a line, or tap a box to move it.`),
      h('div', { class: 'order' },
        h('button', { type: 'button', class: 'btn ts-skip', onclick: skipIt }, 'Skip'),
        h('button', { type: 'button', class: `btn grow ${long ? 'buy' : 'sell'}`, disabled: !ok, onclick: takeIt }, `Take the ${long ? 'buy' : 'sell'} ${orderType()}`)),
      h('div', { class: 'ts-sub' },
        h('button', { type: 'button', class: 'btn small', onclick: flip }, long ? 'Flip to sell' : 'Flip to buy'),
        h('button', { type: 'button', class: 'btn small', onclick: () => { q.order = { ...q.order, entry: q.m1[q.cur].c }; lines(); paint(); } }, 'Enter at market'),
        h('button', { type: 'button', class: 'btn small', onclick: () => { q.order = { ...q.plan }; q.arm = null; lines(); paint(); } }, 'Reset')),
      list.el);
  }

  // judge the read the moment the call is made, before anything plays
  function judge(took) {
    const mk = market(q.m1, q.cur, q.tick), side = q.order.side, mine = analyzeSide(q.key, mk, side);
    const good = q.a.sides.find(s => s.valid && (!q.macro || q.key !== 'dtr' || s.side === q.macro));
    const ok = took ? !!good && side === good.side : !good;
    const shown = took && !(q.lib && side === q.side) ? mine : q.a.best;
    q.read = { took, ok, good, shown, side };
    list.reveal(shown.rules);
  }
  function takeIt() {
    judge(true); q.stage = 'live'; q.arm = null; chart.setTool('cursor');
    q.live = placeOrder(q.order, q.m1[q.cur].c, q.tick);
    q.marks = q.live.status === 'open' ? [{ kind: 'mark', t: q.m1[q.cur].t, at: q.cur, pos: q.order.side === 'long' ? 'below' : 'above', color: 'ink', label: 'In' }] : [];
    q.limit = Math.min(q.m1.length - 1, q.cur + (q.key === 'dtr' ? 1380 : 480));
    if (chart.offset < 6 || chart.offset > 20) chart.offset = 10;
    chart.manual = null; q.paused = false; show(); paint(); play();
  }
  function skipIt() { judge(false); q.stage = 'skipped'; q.arm = null; record(); show(); review(); }

  // one candle of the chart you are looking at, fed to the order a minute at a time
  function advance() {
    if (q.stage !== 'live') return;
    const bucket = D.bucketKey(q.m1[Math.min(q.at + 1, q.limit)].t, q.tf);
    while (q.at < q.limit && D.bucketKey(q.m1[q.at + 1].t, q.tf) === bucket) {
      const b = q.m1[++q.at], was = q.live.status;
      stepOrder(q.live, b, q.at >= q.limit || (pt(b.t) >= 960 && pt(q.m1[q.at - 1].t) < 960));
      if (was === 'working' && q.live.entry !== null) q.marks.push({ kind: 'mark', t: b.t, at: q.at, pos: q.live.side === 'long' ? 'below' : 'above', color: 'ink', label: 'In' });
      if (q.live.status === 'closed') break;
    }
    if (q.live.status === 'closed') return closed();
    show(); paintLive();
  }
  function play() { stopPlay(); if (!q.paused && q.stage === 'live') timer = setInterval(advance, 700 / q.speed); }
  function toEnd() { stopPlay(); q.paused = true; let guard = 3000; while (q.stage === 'live' && guard--) advance(); }
  function paintLive() {
    const o = q.live, open = o.status === 'open', r = liveR(o, price()), spec = D.SYMBOLS[q.sym].micro;
    const size = Math.max(1, Math.floor(state.settings.account * state.settings.riskPct / 100 / (riskOf(o) * spec.point)));
    // repaint in place: replacing the buttons on every candle would swallow a tap
    if (!panel.querySelector('.ts-live')) {
      const act = (name, label, fn, cls = '') => h('button', { type: 'button', class: `btn ${cls}`, 'data-act': name, onclick: fn }, label);
      const did = (done, msg) => { if (!done) return toast(msg); if (q.live.status === 'closed') return closed(); lines(); paintLive(); };
      panel.replaceChildren(h('div', { class: 'ts-live' },
        h('div', { class: 'ts-pnl', 'aria-live': 'off' }, h('span', { class: 'ts-state' }), h('strong', {}), h('small', {})),
        h('div', { class: 'ts-acts' },
          act('be', 'Stop to entry', () => did(q.live.entry !== null && moveStop(q.live, E.roundTick(q.live.entry, q.tick), price()), 'Price has to be past your entry first')),
          act('half', 'Close half', () => did(takeHalf(q.live, price()), 'Half is already off')),
          act('close', 'Close now', () => did(closeNow(q.live, price()), ''), 'ts-close')),
        h('div', { class: 'ts-play' },
          act('play', '', () => { q.paused = !q.paused; paintLive(); play(); }),
          act('step', 'Next candle', () => { q.paused = true; stopPlay(); advance(); }),
          act('end', 'Finish', toEnd),
          seg([[1, '1x'], [4, '4x'], [12, '12x']], q.speed, v => { q.speed = v; state.settings.tsSpeed = v; save(); play(); })),
        h('p', { class: 'sub' }, `${q.lib && (q.key === 'dtr' || q.key === 'm15') ? 'A+ exit: leave the stop and target where they are.' : HINT[q.key] || 'Manage it the way you would live.'} Drag Stop or Target any time.`)));
    }
    const $ = s => panel.querySelector(s);
    $('.ts-state').textContent = open ? (o.frac < 1 ? 'Open, half off' : 'Open') : `Waiting to fill at ${fmt(o.asked)}`;
    const big = $('.ts-pnl strong'); big.textContent = r2(r); big.className = r > 0 ? 'up' : r < 0 ? 'down' : '';
    $('.ts-pnl small').textContent = `${money(r * riskOf(o) * spec.point * size)} on ${size} ${spec.code}, price ${fmt(price())}`;
    $('[data-act=play]').textContent = q.paused ? 'Play' : 'Pause';
    $('[data-act=close]').textContent = open ? 'Close now' : 'Cancel order';
    $('[data-act=be]').disabled = !open; $('[data-act=half]').disabled = !open || o.frac < 1;
  }
  function closed() {
    stopPlay(); q.stage = 'done';
    const o = q.live;
    if (o.entry !== null) q.marks.push({ kind: 'mark', t: q.m1[q.at].t, at: q.at, pos: o.side === 'long' ? 'above' : 'below', color: o.r > 0 ? 'up' : 'down', label: 'Out' });
    record(); show(); review();
  }

  function record() {
    const { took, ok, good, side } = q.read, o = q.live;
    q.model = null;
    const plan = q.lib ? null : q.a.best.plan;
    if (q.lib) q.model = { result: q.trade.result, r: q.trade.pts / q.trade.risk, end: q.end };
    if (plan) q.model = playModel(q.key, q.m1, q.cur, q.a.best.side, plan, q.tick, pt);
    const rec = { at: Date.now(), key: q.key, sym: q.sym, day: q.day, t: q.t, macro: q.macro, took, side: took ? side : q.plan.side, valid: !!good, ok,
      r: took ? o.r : null, result: took ? o.result : 'skipped', order: took ? { entry: o.asked, sl: o.firstStop, tp: o.tp } : null, proposed: q.plan,
      playbookR: q.model && q.model.result !== 'unfilled' ? q.model.r : null, drawings: q.drawings.length ? q.drawings.slice(0, 20) : undefined, winnersOnly: winnersOnly() };
    q.rec = rec;
    (state.takeSkip ||= []).push(rec);
    if (state.takeSkip.length > SLOTS) state.takeSkip.shift();
    run.n++; if (ok) run.ok++;
    q.full = true; if (rec.r !== null) run.r += rec.r;
    wrap.querySelector('.subhead .sub').textContent = `${run.ok} of ${run.n} right, ${r2(run.r)} this run`;
    logRep('x-ts-' + q.key, ok);
    save();
  }
  const viewTf = () => (VIEWS[q.key].show[q.tf] ? q.tf : SETUPS[q.key].tf);
  function setTf(v) { q.tf = v; [...tfRow.children].forEach(b => b.classList.toggle('on', +b.dataset.tf === v)); show(false, true); }
  // show one rule alone, on the timeframe it is easiest to read on
  function focusRule(rule) {
    if (q.lib && q.a.best.rules.includes(rule)) {
      const tf = tfForRule(q.setup, q.key, rule.id, q.tf);
      if (tf !== q.tf && [1, 3, 5, 15, 30, 60, 240].includes(tf)) setTf(tf);
      q.focus = itemsFor(q.setup, q.key, viewTf(), rule.id);
    } else q.focus = rule.ov || [];
    show();
    if (!q.focus.length) toast('This rule is about time or risk, nothing to draw');
  }

  function review() {
    const { took, ok, good, shown, side } = q.read, o = q.live;
    wrap.classList.add('reviewing'); list.el.open = false;
    const failed = shown.rules.filter(x => !x.pass), word = s => (s === 'long' ? 'buy' : 'sell');
    const why = ok ? (took ? 'Every rule was met.' : failed[0] ? `Not a setup: "${failed[0].label}" was missing.` : 'No side had every rule.')
      : !took ? `There was a valid ${word(good.side)} here. All rules were met.`
      : good && good.side !== side ? `The valid trade was the other side: a ${word(good.side)}.`
      : failed[0] ? `Missing: "${failed[0].label}". ${failed[0].detail || ''}` : 'The rules did not support this trade.';
    const how = { target: 'Target hit', stop: 'Stopped out', trailed: 'Stopped at your moved stop', closed: 'You closed it', time: 'Closed at the end of the session', unfilled: 'Never filled', cancelled: 'You cancelled the order' };
    const model = q.model && q.model.result !== 'unfilled' ? r2(q.model.r) : null;
    const outcome = took
      ? h('div', { class: `banner ${o.r > 0 ? 'up' : o.r < 0 ? 'down' : ''}` }, h('span', {}, how[o.result]), h('strong', {}, o.r === null ? '0R' : r2(o.r)), h('small', {}, model ? `The playbook ${word(q.a.best.side)} with its own management: ${model}.` : ''))
      : h('p', { class: 'outcome-line' }, model ? `The ${good ? 'playbook' : 'tempting'} ${word(q.a.best.side)} made ${model}.` : 'That order would not have filled.');
    const rulesList = h('ul', { class: 'rules' }, shown.rules.map(x => h('li', { class: x.pass ? 'ok' : 'no' }, h('button', { type: 'button', onclick: e => {
      [...rulesList.querySelectorAll('button')].forEach(b => b.classList.remove('on')); e.currentTarget.classList.add('on');
      focusRule(x);
    } }, icon(x.pass ? 'check' : 'x', 16), h('span', {}, x.label, x.detail ? h('small', {}, x.detail) : '')))));
    const logBtn = h('button', { type: 'button', class: 'btn wide', onclick: () => logSheet({ key: q.key, sym: q.sym, m1: q.m1, cur: q.cur, side: took ? side : q.plan.side,
      levels: took ? { entry: q.live.asked, sl: q.live.firstStop, tp: q.live.tp } : q.plan, drawings: q.drawings, marks: q.lib ? q.setup : null, took,
      onDone: () => { logBtn.disabled = true; logBtn.textContent = 'Saved to My trades'; } }) }, 'Log to My trades');
    ctxChart?.destroy(); ctxChart = q.lib ? contextChart({ ...q, marks: q.setup }) : null;
    panel.replaceChildren(
      h('div', { class: `verdict4 ${ok ? 'good' : 'break'}` }, h('strong', {}, ok ? (took ? 'Good take' : 'Good skip') : took ? 'Should have skipped' : 'Should have taken it'), h('p', {}, why)),
      outcome,
      h('div', { class: 'order sticky' },
        h('button', { type: 'button', class: 'btn primary grow', onclick: next }, 'Next setup'),
        took ? '' : h('button', { type: 'button', class: 'btn', onclick: watch }, 'Watch it'),
        h('button', { type: 'button', class: 'btn', onclick: more }, 'More candles')),
      logBtn, ctxChart?.el || '',
      h('h3', {}, `Rules for the ${word(shown.side)}`), h('p', { class: 'sub' }, 'Everything is drawn on the chart. Tap a rule to see it alone.'),
      h('button', { type: 'button', class: 'btn small', onclick: () => { q.focus = null; [...rulesList.querySelectorAll('button')].forEach(b => b.classList.remove('on')); show(); } }, 'Show everything'), rulesList,
      h('a', { class: 'btn wide', href: `#/learn/concept/${TIPS[q.key]}` }, 'Study this setup'));
    show();
    frameSetup(chart, q.lib ? itemsFor(q.setup, q.key, viewTf()) : shown.rules.flatMap(r => r.ov || []));
    panel.scrollTop = 0;
  }
  function more() {
    stopPlay();
    const to = Math.min(q.m1.length - 1, q.at + q.tf * 20);
    if (to === q.at) return toast('No more data on this chart');
    q.at = to; show();
  }
  // replay what a skipped trade went on to do
  function watch() {
    stopPlay();
    const end = Math.min(q.m1.length - 1, q.model ? Math.max(q.model.end + q.tf * 4, q.cur + q.tf * 8) : q.cur + q.tf * 30);
    const stride = q.tf * Math.max(1, Math.ceil((end - q.cur) / q.tf / 80));
    q.at = q.cur; q.focus = null; q.full = false;
    const p = q.plan;
    timer = setInterval(() => {
      q.at = Math.min(end, q.at + stride); show();
      chart.lines = ['entry', 'sl', 'tp'].map(k => ({ price: p[k], color: COLOR[k], label: NAME[k], fit: true })); chart.draw();
      if (q.at >= end) stopPlay();
    }, 160);
  }

  function rules() {
    if (!q) return;
    sheet(`${SETUPS[q.key].name} rules`, h('div', {}, brushupHtml(h, q.key), h('p', { class: 'sub' }, 'Written for a buy. Mirror them for a sell. Every line must be true.'), h('ul', { class: 'plain' }, analyzeSide(q.key, market(q.m1, q.cur, q.tick), q.order.side).rules.map(r => h('li', {}, r.label)))));
  }
  function menu() {
    const rows = (key === 'mix' ? CORE : [key]).map(k => { const s = takeSkipStats(k); return h('tr', {}, h('th', {}, SETUPS[k].short), h('td', {}, s.n ? `${s.ok} of ${s.n} right, ${s.took} taken, ${r2(s.r)}` : 'Nothing yet')); });
    let close;
    close = sheet('Take or skip', h('div', {},
      h('label', { class: 'field' }, 'Valid setups'),
      seg([[true, 'Winners only'], [false, 'Real outcomes']], winnersOnly(), v => { state.settings.tsWinners = v; save(); toast('Applies from the next setup'); }),
      h('p', { class: 'sub' }, 'Valid setups come from the A+ library. Winners only: every one dealt made money, so you learn the pattern. Real outcomes: valid setups win and lose as they did. Win rates seen in winners mode say nothing about a live edge.'),
      h('table', { class: 'table' }, rows),
      h('div', { class: 'actions stack' }, h('button', { type: 'button', class: 'btn primary', onclick: () => { exportReps(); close(); } }, 'Export my reps for Claude'))));
  }
  function exportReps() {
    const data = { schema: 'ltt-takeskip-1', exported: today(), reps: state.takeSkip || [] };
    const a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' })), download: `take-or-skip-${today()}.json` });
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  const onKey = e => {
    if (!q || document.querySelector('.sheet-wrap') || e.metaKey || e.ctrlKey || /INPUT|TEXTAREA|SELECT|BUTTON/.test(e.target.tagName)) return;
    const k = e.key.toLowerCase();
    if (q.stage === 'decide') { if (k === 't' && sound(q.order)) takeIt(); else if (k === 's') skipIt(); else if (k === 'f') flip(); }
    else if (q.stage === 'live') { if (k === ' ') { e.preventDefault(); q.paused = !q.paused; paintLive(); play(); } else if (k === 'arrowright') advance(); }
    else if (k === 'n') next();
  };
  addEventListener('keydown', onKey);
  next();
  return () => { dead = true; stopPlay(); removeEventListener('keydown', onKey); ctxChart?.destroy(); chart?.destroy(); };
}
