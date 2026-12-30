// Market replay: reveal real 1-minute history candle by candle and trade it.
import { toolbar } from './tools.js';
import { h, $, icon, state, save, sheet, toast, seg, logRep } from './ui.js';
import * as D from './data.js';
import * as E from './engine.js';
import { Chart } from './chart.js';
import { Sim } from './sim.js';
import { newProp, rulesOf, floor, buffer, endDay, violate, overSize, inBlackout, bufferSize, restart, blockers } from './prop.js';
import { STRATEGIES, evaluate, grade } from './strategies.js';

const LEVELS = { beginner: 'Guided. Overlays and a coach, no pressure.', intermediate: 'Checklist before every entry, hints only when you ask.', advanced: 'Blind date, no overlays, prop-firm rules on a persistent account.' };
const STARTS = { asia: ['Asia 20:00', -240], london: ['London 02:00', 120], prenY: ['Pre-NY 08:00', 480], ny: ['NY 09:30', 570] };
const money = v => `${v < 0 ? '-' : ''}$${Math.abs(v).toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
const ptm = t => { const m = D.etMin(t); return m >= 1080 ? m - 1440 : m; };
let session = null; // survives navigation so a session can be resumed

export function replayView(root, params) {
  if (params.id === 'run' && session) return runSession(root, session);
  return setup(root, params);
}

function setup(root, params) {
  const o = state.lastSetup || { strategy: 'dtr', level: 'beginner', sym: 'NQ', start: 'prenY', finder: true };
  const cfg = { ...o, date: '' };
  if (params.strategy && STRATEGIES[params.strategy]) cfg.strategy = params.strategy;
  if (params.level && LEVELS[params.level]) cfg.level = params.level;
  const note = h('p', { class: 'sub' }, LEVELS[cfg.level]);
  const date = h('input', { type: 'date', min: '2019-08-01', max: '2026-11-13', onchange: e => (cfg.date = e.target.value) });
  const go = h('button', { class: 'btn primary wide', onclick: async () => {
    go.disabled = true; go.textContent = 'Loading session';
    try { session = await createSession(cfg); state.lastSetup = { ...cfg, date: undefined }; save(); location.hash = '#/replay/run'; }
    catch (e) { console.error(e); toast(e.message); go.disabled = false; go.textContent = 'Start session'; }
  } }, 'Start session');
  const ev = state.prop;
  root.append(h('header', { class: 'page-head' }, h('h1', {}, 'Replay'), h('p', {}, 'Trade real futures sessions one candle at a time.')),
    session && !session.done ? h('a', { class: 'card cta', href: '#/replay/run' }, h('div', {}, h('div', { class: 'title' }, 'Resume session'), h('div', { class: 'sub' }, `${session.cfg.sym} ${STRATEGIES[session.cfg.strategy].name}, ${session.cfg.level}`)), icon('play')) : '',
    h('label', { class: 'field' }, 'Strategy'), seg(Object.entries(STRATEGIES).map(([k, s]) => [k, k === 'free' ? 'Free' : s.name]), cfg.strategy, v => (cfg.strategy = v)),
    h('label', { class: 'field' }, 'Level'), seg([['beginner', 'Beginner'], ['intermediate', 'Intermediate'], ['advanced', 'Advanced']], cfg.level, v => { cfg.level = v; note.textContent = LEVELS[v]; }), note,
    h('label', { class: 'field' }, 'Market'), seg([['NQ', 'Nasdaq'], ['ES', 'S&P 500'], ['GC', 'Gold']], cfg.sym, v => (cfg.sym = v)),
    h('label', { class: 'field' }, 'Session starts (ET)'), seg(Object.entries(STARTS).map(([k, v]) => [k, v[0]]), cfg.start, v => (cfg.start = v)),
    h('label', { class: 'field' }, 'Pick sessions'), seg([[true, 'Setup finder'], [false, 'Fully random']], cfg.finder, v => (cfg.finder = v)),
    h('label', { class: 'field' }, 'Or choose a date'), date,
    h('a', { class: 'card', href: '#/prop' }, h('div', { class: 'title' }, ev ? `Prop account: ${rulesOf(ev).name}, ${ev.status}` : 'Prop-firm mode'), h('p', { class: 'sub' }, ev ? `Balance ${money(ev.balance)} · floor ${money(floor(ev))} · ${ev.pnl.length} days` : 'Pick a rule set and trade it day by day. Advanced level uses it.')),
    h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: state.settings.costs !== false, onchange: e => { state.settings.costs = e.target.checked; save(); } }), h('span', {}, 'Count costs: commissions and 1 tick of slippage')),
    go);
}

async function createSession(cfg) {
  const { days, index } = await D.loadDaily(cfg.sym);
  const usable = d => !d.roll && d.n > 1000 && d.rth > 300;
  let di = null;
  if (cfg.date) { di = index.get(cfg.date); if (di === undefined) throw new Error('No session on that date (weekend or holiday)'); if (di < 30) throw new Error('Pick a later date'); }
  const startMin = STARTS[cfg.start][1];
  let s;
  for (let t = 0; t < 10; t++) {
    const i = di ?? 40 + Math.floor(Math.random() * (days.length - 41));
    if (di === null && !usable(days[i])) continue;
    const day = days[i].d, m1 = await D.loadWindow(cfg.sym, day, 2);
    let a = m1.findIndex(b => D.tradingDay(b.t) === day); let z = a; while (z + 1 < m1.length && D.tradingDay(m1[z + 1].t) === day) z++;
    let c = a; while (c < z && ptm(m1[c].t) < startMin) c++;
    let end = c; while (end < z && ptm(m1[end + 1].t) < 960) end++;
    s = { cfg: { ...cfg }, m1, day, di: i, daily: days, dayStart: a, cur: Math.max(a, c - 1), end };
    if (di !== null || !cfg.finder || cfg.level === 'advanced' || hasSetup(s)) break;
  }
  if (!s) throw new Error('Could not find a session, try again');
  s.trades = []; s.tf = STRATEGIES[cfg.strategy].tfs[1] || 5; s.hints = 0; s.macro = null; s.done = false;
  s.show = cfg.level === 'beginner' ? { sessions: true, levels: true, structure: true, fvg: false, ob: false, ema: false, or: cfg.strategy === 'orb', mid: cfg.strategy === 'dtr' } : {};
  s.sim = new Sim({ tick: D.SYMBOLS[cfg.sym].tick, onClose: t => closeTrade(s, t), costs: state.settings.costs !== false });
  s.ticket = { qty: 1, micro: true, type: 'market', slPts: null, rr: STRATEGIES[cfg.strategy].minRR || 2 };
  const a15 = E.atr(D.aggregate(s.m1, 15, Math.max(0, s.cur - 600), s.cur + 1)).pop();
  s.ticket.slPts = E.roundTick(a15, D.SYMBOLS[cfg.sym].tick);
  s.drawings = [];
  if (cfg.level === 'advanced' && (!state.prop || state.prop.status !== 'active')) { state.prop = state.prop ? restart(state.prop) : newProp(); save(); }
  return s;
}
// Picks days where the strategy has something to work with later that session. Nothing about it is shown.
function hasSetup(s) {
  const { m1, cur, end, cfg } = s;
  if (cfg.strategy === 'm15') return E.trend(D.aggregate(m1, 15, Math.max(0, cur - 3000), cur + 1)) !== 'range';
  if (cfg.strategy === 'dtr') { const x = D.aggregate(m1, 240, Math.max(0, cur - 6000), cur + 1).slice(-3); return x.length === 3 && (x[0].c > x[0].o) === (x[1].c > x[1].o) && Math.abs(x[1].c - x[1].o) > (x[1].h - x[1].l) * .5; }
  if (cfg.strategy === 'mslsd') {
    // Past only: a 4H trend exists to trade with. (Previously this scanned future bars for a
    // PDH/PDL sweep to pick the session — lookahead in selection, now removed.)
    return E.trend(D.aggregate(m1, 240, Math.max(0, cur - 20000), cur + 1)) !== 'range';
  }
  return true;
}
function closeTrade(s, t) {
  const rec = { ...t, sym: s.cfg.sym, day: s.day, strategy: s.cfg.strategy, level: s.cfg.level, at: Date.now(), grade: t.meta.grade, checks: t.meta.checks, hints: s.hints, note: '' };
  delete rec.meta;
  s.trades.push(rec); state.trades.push(rec); if (state.trades.length > 1500) state.trades.shift();
  logRep(null, true, 'replay'); save();
  toast(`${t.reason === 'target' ? 'Target hit' : t.reason === 'stop' ? 'Stopped out' : t.reason === 'breakeven' ? 'Breakeven' : 'Closed'}: ${money(t.net)}${t.r === null ? '' : ` (${t.r}R)`}`);
}

function runSession(root, s) {
  const spec = () => D.SYMBOLS[s.cfg.sym][s.ticket.micro ? 'micro' : 'mini'];
  const tick = D.SYMBOLS[s.cfg.sym].tick, dec = s.cfg.sym === 'GC' ? 1 : 2, adv = s.cfg.level === 'advanced', beg = s.cfg.level === 'beginner';
  const maxRisk = () => state.settings.account * state.settings.riskPct / 100;
  let timer = null, speed = 4, draft = null;
  const chartEl = h('div', { class: 'chart' }), info = h('div', { class: 'pos' }), clock = h('div', { class: 'sub' });
  const trade = h('div', { class: 'trade' }), tools = h('div'), controls = h('div', { class: 'controls' });
  const playBtn = h('button', { class: 'iconbtn', 'aria-label': 'Play or pause', onclick: () => (timer ? pause() : play()) }, icon('play'));
  const tfRow = h('div', { class: 'tfs' }, D.TFS.map(([v, l]) => h('button', { class: v === s.tf ? 'on' : '', onclick: e => { s.tf = v; [...tfRow.children].forEach(b => b.classList.remove('on')); e.currentTarget.classList.add('on'); const at = chart.anchor(); refresh(true); if (at !== null) { chart.keepAt(at); paint(); } } }, l)));
  const chart = new Chart(chartEl, { decimals: dec, tz: state.settings.tz, hideDate: adv, drawings: s.drawings });
  if (s.cfg.strategy === 'dtr') { chart.fibSet = [0, .5, 1]; chart.bodySnap = true; }
  let bars = [];

  function visible() {
    const { m1, cur, tf } = s;
    if (tf >= 1440) {
      const hist = s.daily.slice(Math.max(0, s.di - 250), s.di);
      return [...hist, ...D.aggregate(m1, 1440, s.dayStart, cur + 1)];
    }
    return D.aggregate(m1, tf, Math.max(0, cur - (tf <= 5 ? 5000 : tf <= 60 ? 25000 : 1e9)), cur + 1);
  }
  function overlays() {
    const out = [], on = s.show, n = bars.length, from = Math.max(0, n - 250), win = bars.slice(from), { m1, cur, dayStart } = s;
    if (on.structure) { const st = E.smc(bars);
      for (const e of st.events.slice(-5)) out.push({ kind: 'seg', from: e.from, to: e.k, price: e.price, color: e.type === 'sweep' ? 'accent' : e.dir, label: e.type === 'sweep' ? 'Sweep' : e.type, dash: e.type === 'sweep' });
      const mj = E.major(bars);
      if (mj.protected) out.push({ kind: 'seg', from: mj.protected.i, price: mj.protected.price, color: 'ink', label: mj.bias > 0 ? 'Protected low' : 'Protected high' });
      for (const p of st.swings.slice(-8)) out.push({ kind: 'mark', i: p.i, pos: p.type === 'H' ? 'above' : 'below', color: 'ink', label: p.label }); }
    if (on.fvg) for (const g of E.fvgs(win).filter(g => g.filled === null && g.size >= .25).slice(-6)) out.push({ kind: 'box', from: from + g.i - 1, top: g.top, bot: g.bot, color: g.dir, label: 'FVG' });
    if (on.ob) for (const z of E.orderBlocks(win).filter(z => z.broken === null).slice(-4)) out.push({ kind: 'box', from: from + z.s, top: z.top, bot: z.bot, color: z.dir, label: z.dir === 'up' ? 'Demand OB' : 'Supply OB' });
    if (s.tf < 1440) {
      const dayFrom = chart.tToIdx.call({ bars, tfSec: s.tf * 60 }, m1[dayStart].t);
      if (on.levels) {
        const p = s.daily[s.di - 1];
        out.push({ kind: 'seg', from: dayFrom, price: p.h, color: 'ink', label: 'PDH', dash: true }, { kind: 'seg', from: dayFrom, price: p.l, color: 'ink', label: 'PDL', dash: true });
      }
      if (on.sessions && s.tf <= 60) for (const [label, a, z] of [['Asia', -240, 0], ['London', 120, 300], ['NY', 420, 600]]) {
        let hi = -Infinity, lo = Infinity, first = null, last = null;
        for (let i = dayStart; i <= cur; i++) { const m = ptm(m1[i].t); if (m >= a && m < z) { hi = Math.max(hi, m1[i].h); lo = Math.min(lo, m1[i].l); first ??= m1[i].t; last = i; } }
        if (first === null) continue;
        const x1 = chart.tToIdx.call({ bars, tfSec: s.tf * 60 }, first), x2 = chart.tToIdx.call({ bars, tfSec: s.tf * 60 }, m1[last].t);
        out.push({ kind: 'band', from: x1, to: x2, label, color: 'accent' });
        if (ptm(m1[cur].t) >= z) out.push({ kind: 'seg', from: x2, price: hi, color: 'accent', label: `${label} H`, dash: true }, { kind: 'seg', from: x2, price: lo, color: 'accent', label: `${label} L`, dash: true });
      }
      if (on.or && ptm(m1[cur].t) >= 570) {
        const or = E.openingRange(m1.slice(dayStart, cur + 1), D.etMin, 570, 15);
        if (or) out.push({ kind: 'box', from: chart.tToIdx.call({ bars, tfSec: s.tf * 60 }, m1[dayStart + or.end].t - 840), top: or.h, bot: or.l, color: 'accent', label: 'OR 15m' });
      }
      if (on.mid) {
        const m30 = D.aggregate(m1, 30, Math.max(0, cur - 3000), cur + 1).slice(0, -1), a = E.atr(m30);
        m30.map((b, i) => [b, i]).filter(([b, i]) => Math.abs(b.c - b.o) >= a[i] * 1.0).slice(-2)
          .forEach(([b]) => out.push({ kind: 'seg', from: chart.tToIdx.call({ bars, tfSec: s.tf * 60 }, b.t), price: E.midpoint(b), color: b.c > b.o ? 'up' : 'down', label: 'M30 mid', dash: true }));
      }
    }
    return out;
  }
  function lines() {
    const out = [], p = s.sim.pos;
    if (p) {
      out.push({ price: p.avg, color: '#7d8799', label: `${p.side === 'long' ? 'Long' : 'Short'} ${p.qty} ${p.spec.code}`, fit: false });
      if (p.sl != null) out.push({ price: p.sl, color: '#d65a68', label: 'SL', drag: true, key: 'sl', fit: true });
      if (p.tp != null) out.push({ price: p.tp, color: '#2aa57c', label: 'TP', drag: true, key: 'tp', fit: true });
    }
    for (const o of s.sim.orders) out.push({ price: o.price, color: '#b08d3e', label: `${o.side === 'long' ? 'Buy' : 'Sell'} ${o.type} ${o.qty}`, dash: true });
    if (draft) out.push({ price: draft.price, color: '#b08d3e', label: draft.type, drag: true, key: 'dp' }, { price: draft.sl, color: '#d65a68', label: 'SL', drag: true, key: 'dsl', dash: true }, { price: draft.tp, color: '#2aa57c', label: 'TP', drag: true, key: 'dtp', dash: true });
    return out;
  }
  chart.onLineDrag = (l, done) => {
    const price = E.roundTick(l.price, tick); l.price = price;
    if (draft && l.key === 'dp') draft.price = price; else if (draft && l.key === 'dsl') draft.sl = price; else if (draft && l.key === 'dtp') draft.tp = price;
    else if (done && s.sim.pos) {
      const p = s.sim.pos, mkt = s.m1[s.cur].c, long = p.side === 'long';
      const valid = l.key === 'sl' ? (long ? price < mkt : price > mkt) : (long ? price > mkt : price < mkt);
      if (valid) { p[l.key] = price; if (l.key === 'sl') { p.beAt = Math.abs(price - p.avg) <= tick * 2 ? price : null; if (p.initSl == null) p.initSl = price; } else if (p.initTp == null) p.initTp = price; }
      else toast('That price is already through the market');
    }
    if (done) paint();
  };
  chart.onTap = ({ price }) => { if (draft) { const d = price - draft.price; draft.price = E.roundTick(draft.price + d, tick); draft.sl = E.roundTick(draft.sl + d, tick); draft.tp = E.roundTick(draft.tp + d, tick); chart.lines = lines(); chart.draw(); } };

  function refresh(reset) {
    bars = visible();
    const before = bars.length - chart.bars.length;
    if (!reset && chart.offset > 6 && before > 0) chart.offset += before;
    chart.emas = s.show.ema ? [E.ema(bars, 50), E.ema(bars, 200)] : [];
    chart.tfSec = s.tf * 60; chart.bars = bars; chart.overlays = overlays();
    if (reset) { chart.offset = 4; chart.manual = null; }
    paint();
  }
  function paint() {
    chart.lines = lines(); chart.draw();
    const b = s.m1[s.cur], p = s.sim.pos, open = s.sim.open(b.c);
    clock.textContent = `${chart.fmtTime.call({ tz: chart.tz, hideDate: adv, tfSec: 60 }, b.t, true)}${s.done ? ' · closed' : ''}`;
    info.replaceChildren(
      h('div', {}, h('span', { class: 'k' }, p ? 'Open' : 'Position'), h('strong', { class: p ? (open >= 0 ? 'up' : 'down') : '' }, p ? money(open) : 'Flat')),
      h('div', {}, h('span', { class: 'k' }, 'Day'), h('strong', { class: s.sim.realized > 0 ? 'up' : s.sim.realized < 0 ? 'down' : '' }, money(s.sim.realized))),
      adv ? h('div', {}, h('span', { class: 'k' }, 'To floor'), h('strong', {}, money(buffer(state.prop, s.sim.realized + open)))) : h('div', {}, h('span', { class: 'k' }, 'Trades'), h('strong', {}, String(s.trades.length))));
    paintTrade();
  }
  function paintTrade() {
    const p = s.sim.pos, t = s.ticket, sp = spec(), risk = t.qty * t.slPts * sp.point;
    if (s.done) return trade.replaceChildren(h('button', { class: 'btn primary wide', onclick: summary }, 'Session summary'));
    if (draft) return trade.replaceChildren(h('button', { class: 'btn', onclick: () => { draft = null; paint(); } }, 'Cancel'), h('button', { class: `btn grow ${draft.side === 'long' ? 'buy' : 'sell'}`, onclick: () => submit(draft.side, draft) }, `Place ${draft.side === 'long' ? 'buy' : 'sell'} ${draft.type} · tap chart or drag`));
    trade.replaceChildren(
      p || s.sim.orders.length ? h('div', { class: 'manage' },
        p ? h('button', { class: 'btn small', onclick: () => { if ((p.side === 'long' ? s.m1[s.cur].c > p.avg : s.m1[s.cur].c < p.avg)) { p.sl = E.roundTick(p.avg, tick); p.beAt = p.sl; if (p.initSl == null) p.initSl = p.sl; paint(); } else toast('Price has to be in profit first'); } }, 'Stop to BE') : '',
        p && p.qty > 1 ? h('button', { class: 'btn small', onclick: () => { s.sim.close(Math.floor(p.qty / 2), s.sim.marketPrice(s.m1[s.cur], p.side), s.m1[s.cur].t, 'partial'); paint(); } }, 'Close half') : '',
        h('button', { class: 'btn small', onclick: () => { s.sim.flatten(s.m1[s.cur]); paint(); } }, p ? 'Flatten' : 'Cancel orders')) : '',
      h('button', { class: 'btn sell', onclick: () => enter('short') }, 'Sell'),
      h('button', { class: 'ticket', onclick: ticketSheet }, h('strong', {}, `${t.qty} ${sp.code}`), h('span', { class: risk > maxRisk() ? 'down' : '' }, `Risk ${money(risk)} · 1:${t.rr}${t.type === 'market' ? '' : ', ' + t.type}`)),
      h('button', { class: 'btn buy', onclick: () => enter('long') }, 'Buy'));
  }
  function ticketSheet() {
    pause();
    const t = s.ticket, out = h('p', { class: 'sub' });
    const num = (label, val, step, min, set) => { const i = h('input', { type: 'number', inputmode: 'decimal', value: val, step, min, oninput: () => { const v = parseFloat(i.value); if (v >= min) { set(v); upd(); } } });
      const bump = d => { i.value = Math.max(min, +((+i.value || 0) + d).toFixed(2)); set(+i.value); upd(); };
      return [h('label', { class: 'field' }, label), h('div', { class: 'stepper' }, h('button', { class: 'iconbtn', onclick: () => bump(-step) }, icon('minus')), i, h('button', { class: 'iconbtn', onclick: () => bump(step) }, icon('plus')))]; };
    const qtyBox = h('div'), draw = () => qtyBox.replaceChildren(...num('Contracts', t.qty, 1, 1, v => (t.qty = Math.floor(v))));
    const upd = () => { const sp = spec(), risk = t.qty * t.slPts * sp.point; out.textContent = `${sp.code} is $${sp.point} per point. Risk ${money(risk)}, target ${money(risk * t.rr)}. Your limit is ${money(maxRisk())}.`; paintTrade(); };
    draw();
    const close = sheet('Order ticket', h('div', {},
      h('label', { class: 'field' }, 'Contract size'), seg([[true, `Micro ${D.SYMBOLS[s.cfg.sym].micro.code}`], [false, `Mini ${D.SYMBOLS[s.cfg.sym].mini.code}`]], t.micro, v => { t.micro = v; upd(); }),
      qtyBox,
      h('button', { class: 'btn small', onclick: () => { t.qty = Math.max(1, Math.floor(maxRisk() / (t.slPts * spec().point))); draw(); upd(); } }, 'Size to my risk limit'),
      adv ? h('button', { class: 'btn small', onclick: () => { const n = bufferSize(state.prop, t.slPts, spec().point, s.sim.realized); if (!n) toast('The buffer is too small for this stop. Use micros or skip the trade.'); t.qty = Math.max(1, n); draw(); upd(); } }, 'Size to the buffer (10%)') : '',
      num('Stop distance (points)', t.slPts, tick * 4, tick, v => (t.slPts = E.roundTick(v, tick))),
      num('Target (R multiple)', t.rr, .5, .5, v => (t.rr = v)),
      h('label', { class: 'field' }, 'Order type'), seg([['market', 'Market'], ['limit', 'Limit'], ['stop', 'Stop']], t.type, v => { t.type = v; upd(); }),
      out, h('button', { class: 'btn primary wide', onclick: () => close() }, 'Done')));
    upd();
  }
  function enter(side) {
    pause();
    const t = s.ticket, px = s.m1[s.cur].c, dir = side === 'long' ? 1 : -1;
    if (s.cfg.strategy === 'dtr' && !s.macro) return askMacro(() => enter(side));
    const p = s.sim.pos;
    if (p && p.side === side && p.spec.code !== spec().code) return toast('Keep the same contract while a position is open');
    if (p && p.side !== side && p.spec.code !== spec().code) return toast(`Close your ${p.spec.code} position first`);
    if (p && p.side !== side) return submit(side, { type: 'market', price: px, sl: null, tp: null }, true);
    const off = t.type === 'market' ? 0 : (t.type === 'limit' ? -dir : dir) * t.slPts / 2;
    const price = E.roundTick(px + off, tick);
    const o = { side, type: t.type, price, sl: E.roundTick(price - dir * t.slPts, tick), tp: E.roundTick(price + dir * t.slPts * t.rr, tick) };
    if (t.type !== 'market') { draft = o; return paint(); }
    submit(side, o);
  }
  function submit(side, o, reducing) {
    const sp = spec(), qty = reducing ? Math.min(s.ticket.qty, s.sim.pos.qty) : s.ticket.qty, px = o.type === 'market' ? s.m1[s.cur].c : o.price;
    if (adv && !reducing) {
      const minute = D.etMin(s.m1[s.cur].t), held = s.sim.pos ? s.sim.pos.qty : 0, R = rulesOf(state.prop);
      const why = s.locked ? 'The daily loss guard stopped trading for today' : overSize(state.prop, qty + held, s.ticket.micro) ? `Over the ${R.minis} mini (${R.minis * 10} micro) limit` : inBlackout(minute) ? 'No new orders around the 08:30 and 14:00 releases' : '';
      if (why) { if (!s.locked) { violate(state.prop, why); save(); } return toast(why); }
    }
    if (!reducing) {
      const long = side === 'long', mkt = s.m1[s.cur].c;
      if (o.type === 'limit' && (long ? o.price >= mkt : o.price <= mkt)) return toast(`A ${long ? 'buy' : 'sell'} limit goes ${long ? 'below' : 'above'} the market`);
      if (o.type === 'stop' && (long ? o.price <= mkt : o.price >= mkt)) return toast(`A ${long ? 'buy' : 'sell'} stop goes ${long ? 'above' : 'below'} the market`);
      if (o.sl != null && (long ? o.sl >= px : o.sl <= px)) return toast('Stop is on the wrong side of the entry');
      if (o.tp != null && (long ? o.tp <= px : o.tp >= px)) return toast('Target is on the wrong side of the entry');
    }
    const place = (ticks) => {
      const pend = s.sim.orders.length;
      const checks = reducing ? [] : evaluate(s.cfg.strategy, s.m1, s.cur, { side, entry: px, sl: o.sl, tp: o.tp, riskUsd: o.sl == null ? null : Math.abs(px - o.sl) * sp.point * (qty + (s.sim.pos?.qty || 0)), maxRisk: maxRisk(), macro: s.macro, tradesToday: s.trades.length + pend, tick: D.SYMBOLS[s.cfg.sym].tick });
      s.sim.place({ side, type: o.type, price: o.price, qty, spec: sp, sl: o.sl, tp: o.tp, meta: { checks, grade: grade(checks), ticks } }, s.m1[s.cur]);
      draft = null; paint();
      if (beg && !reducing) showChecks(checks);
    };
    if (s.cfg.level !== 'intermediate' || reducing) return place();
    const ticks = STRATEGIES[s.cfg.strategy].check.map(() => false);
    const close = sheet('Pre-trade checklist', h('div', {},
      h('p', { class: 'sub' }, 'Tick only what you can actually see. It is graded against the chart.'),
      STRATEGIES[s.cfg.strategy].check.map((c, i) => h('label', { class: 'check' }, h('input', { type: 'checkbox', onchange: e => (ticks[i] = e.target.checked) }), h('span', {}, c))),
      h('button', { class: `btn wide ${side === 'long' ? 'buy' : 'sell'}`, onclick: () => { close(); place(ticks); } }, `Place ${side === 'long' ? 'buy' : 'sell'}`),
      h('button', { class: 'btn wide', onclick: () => close() }, 'Pass on this trade')));
  }
  const checkList = checks => h('ul', { class: 'checks' }, checks.map(c => h('li', { class: c.ok ? 'ok' : 'no' }, icon(c.ok ? 'check' : 'x', 16), h('div', {}, c.label, c.detail ? h('small', {}, c.detail) : ''))));
  const showChecks = checks => sheet(`Setup check: ${grade(checks)}%`, h('div', {}, checkList(checks), h('p', { class: 'sub' }, 'Automated checks approximate the rules. Judgment calls such as POI quality are still yours.')));

  function askMacro(then) {
    const close = sheet('Declare your macro', h('div', {}, h('p', { class: 'sub' }, 'DTR starts with your own higher-timeframe read. Check the D and 4H charts first, then commit for the session.'),
      h('div', { class: 'two' }, h('button', { class: 'btn sell', onclick: () => { s.macro = 'down'; close(); then?.(); } }, 'Bearish, shorts only'), h('button', { class: 'btn buy', onclick: () => { s.macro = 'up'; close(); then?.(); } }, 'Bullish, longs only'))));
  }
  // advance the market
  function advance(one) {
    if (s.done) return false;
    const bk = D.bucketKey(s.m1[s.cur].t, s.tf), before = s.trades.length, had = !!s.sim.pos;
    let first = true;
    while (s.cur < s.end) {
      // finish the forming candle, or build the next one if it is already complete
      const next = D.bucketKey(s.m1[s.cur + 1].t, s.tf);
      if (!one && !first && next !== D.bucketKey(s.m1[s.cur].t, s.tf)) break;
      s.cur++; first = false; s.sim.onBar(s.m1[s.cur]);
      if (adv) {
        const worst = s.sim.realized + (s.sim.pos ? s.sim.open(s.sim.pos.side === 'long' ? s.m1[s.cur].l : s.m1[s.cur].h) : 0);
        if (buffer(state.prop, worst) <= 0) { s.sim.flatten(s.m1[s.cur], 'drawdown'); violate(state.prop, 'Trailing drawdown hit'); state.prop.status = 'failed'; s.breached = true; finish(); toast('Trailing drawdown hit. Attempt failed.'); break; }
        if (!s.locked && worst <= -rulesOf(state.prop).daily) { s.sim.flatten(s.m1[s.cur], 'daily guard'); s.locked = true; violate(state.prop, 'Daily loss guard reached'); toast('Daily loss guard reached. No more trades today.'); break; }
      }
      if (one || s.trades.length !== before || had !== !!s.sim.pos) break;
    }
    if (s.cur >= s.end && !s.done) finish();
    refresh();
    return s.trades.length === before && had === !!s.sim.pos && !s.done;
  }
  function play() { if (s.done) return; timer = setInterval(() => { if (!advance(true)) pause(); }, 1000 / speed); playBtn.replaceChildren(icon('pause')); }
  function pause() { clearInterval(timer); timer = null; playBtn.replaceChildren(icon('play')); }
  function finish() {
    if (s.done) return;
    pause(); s.sim.flatten(s.m1[s.cur], 'session end'); s.done = true; draft = null;
    if (adv) { if (s.breached) { state.prop.balance = Math.round((state.prop.balance + s.sim.realized) * 100) / 100; state.prop.pnl.push(Math.round(s.sim.realized * 100) / 100); } else endDay(state.prop, s.sim.realized); save(); }
    if (!s.trades.length) logRep(null, true, 'replay');
    paint(); setTimeout(summary, 50);
  }
  function summary() {
    const d = s.daily[s.di], net = s.sim.realized;
    const close = sheet('Session summary', h('div', {},
      h('div', { class: 'result' }, h('div', { class: `big ${net > 0 ? 'up' : net < 0 ? 'down' : ''}` }, money(net)), h('p', { class: 'sub' }, `${s.cfg.sym} · ${s.day} · ${s.trades.length} trade${s.trades.length === 1 ? '' : 's'}${d.spike ? ' · 8:30 release spike day' : ''}`)),
      d.spike && s.cfg.strategy === 'm15' && s.trades.length ? h('p', { class: 'warn' }, 'This session had a large 8:30 release spike. The M15 playbook says to skip CPI, NFP and FOMC sessions, so check the calendar.') : '',
      adv ? h('p', {}, `Attempt ${state.prop.status}: balance ${money(state.prop.balance)}, floor ${money(floor(state.prop))}. ${state.prop.status === 'active' ? blockers(state.prop).join(', ') : ''}`) : '',
      adv ? h('a', { class: 'btn wide', href: '#/prop', onclick: () => { close(); session = null; } }, 'Prop account') : '',
      s.trades.length ? s.trades.map((t, i) => h('details', { class: 'card' }, h('summary', {}, `${i + 1}. ${t.side} ${t.qty} ${t.code} ${money(t.net)}${t.r === null ? '' : ` · ${t.r}R`}${t.checks?.length ? ` · rules ${t.grade}%` : ''}`), t.checks?.length ? checkList(t.checks) : '')) : h('p', {}, 'No trades. Standing aside is a valid result when the setup is not there.'),
      h('button', { class: 'btn wide', onclick: () => { close(); s.show = { sessions: true, levels: true, structure: true, fvg: true, ob: true }; chart.hideDate = false; refresh(); toast('Overlays on. Scroll back and review.'); } }, 'Review on chart'),
      h('button', { class: 'btn primary wide', onclick: () => { close(); session = null; location.hash = '#/replay'; } }, 'New session')));
  }
  function menu() {
    pause();
    const names = { sessions: 'Sessions and ranges', levels: 'Previous day high and low', structure: 'BOS, CHoCH and sweeps', fvg: 'Fair value gaps', ob: 'Order blocks', or: 'Opening range', mid: 'M30 midpoints', ema: '50 and 200 EMA' };
    const locked = adv && !s.done;
    const close = sheet('Chart and session', h('div', {},
      locked ? h('p', { class: 'sub' }, 'Advanced mode: only EMAs are available. Mark your own levels.') : '',
      s.cfg.level === 'intermediate' && !s.done ? h('p', { class: 'sub' }, `Turning an overlay on counts as a hint (${s.hints} so far).`) : '',
      Object.entries(names).filter(([k]) => !locked || k === 'ema').map(([k, label]) => h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: !!s.show[k], onchange: e => { s.show[k] = e.target.checked; if (e.target.checked && k !== 'ema' && s.cfg.level === 'intermediate') s.hints++; refresh(); } }), h('span', {}, label))),
      !s.done ? h('button', { class: 'btn wide', onclick: () => { close(); finish(); } }, 'End session now') : ''));
  }
  function coach() {
    pause();
    const { m1, cur } = s, b = m1[cur], now = ptm(b.t);
    const t = (tf, n) => E.trend(D.aggregate(m1, tf, Math.max(0, cur - tf * 200), cur + 1), n);
    const word = v => v === 'up' ? 'up' : v === 'down' ? 'down' : 'not clear';
    const reads = [`Yesterday closed ${s.daily[s.di - 1].c > s.daily[s.di - 1].o ? 'above' : 'below'} its open.`, `4H structure: ${word(t(240, 1))}. 1H: ${word(t(60, 2))}. 15m: ${word(t(15, 2))}.`];
    const k = s.cfg.strategy;
    if (k === 'orb') { const or = E.openingRange(m1.slice(s.dayStart, cur + 1), D.etMin, 570, 15); reads.push(now < 570 ? 'Wait for 09:30 ET. Nothing to do yet.' : now < 585 ? 'The opening range is still forming. Do not trade inside it.' : `Range ${or.l.toFixed(dec)} to ${or.h.toFixed(dec)}. You need a candle close outside it.`); }
    if (k === 'm15') reads.push(now >= 120 && now < 600 ? 'Inside the execution window.' : 'Outside the 02:00 to 10:00 ET window.', 'Trade only with the M15 trend: wait for a sweep or POI, then an M1 CHoCH or BOS.');
    if (k === 'dtr') reads.push(s.macro ? `Your macro: ${s.macro === 'up' ? 'bullish' : 'bearish'}.` : 'Declare your macro first.', 'Find a significant aligned M30 candle, mark its body midpoint, then wait for M3 displacement and a completed 0.50 touch.');
    if (k === 'mslsd') reads.push('Order of operations: bias, liquidity sweep, zone, lower-timeframe CHoCH. Missing one means no trade.');
    sheet('Coach', h('div', {}, reads.map(r => h('p', {}, r)), h('h4', {}, 'Checklist'), h('ul', { class: 'plain' }, STRATEGIES[k].check.map(c => h('li', {}, c))), k === 'dtr' && !s.macro ? h('button', { class: 'btn wide', onclick: () => askMacro() }, 'Declare macro') : ''));
  }
  function paintTools() { tools.replaceChildren(toolbar(chart)); }
  controls.replaceChildren(
    h('button', { class: 'btn small', onclick: () => { pause(); advance(true); } }, '+1 min'),
    h('button', { class: 'btn small grow', onclick: () => { pause(); advance(false); } }, icon('step', 16), ' Next candle'),
    playBtn,
    h('select', { 'aria-label': 'Speed', onchange: e => { speed = +e.target.value; if (timer) { pause(); play(); } } }, [[1, '1x'], [4, '4x'], [15, '15x'], [60, '60x']].map(([v, l]) => h('option', { value: v, selected: v === speed }, l))));
  root.append(h('div', { class: 'session' },
    h('header', { class: 'subhead' }, h('a', { class: 'iconbtn', href: '#/replay', 'aria-label': 'Back' }, icon('back')),
      h('div', { class: 'grow' }, h('div', { class: 'title' }, `${s.cfg.sym} · ${STRATEGIES[s.cfg.strategy].name}`), clock),
      !adv ? h('button', { class: 'btn small', onclick: coach }, beg ? 'Coach' : 'Rules') : '',
      h('button', { class: 'iconbtn', 'aria-label': 'Overlays and session menu', onclick: menu }, icon('layers'))),
    tfRow, chartEl, h('div', { class: 'dock' }, tools, controls, info, trade)));
  paintTools(); refresh(true);
  if (s.cfg.strategy === 'dtr' && !s.macro && !s.done && !s.asked) { s.asked = true; setTimeout(() => toast('Read D and 4H, then declare your macro on your first order'), 300); }
  const key = e => { if (e.target.closest?.('input,select')) return; if (e.key === 'ArrowRight') { pause(); advance(false); } if (e.key === ' ') { e.preventDefault(); timer ? pause() : play(); } };
  addEventListener('keydown', key);
  return () => { pause(); chart.destroy(); removeEventListener('keydown', key); };
}
