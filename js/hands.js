// Learn by doing. Three kinds of rep on real charts, all graded by the same rules as everything else:
//   plan   place the stop and target yourself, then manage the trade candle by candle
//   audit  tick the rules the chart really meets, then take or skip
//   live   candles close one at a time and you pull the trigger (or stand down)
// A valid setup dealt here is always one that paid, so the pattern you learn is never shown as a loser.
// Each question is { kind: 'custom', mount(ctx) }, where ctx = { chart, actions, tools, finish }.
import { h, state, save, toast } from './ui.js';
import * as D from './data.js';
import * as E from './engine.js';
import { SETUPS, market, analyze, priorCloses, pt } from './setups.js';
import { playModel, simulate } from './outcome.js';
import { won } from './fresh.js';
import { loadBank } from './tradedrill.js';
import { place } from './tools.js';
import { dtrScenes, cut, judge, areaOverlays, legGlow, fibOverlays, dtrOutcome } from './dtrscene.js';
import { noteDecision } from './metrics.js';

const rnd = n => Math.floor(Math.random() * n);
const shuffle = a => a.map(x => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map(p => p[1]);
const dec = sym => (sym === 'GC' ? 1 : 2);
const tfName = v => D.TFS.find(x => x[0] === v)[1];
const GREY = '#6b7a99', RED = '#d4586a', GREEN = '#23a07c';
const line = (price, label, color, extra = {}) => ({ price, label, color, fit: true, ...extra });
const fail = () => { throw new Error('Could not build a chart, try again'); };

// ---- real moments from the drill bank ----
async function loadMoment(key, [sym, day, t, macro]) {
  const m1 = await D.loadWindow(sym, day, 1), cur = m1.findIndex(b => b.t === t);
  if (cur < 0) return null;
  const tick = D.SYMBOLS[sym].tick, a = analyze(key, market(m1, cur, tick), macro || null);
  return { key, sym, day, t, macro: macro || null, m1, cur, tick, a };
}
// A valid setup whose playbook trade paid. `seen` avoids dealing the same chart again until they run out.
export async function winnerMoment(key) {
  const bank = (await loadBank())[key], seen = (state.handsSeen ||= {});
  const all = shuffle(['long', 'short'].flatMap(c => bank[c]));
  const id = x => `${key}|${x[0]}|${x[2]}`;
  for (const list of [all.filter(x => !seen[id(x)]), all]) for (const x of list) {
    const m = await loadMoment(key, x);
    if (!m || !m.a.best.valid || !m.a.best.plan) continue;
    const res = playModel(key, m.m1, m.cur, m.a.best.side, m.a.best.plan, m.tick, pt);
    if (!won(res)) continue;
    seen[id(x)] = 1; save();
    return { ...m, res, side: m.a.best.side, plan: m.a.best.plan };
  }
  return fail();
}
async function waitMoment(key) {
  const list = shuffle((await loadBank())[key].wait);
  for (const x of list) { const m = await loadMoment(key, x); if (m && !m.a.best.valid) return { ...m, side: m.a.best.side }; }
  return fail();
}

// timeframe buttons above the drawing tools; the chart never shows past `m.at`
function frames(m, chart, tools, start, tfs) {
  let tf = start;
  const row = h('div', { class: 'tfs' });
  const paint = (keep = false) => {
    const where = keep ? chart.anchor() : null;
    chart.bars = D.aggregate(m.m1, tf, 0, m.at + 1); chart.tfSec = tf * 60;
    if (keep) chart.keepAt(where);
    chart.draw();
  };
  row.append(...tfs.map(v => h('button', { type: 'button', class: v === tf ? 'on' : '', onclick: e => { tf = v; [...row.children].forEach(b => b.classList.toggle('on', b === e.currentTarget)); paint(true); } }, tfName(v))));
  tools.replaceChildren(row); // timeframes only: the work here is tapping and deciding, not drawing
  return { paint, get tf() { return tf; } };
}

// ---- 1. place the trade, then manage it ----
const MANAGE = {
  dtr: { button: 'Move stop to entry', right: true, rule: 'DTR moves the stop to entry once price is halfway to the target.', done: 'Stop is at entry' },
  m15: { button: 'Take half off', right: true, rule: 'M15 Pro Trend takes half off halfway to the target.', done: 'Half is off' },
  orb: { button: 'Move stop to entry', right: false, rule: 'The ORB plan is left alone: stop and target stay where they were placed until 16:00.', done: 'Stop moved' },
};
const STOP_ASK = {
  dtr: 'Tap where the STOP goes: where is the displacement proven wrong?',
  m15: 'Tap where the STOP goes: beyond the swing you are entering from.',
  orb: 'Tap where the STOP goes: the other side of the opening range.',
  mslsd: 'Tap where the STOP goes: beyond the 1m zone you are entering from.',
};
const TARGET_ASK = {
  dtr: 'Tap the TARGET: the nearest M30 swing ahead that has not been traded through. Switch to 30m to find it.',
  m15: 'Tap the TARGET: the nearest untaken M15 swing or session level.',
  orb: 'Tap the TARGET the playbook takes.',
  mslsd: 'Tap the TARGET: the previous 15m swing.',
};
const PLAN_WHY = {
  dtr: 'Stop two ticks past the wick where the leg started. Target the untaken M30 liquidity (twice the risk when none is in range). Halfway there, stop to entry.',
  m15: 'Stop beyond the entry swing. Target real liquidity, at least 1:1. Half off halfway.',
  orb: 'Stop one tick beyond the far side of the range. Target half the risk (0.5R). Then hands off.',
  mslsd: 'Stop beyond the 1m zone. Target the previous 15m swing, at least 1:1.',
};
async function planQuestion(key) {
  const m = await winnerMoment(key), cfg = SETUPS[key], long = m.side === 'long', d = dec(m.sym), k = long ? 1 : -1;
  const atr = E.atr(D.aggregate(m.m1, 15, Math.max(0, m.cur - 3000), m.cur + 1)).at(-1);
  const risk = Math.abs(m.plan.entry - m.plan.sl), reward = Math.abs(m.plan.tp - m.plan.entry);
  const stopTol = Math.max(6 * m.tick, .25 * risk);
  const tpTol = key === 'orb' ? Math.max(4 * m.tick, .15 * risk) : Math.max(8 * m.tick, .15 * reward, .3 * atr);
  const end = Math.max(m.res.end, m.cur + cfg.tf * 6), halfway = (m.plan.entry + m.plan.tp) / 2;
  return {
    kind: 'custom', type: 'plan', tf: cfg.tf, label: `${m.sym} ${tfName(cfg.tf)}`, sym: m.sym, decimals: d, noTrade: true,
    bars: D.aggregate(m.m1, cfg.tf, 0, m.cur + 1), plan: { side: m.side, ...m.plan }, stopTol, tpTol,
    prompt: `This is a valid ${long ? 'BUY' : 'SELL'} and you are in at ${m.plan.entry.toFixed(d)}.${m.macro ? ` Your macro is ${m.macro === 'long' ? 'bullish' : 'bearish'}.` : ''} Place your stop and target, then manage it.`,
    explain: PLAN_WHY[key],
    mount({ chart, actions, tools, finish }) {
      const view = { m1: m.m1, at: m.cur };
      chart.pad = .3; // headroom: a stop or target often sits beyond the newest candles
      const tf = frames(view, chart, tools, cfg.tf, cfg.tfs);
      const man = MANAGE[key];
      let stage = 'sl', sl = null, tp = null, acted = null, reachedAt = null, timer = null;
      const say = h('p', { class: 'hands-ask', role: 'status' });
      const lines = () => {
        const drag = stage !== 'play';
        chart.lines = [line(m.plan.entry, 'Entry', GREY), ...(sl === null ? [] : [line(acted && key !== 'm15' ? m.plan.entry : sl, 'Stop', RED, { drag, key: 'sl' })]), ...(tp === null ? [] : [line(tp, 'Target', GREEN, { drag, key: 'tp' })])];
        chart.draw();
      };
      const wrongSide = (which, p) => (which === 'sl' ? (m.plan.entry - p) * k <= 0 : (p - m.plan.entry) * k <= 0);
      const set = (which, p) => {
        p = E.roundTick(p, m.tick);
        if (wrongSide(which, p)) return toast(which === 'sl' ? `A ${long ? 'buy' : 'sell'} stop goes ${long ? 'below' : 'above'} the entry` : `The target goes ${long ? 'above' : 'below'} the entry`);
        if (which === 'sl') sl = p; else tp = p;
        lines(); ask();
      };
      chart.placing = true;
      chart.onTap = ({ price }) => { if (stage !== 'play') set(stage, price); };
      chart.onLineDrag = (l, done) => { if (stage === 'play') return; if (wrongSide(l.key, l.price)) return; if (l.key === 'sl') sl = E.roundTick(l.price, m.tick); else tp = E.roundTick(l.price, m.tick); if (done) { lines(); ask(); } };
      function ask() {
        if (stage === 'sl') {
          say.textContent = STOP_ASK[key];
          actions.replaceChildren(say, h('button', { type: 'button', class: 'btn primary wide', disabled: sl === null, onclick: () => { stage = 'tp'; ask(); } }, 'Set the stop'));
        } else if (stage === 'tp') {
          say.textContent = TARGET_ASK[key];
          actions.replaceChildren(say, h('div', { class: 'hands-row' },
            h('button', { type: 'button', class: 'btn', onclick: () => { stage = 'sl'; tp = null; lines(); ask(); } }, 'Back'),
            h('button', { type: 'button', class: 'btn primary grow', disabled: tp === null, onclick: start }, 'Place the trade')));
        }
      }
      const stopPlay = () => { clearInterval(timer); timer = null; };
      function start() {
        stage = 'play'; chart.placing = false; chart.onTap = null; lines();
        say.textContent = man ? 'The trade is on. Step it forward and manage it the way the playbook says, if it says anything at all.' : 'The trade is on. Step it forward.';
        const next = h('button', { type: 'button', class: 'btn', onclick: () => { stopPlay(); play.textContent = 'Play'; step(); } }, 'Next candle');
        const play = h('button', { type: 'button', class: 'btn', onclick: () => { if (timer) { stopPlay(); play.textContent = 'Play'; } else { const candles = (end - view.at) / tf.tf; // a long trade plays faster, so no run takes more than about half a minute
          timer = setInterval(() => (chart.dead ? stopPlay() : step()), Math.max(120, Math.min(600, 30000 / candles))); play.textContent = 'Pause'; } } }, 'Play');
        const act = man ? h('button', { type: 'button', class: 'btn primary wide', onclick: () => {
          // how far price has gone by the newest candle on screen
          acted = reachedAt !== null ? 'ontime' : 'early';
          act.disabled = true; act.textContent = man.done; lines();
        } }, man.button) : '';
        actions.replaceChildren(say, h('div', { class: 'hands-row' }, next, play), act);
      }
      function step() {
        if (view.at >= end) return close();
        const bucket = D.bucketKey(m.m1[view.at + 1].t, tf.tf);
        while (view.at < end && D.bucketKey(m.m1[view.at + 1].t, tf.tf) === bucket) {
          const b = m.m1[++view.at];
          if (reachedAt === null && (long ? b.h >= halfway - 1e-6 : b.l <= halfway + 1e-6)) reachedAt = view.at;
        }
        tf.paint();
        if (view.at >= end) close();
      }
      function close() {
        stopPlay();
        const slOk = Math.abs(sl - m.plan.sl) <= stopTol, tpOk = Math.abs(tp - m.plan.tp) <= tpTol;
        // if price went from halfway to the finish in a couple of candles there was no time to act
        const noTime = reachedAt === null || view.at - reachedAt < cfg.tf * 3;
        const manOk = !man ? true : man.right ? acted === 'ontime' || (acted === null && noTime) : acted === null;
        const manNote = !man ? null : man.right ? (acted === 'ontime' ? 'managed on time' : acted === 'early' ? 'you acted before price got halfway' : noTime ? 'no time to act on this one' : 'you never managed it at halfway') : acted === null ? 'you left it alone' : 'you moved a stop that should be left alone';
        const spec = D.SYMBOLS[m.sym].micro, size = Math.floor(state.settings.account * state.settings.riskPct / 100 / (risk * spec.point));
        const items = [
          [slOk, `Stop: ${slOk ? 'right place' : `yours ${sl.toFixed(d)}, playbook ${m.plan.sl.toFixed(d)}`}`],
          [tpOk, `Target: ${tpOk ? 'right place' : `yours ${tp.toFixed(d)}, playbook ${m.plan.tp.toFixed(d)}`}`],
          ...(man ? [[manOk, `Management: ${manNote}. ${man.rule}`]] : []),
        ];
        const node = h('div', {}, h('ul', { class: 'checks' }, items.map(([ok, text]) => h('li', { class: ok ? 'ok' : 'no' }, h('div', {}, `${ok ? '\u2713' : '\u2717'} ${text}`)))),
          h('p', { class: 'sub' }, `The playbook trade finished at ${m.res.r > 0 ? '+' : ''}${m.res.r.toFixed(2)}R. At your account risk that stop allows ${size} ${spec.code}.`));
        finish(slOk && tpOk && manOk, [], '', {
          node, lines: [line(m.plan.entry, 'Entry', GREY), line(m.plan.sl, 'Stop', RED), line(m.plan.tp, 'Target', GREEN), ...(man?.right ? [line(E.roundTick(halfway, m.tick), 'Halfway', GREY, { dash: true })] : []), ...(slOk ? [] : [line(sl, 'Your stop', GREY, { dash: true })]), ...(tpOk ? [] : [line(tp, 'Your target', GREY, { dash: true })])],
        });
      }
      lines(); ask();
    },
  };
}

// ---- 2. run the checklist on a real chart ----
async function auditQuestion(key) {
  const valid = Math.random() < .65;
  const m = valid ? await winnerMoment(key) : await waitMoment(key);
  // bookkeeping lines that cannot be judged from a chart are left off the list
  const cfg = SETUPS[key], rules = m.a.best.rules.filter(r => !(key === 'dtr' && ['macro', 'h4', 'close'].includes(r.id))), long = m.side === 'long', d = dec(m.sym);
  return {
    kind: 'custom', type: 'audit', tf: cfg.tf, label: `${m.sym} ${tfName(cfg.tf)}`, sym: m.sym, m1: m.m1, decimals: d,
    bars: D.aggregate(m.m1, cfg.tf, 0, m.cur + 1), valid, rules: rules.map(r => ({ label: r.label, pass: r.pass })),
    prompt: `Possible ${long ? 'BUY' : 'SELL'}.${m.macro ? ` Your macro is ${m.macro === 'long' ? 'bullish' : 'bearish'}.` : ''} The last candle just closed. Check the chart, tick every rule it really meets, then make the call.`,
    explain: valid ? 'Every rule was met, so it was a take.' : 'At least one rule was missing, so it was a skip. One missing rule is enough.',
    mount({ chart, actions, tools, finish }) {
      frames({ m1: m.m1, at: m.cur }, chart, tools, cfg.tf, cfg.tfs);
      const ticked = new Set();
      const list = h('div', { class: 'audit-list', role: 'group', 'aria-label': 'Rules this chart meets' }, rules.map((r, i) => h('button', { type: 'button', class: 'audit-item', 'aria-pressed': 'false', onclick: e => {
        ticked.has(i) ? ticked.delete(i) : ticked.add(i);
        e.currentTarget.setAttribute('aria-pressed', String(ticked.has(i)));
      } }, r.label)));
      const call = take => {
        const right = take === valid, wrong = rules.map((r, i) => r.pass !== ticked.has(i)).filter(Boolean).length;
        const ok = right && wrong <= 1;
        noteDecision(state, !valid, !take);
        const show = r => { chart.overlays = place(chart, r.ov || []); chart.draw(); if (!r.ov?.length) toast('This rule is about time or risk, nothing to draw'); };
        const node = h('div', {}, h('p', { class: 'sub' }, 'Tap a rule to see it on the chart.'), h('ul', { class: 'rules' }, rules.map((r, i) => h('li', { class: r.pass ? 'ok' : 'no' }, h('button', { type: 'button', onclick: () => show(r) },
          h('span', {}, `${r.pass ? '\u2713 Met' : '\u2717 Missing'}: ${r.label}`, r.pass !== ticked.has(i) ? h('small', {}, r.pass ? 'You did not tick this one.' : 'You ticked this, but it was not there.') : '', r.detail ? h('small', {}, r.detail) : ''))))));
        finish(ok, [], `${right ? 'Right call' : take ? 'You took a chart that should have been skipped' : 'You skipped a valid setup'}. ${wrong ? `${wrong} of ${rules.length} checks were off${right && wrong > 1 ? ', so the rep does not count' : ''}.` : 'Every check was correct.'}`,
          { node, lines: valid ? [line(m.plan.entry, 'Entry', GREY), line(m.plan.sl, 'Stop', RED), line(m.plan.tp, 'Target', GREEN)] : [] });
      };
      actions.replaceChildren(list, h('div', { class: 'hands-row' },
        h('button', { type: 'button', class: 'btn', onclick: () => call(false) }, 'Skip'),
        h('button', { type: 'button', class: `btn grow ${long ? 'buy' : 'sell'}`, onclick: () => call(true) }, long ? 'Take the buy' : 'Take the sell')));
    },
  };
}

// ---- 3a. DTR: pull the trigger on the right M3 candle ----
export async function dtrLive() {
  const want = Math.random() < .65 ? 'valid' : 'invalid';
  for (let t = 0; t < 60; t++) {
    const sym = ['NQ', 'ES', 'GC'][rnd(3)], { days } = await D.loadDaily(sym);
    let day; do { day = days[30 + rnd(days.length - 32)]; } while (day.roll || day.n < 1000);
    const m1 = await D.loadWindow(sym, day.d, 0), tick = D.SYMBOLS[sym].tick;
    for (const sc of shuffle(dtrScenes(m1).filter(x => x.kind === want))) {
      const w = cut(m1, sc, want === 'valid' ? sc.confirm + 5 : sc.invalid + 2);
      let res = null;
      if (want === 'valid') { res = dtrOutcome(m1, w, sc, w.confirm, tick); if (!res || !won(res)) continue; } // a correct entry is always a winner
      return liveDtrQuestion(sym, m1, sc, w, res);
    }
  }
  return fail();
}
function liveDtrQuestion(sym, m1, sc, w, res) {
  const long = sc.side === 'long', d = dec(sym), start = Math.max(20, w.s - 4);
  return {
    kind: 'custom', type: 'live', tf: 3, label: `${sym} 3m`, sym, decimals: d, noTrade: true,
    bars: w.bars.slice(0, start + 1), scene: sc.kind,
    prompt: `Macro is ${long ? 'bullish' : 'bearish'} and price is working toward your M30 area. Step the candles. ${long ? 'Buy' : 'Sell'} on the exact candle the setup completes, or call it cancelled.`,
    explain: 'Displacement, retrace to the 0.50, then a completed M3 candle closing back your way. A close through the start of the leg cancels it.',
    mount({ chart, actions, tools, finish }) {
      chart.fibSet = [0, .5, 1]; chart.bodySnap = true;
      // measure the leg yourself if you want the 0.50
      tools.replaceChildren(h('button', { type: 'button', class: 'btn small', onclick: () => { chart.clearDrawings(); chart.setTool('fib'); } }, 'Draw the fib'));
      let k = start, done = false;
      const base = areaOverlays(sc);
      chart.overlays = base; chart.setBars(w.bars.slice(0, k + 1), 180);
      const answer = act => {
        if (done) return; done = true;
        const g = judge(w, sc.kind, k, act);
        noteDecision(state, sc.kind !== 'valid', act !== 'enter');
        const endT = res ? m1[Math.min(m1.length - 1, res.end)].t : 0;
        const all = D.aggregate(m1, 3), upto = Math.max(w.bars.length, Math.min(w.bars.length + 50, all.findIndex(b => b.t > endT) - w.from));
        chart.setBars(all.slice(w.from, w.from + upto), 180); chart.resetView(Math.max(50, Math.min(90, upto - w.s + 12)));
        finish(g.ok, [legGlow(w), ...fibOverlays(w, sc), ...(act === 'end' ? [] : [{ kind: 'focus', i: k, label: 'you' }])], `${g.title}. ${g.why}${res ? ` The confirmed entry finished +${res.r.toFixed(2)}R.` : ''}`,
          { lines: res ? [line(res.entryPrice, 'Model entry', GREY), line(res.sl, 'Stop', RED), line(res.tp, 'Target', GREEN)] : [] });
      };
      const step = () => { if (done) return; if (k >= w.bars.length - 1) return answer('end'); k++; chart.setBars(w.bars.slice(0, k + 1), 180); };
      actions.replaceChildren(
        h('button', { type: 'button', class: 'btn primary wide', onclick: step }, 'Next candle'),
        h('div', { class: 'hands-row' },
          h('button', { type: 'button', class: 'btn', onclick: () => answer('skip') }, 'Cancelled, stand down'),
          h('button', { type: 'button', class: `btn grow ${long ? 'buy' : 'sell'}`, onclick: () => answer('enter') }, long ? 'Buy now' : 'Sell now')));
    },
  };
}

// ---- 3b. ORB: run the morning yourself ----
export async function orbLive() {
  const wantTrade = Math.random() < .65;
  for (let t = 0; t < 80; t++) {
    const sym = ['NQ', 'ES', 'GC'][rnd(3)], { days } = await D.loadDaily(sym);
    let day; do { day = days[30 + rnd(days.length - 32)]; } while (day.roll || day.n < 1000);
    const m1 = await D.loadWindow(sym, day.d, 1), tick = D.SYMBOLS[sym].tick;
    const all = D.aggregate(m1, 5), five = all.filter(b => D.tradingDay(b.t) === day.d);
    const i0 = five.findIndex(b => D.etMin(b.t) === 570);
    if (i0 < 20 || five.length < i0 + 40) continue;
    const bars = five.slice(i0 - 18, i0 + 34), or = bars.slice(18, 21);
    if (D.etMin(or[2].t) !== 580) continue;
    const hi = Math.max(...or.map(b => b.h)), lo = Math.min(...or.map(b => b.l));
    const at945 = m1.findIndex(b => b.t >= or[2].t), closes = priorCloses(m1, at945);
    if (closes.length !== 20) continue;
    const avg = closes.reduce((a, b) => a + b, 0) / 20, trend = Math.sign(closes[19] - avg), colour = Math.sign(or[2].c - or[0].o);
    if (!trend || !colour || Math.abs(closes[19] - avg) < .001 * closes[19] || Math.abs(or[2].c - or[0].o) < (hi - lo) * .12) continue;
    const long = trend > 0, last = bars.findIndex(b => D.etMin(b.t) === 655); // the candle that closes at 11:00
    if (last < 0) continue;
    const k = bars.findIndex((b, i) => i > 20 && (b.c > hi || b.c < lo));
    let why = null, from = 20;
    if (colour !== trend) why = `The trend filter allows ${long ? 'buys' : 'sells'} but the opening range candle was ${colour > 0 ? 'green' : 'red'}. They disagree: no trade, and you could know that at 09:45.`;
    else if (k < 0 || k > last) { why = 'No 5m candle closed outside the range by 11:00, so there is no trade.'; from = last; }
    else if ((bars[k].c > hi) !== long) { why = 'The first close outside the range went against your side. The day is over at that candle.'; from = k; }
    else if ((long ? bars[k].c - hi : lo - bars[k].c) > (hi - lo) / 2) { why = 'The breakout closed more than half a range past the edge. That is chasing: skip it.'; from = k; }
    const valid = !why;
    if (valid !== wantTrade) continue;
    let res = null, plan = null;
    if (valid) {
      const cur = m1.findIndex(b => b.t >= bars[k].t + 300) - 1, entry = bars[k].c, sl = long ? lo - tick : hi + tick, tp = entry + (long ? 1 : -1) * Math.abs(entry - sl) * .5;
      if (cur < 0 || hi - lo < 20 * tick) continue;
      plan = { entry, sl, tp };
      res = simulate(m1, cur, { side: long ? 'long' : 'short', ...plan }, { tick, minute: pt, maxBars: 480 });
      if (!won(res)) continue; // a correct entry is always a winner
    }
    return liveOrbQuestion({ sym, bars, hi, lo, long, valid, k, from, why, res, plan });
  }
  return fail();
}
function liveOrbQuestion({ sym, bars, hi, lo, long, valid, k, from, why, res, plan }) {
  const d = dec(sym), orBox = { kind: 'box', from: 18, to: 20, bot: lo, top: hi, color: 'accent', label: 'Opening range' };
  return {
    kind: 'custom', type: 'live', tf: 5, label: `${sym} 5m`, sym, decimals: d, noTrade: true,
    bars: bars.slice(0, 21), scene: valid ? 'valid' : 'invalid',
    prompt: `It is 09:45. Yesterday closed ${long ? 'ABOVE' : 'BELOW'} its 20-day average. The opening range is boxed. Step the candles and either take the trade on its signal candle, or call no trade.`,
    explain: 'Trend filter picks the side, the range colour must agree, then only the first 5m close outside counts, by 11:00 and no more than half a range past the edge.',
    mount({ chart, actions, tools, finish }) {
      let i = 20, done = false;
      chart.overlays = [orBox]; chart.setBars(bars.slice(0, i + 1), 300);
      const clock = h('p', { class: 'hands-ask', role: 'status' });
      const paint = () => { const m = D.etMin(bars[i].t) + 5; clock.textContent = `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')} New York`; chart.setBars(bars.slice(0, i + 1), 300); };
      const answer = take => {
        if (done) return; done = true;
        const side = long ? 'long' : 'short';
        let ok, note;
        if (take) {
          ok = valid && take === side && i === k;
          note = ok ? 'On the signal candle.' : !valid ? why : take !== side ? 'Wrong side: the trend filter does not allow it.' : i < k ? 'Too early: nothing had closed outside the range yet.' : 'Too late: the entry is the close of the breakout candle, not later.';
        } else {
          ok = !valid && i >= from;
          note = ok ? why : valid ? (i < k ? 'You stood down before the day had decided. There was a valid trade a few candles later.' : 'This was a valid trade and you passed on it.') : 'No trade was right, but the chart had not told you yet when you walked away.';
        }
        noteDecision(state, !valid, !take);
        const upto = Math.min(bars.length, Math.max(i, valid ? k : from) + 12);
        chart.setBars(bars.slice(0, upto), 300);
        finish(ok, [orBox, ...(valid || from > 20 ? [{ kind: 'focus', i: valid ? k : from, label: valid ? 'signal' : 'decided' }] : [])], `${note}${res ? ` The trade finished +${res.r.toFixed(2)}R.` : ''}`,
          { lines: plan ? [line(plan.entry, 'Entry', GREY), line(plan.sl, 'Stop', RED), line(plan.tp, 'Target', GREEN)] : [] });
      };
      const next = h('button', { type: 'button', class: 'btn primary wide', onclick: () => {
        if (done) return;
        if (i >= bars.length - 1 || D.etMin(bars[i].t) >= 655) return answer(null);
        i++; paint();
      } }, 'Next candle');
      actions.replaceChildren(clock, next, h('div', { class: 'hands-row' },
        h('button', { type: 'button', class: 'btn sell', onclick: () => answer('short') }, 'Sell now'),
        h('button', { type: 'button', class: 'btn', onclick: () => answer(null) }, 'No trade'),
        h('button', { type: 'button', class: 'btn buy', onclick: () => answer('long') }, 'Buy now')));
      paint();
    },
  };
}

const d = (id, group, name, level, make) => ({ id, group, name, level, make });
const NAMES = { dtr: 'DTR', m15: 'M15', orb: 'ORB', mslsd: 'MS-LSD' };
export const HANDS = [
  ...Object.entries(NAMES).map(([key, n]) => d(`plan-${key}`, 'Trade it', `${n}: place and manage the trade`, 'Intermediate', () => planQuestion(key))),
  ...Object.entries(NAMES).map(([key, n]) => d(`audit-${key}`, 'Trade it', `${n}: tick the checklist, take or skip`, 'Intermediate', () => auditQuestion(key))),
  d('orb-live', 'Trade it', 'ORB: run the morning', 'Beginner', orbLive),
];
