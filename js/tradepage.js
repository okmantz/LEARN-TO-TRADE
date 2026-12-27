// One backtest trade, fully marked up: the higher timeframe setup, the entry and management chart,
// and the rule checklist. Tap a rule to see only what that rule looked at.
import { h, icon, head, seg, state } from './ui.js';
import * as D from './data.js';
import { wall } from './data.js';
import { Chart } from './chart.js';
import { GUIDES } from './guides.js';
import { netUsd, netR } from './btstats.js';
import { CHARTS, TF_NAME, buildMarkup, place, exitName } from './trademarkup.js';

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const money = v => `${v < 0 ? '-' : '+'}$${Math.round(Math.abs(v)).toLocaleString('en-US')}`;
const inR = v => `${v > 0 ? '+' : ''}${v.toFixed(Math.abs(v) < 10 ? 2 : 1)}R`;
const nice = d => `${MON[+d.slice(5, 7) - 1]} ${+d.slice(8)}, ${d.slice(0, 4)}`;
const clock = (t, tz) => { const d = new Date((wall(t) - (tz === 'CT' ? 3600 : 0)) * 1000); return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')} ${tz}`; };
const COLORS = { entry: '#7d8799', sl: '#d65a68', tp: '#2aa57c', be: '#d8c49a' };

export function tradePage(root, { key, sym, n, trades }) {
  const tz = state.settings.tz, dec = sym === 'GC' ? 1 : 2, t = trades[n], spec = D.SYMBOLS[sym];
  const usd = netUsd(t, sym, 'mini'), R = netR(t, sym, 'mini'), plannedR = Math.abs(t.tp - t.entry) / t.risk;
  const go = k => { location.hash = `#/backtest/${key}/${sym}/${k + 1}`; };
  const charts = [];
  let dead = false, focus = null, marks = null;

  // one input per pager: an element can only sit in one place
  const jump = () => h('input', { type: 'number', min: 1, max: trades.length, inputmode: 'numeric', 'aria-label': 'Trade number', value: n + 1,
    onchange: e => { const v = Math.round(+e.target.value); if (v >= 1 && v <= trades.length) go(v - 1); } });
  const pager = () => h('div', { class: 'tp-pager' },
    h('button', { class: 'btn small', disabled: n === 0, onclick: () => go(n - 1) }, icon('back', 16), 'Earlier'),
    h('label', {}, jump(), `of ${trades.length.toLocaleString('en-US')}`),
    h('button', { class: 'btn small', disabled: n === trades.length - 1, onclick: () => go(n + 1) }, 'Later', icon('next', 16)));

  const fact = (k, v, sub) => h('div', {}, h('span', {}, k), h('strong', {}, v), sub ? h('em', {}, sub) : '');
  const slots = h('div', {}, h('div', { class: 'loading' }, 'Rebuilding the setup'));
  root.append(h('div', { class: `themed sc-${key}` },
    head(`${GUIDES[key].name} trade`, `${sym}, ${nice(t.day)}. Every level the rules used, drawn on the candles.`, `#/backtest/${key}/${sym}`),
    pager(),
    h('div', { class: `card tp-result ${usd > 0 ? 'up' : 'down'}` },
      h('div', { class: 'tp-head' }, h('span', { class: `tp-side ${t.side > 0 ? 'up' : 'down'}` }, t.side > 0 ? 'Long' : 'Short'), h('strong', {}, inR(R)), h('span', {}, `${money(usd)} on 1 ${spec.mini.code}`)),
      h('div', { class: 'tp-facts' },
        fact('Entry', t.entry.toFixed(dec), clock(t.t + 60, tz)),
        fact('Stop', t.sl.toFixed(dec), `${t.risk.toFixed(dec)} points`),
        fact('Target', t.tp.toFixed(dec), `${plannedR.toFixed(1)}R planned`),
        fact('Exit', t.exit.toFixed(dec), `${exitName(t)}, ${clock(t.tExit + 60, tz)}`),
        fact('Best it got', `${(t.mfe ?? 0).toFixed(2)}R`, 'in your favor'),
        fact('Worst it got', `${(t.mae ?? 0).toFixed(2)}R`, 'against you')),
      t.partial ? h('p', { class: 'sub' }, 'Half came off at the halfway point, so dollars and R are the average per contract.') : ''),
    slots));

  (async () => {
    const m1 = await D.loadWindow(sym, t.day, 3);
    const daily = key === 'orb' ? await D.loadDaily(sym) : null;
    if (dead) return;
    marks = buildMarkup(key, m1, t, spec.tick);
    if (!marks) return slots.replaceChildren(h('p', {}, 'The candles for this trade are not in the saved data.'));
    draw(m1, daily);
  })().catch(e => { console.error(e); slots.replaceChildren(h('p', {}, 'This month of candles is not saved on this device yet. Connect once and it stays.')); });

  function draw(m1, daily) {
    const cfg = CHARTS[key];
    const series = tf => tf === 1440 ? daily.days.map(d => ({ t: d.t, o: d.o, h: d.h, l: d.l, c: d.c, v: d.v })) : tf === 1 ? m1 : D.aggregate(m1, tf);
    const shown = (tf, where) => marks.rules.filter(r => !focus || r.id === focus).flatMap(r => r.items).filter(o => o.on === where || o.on === tf);

    function panel(where, title, note) {
      let tf = where === 'entry' ? cfg.entry : cfg.context[0], chart = null, wide = false;
      const el = h('div', { class: 'chart tp-chart' });
      const paint = () => {
        const own = shown(tf, where);
        // entry, stop target arrows belong on the entry chart; the setup chart only needs the three levels
        chart.overlays = place(chart, where === 'entry' ? [...own, ...marks.marks] : tf === 1440 || tf === 240 ? own : [...own, marks.marks[0]]);
        chart.draw();
      };
      const frame = () => {
        const all = series(tf), at = x => { let lo = 0, hi = all.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (all[m].t <= x) lo = m; else hi = m - 1; } return lo; };
        const a = tf === 1440 ? Math.max(0, all.findIndex(b => D.tradingDay(b.t) >= t.day)) : at(t.t), z = tf === 1440 ? a : at(t.tExit);
        // reach back far enough to include where each zone, leg and sweep started, within reason
        // (the M30 area on the entry chart is a band across the screen, so its old start does not count)
        const anchors = where === 'entry' ? ['box', 'glow', 'arrow'] : ['box', 'zone', 'mark', 'focus', 'arrow'];
        const starts = shown(tf, where).filter(o => anchors.includes(o.kind)).map(o => at(o.t));
        const back = where === 'entry' ? [36, 200] : [44, 120];
        const from = Math.max(0, Math.min(a - back[0], Math.max(a - back[1], Math.min(...starts, a) - 8)));
        const view = all.slice(from, z + (where === 'entry' ? 14 : 8));
        chart?.destroy();
        chart = new Chart(el, { decimals: dec, tz, scrollPage: true, minBw: .8 });
        charts.push(chart);
        chart.tfSec = tf * 60; chart.bars = view; chart.pad = .12;
        // a distant target would flatten the candles: pin its tag to the edge instead, unless it was reached
        const near = where !== 'entry' || Math.abs(t.tp - t.entry) <= t.risk * 4 || t.result === 'target';
        chart.lines = tf === 1440 || tf === 240 ? [] : marks.levels.filter(l => where === 'entry' || l.key !== 'be').map(l => ({ key: l.key === 'be' ? 'note' : l.key, from: a - from, price: l.price, color: COLORS[l.key], pin: l.key === 'tp' && !near, label: l.key === 'tp' && !near ? `Target ${plannedR.toFixed(1)}R away` : l.label, fit: l.key === 'entry' || l.key === 'sl' || (l.key === 'tp' && near), dash: l.key !== 'entry' }));
        const room = chart.pw || 320;
        chart.bw = Math.max(wide ? .8 : where === 'entry' ? 4.5 : 3, Math.min(13, room / (view.length + 4)));
        // if it does not all fit, keep the trade itself in view
        chart.offset = Math.max(3, view.length - 1 - (z - from) - Math.floor(room / chart.bw * .25));
        if (view.length * chart.bw <= room) chart.offset = 3;
        paint();
      };
      const tfs = where === 'entry' ? [] : cfg.context;
      const node = h('section', { class: 'tp-panel' },
        h('div', { class: 'tp-title' }, h('div', {}, h('h2', {}, title), h('p', { class: 'sub' }, note)),
          h('button', { class: 'btn small', onclick: e => { wide = !wide; e.currentTarget.textContent = wide ? 'Close up' : 'Show all'; frame(); } }, 'Show all')),
        tfs.length > 1 ? seg(tfs.map(x => [x, TF_NAME[x]]), tf, v => { tf = v; frame(); }) : '',
        el);
      return { node, frame };
    }

    const entry = panel('entry', `${TF_NAME[cfg.entry]} entry and exit`, cfg.entryNote);
    const context = panel('context', `${cfg.context.map(x => TF_NAME[x]).join(' and ')} setup`, cfg.contextNote);
    const list = h('div', { class: 'tp-rules' });
    const rules = () => list.replaceChildren(
      h('button', { class: `tp-rule all${focus ? '' : ' on'}`, onclick: () => pick(null) }, 'Show every mark'),
      ...marks.rules.map((r, i) => h('button', { class: `tp-rule${focus === r.id ? ' on' : ''}${r.pass ? '' : ' fail'}`, 'aria-pressed': String(focus === r.id), onclick: () => pick(focus === r.id ? null : r.id) },
        h('i', {}, String(i + 1)), h('div', {}, h('strong', {}, r.label), r.detail ? h('span', {}, r.detail) : ''))));
    const pick = id => { focus = id; charts.splice(0).forEach(c => c.destroy()); context.frame(); entry.frame(); rules(); };

    const moves = (t.ev || []).map(([at, kind, price]) => [at, kind === 'half' ? 'Half taken off' : kind === 'be' ? 'Stop moved to entry' : 'Stop trailed', price]);
    const timeline = [[t.t, 'Every rule passed, entered', t.entry], ...moves, [t.tExit, exitName(t), t.exit]];

    slots.replaceChildren(context.node, entry.node,
      h('h2', { class: 'section' }, 'Why this was a setup'), h('p', { class: 'sub' }, 'Tap a rule to show only what it looked at.'), list,
      ...marks.found.map(x => h('p', { class: 'sub' }, x)),
      h('h2', { class: 'section' }, 'What happened'),
      h('ol', { class: 'tp-time' }, timeline.map(([at, what, price]) => h('li', {}, h('time', {}, clock(at + 60, tz)), h('span', {}, what), h('strong', {}, price.toFixed(dec))))),
      pager());
    rules(); context.frame(); entry.frame();
  }

  const keys = e => {
    if (/INPUT|TEXTAREA|SELECT|CANVAS/.test(e.target.tagName)) return;
    if (e.key === 'ArrowLeft' && n > 0) go(n - 1); else if (e.key === 'ArrowRight' && n < trades.length - 1) go(n + 1);
  };
  addEventListener('keydown', keys);
  return () => { dead = true; removeEventListener('keydown', keys); charts.forEach(c => c.destroy()); };
}
