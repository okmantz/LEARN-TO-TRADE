// The trade viewer: any backtest trade on any timeframe, drawn with a long/short position tool and every
// level its rules used. Tap a rule to see only what that rule looked at; tap another trade to open it.
import { h, icon, seg, state } from './ui.js';
import * as D from './data.js';
import { wall } from './data.js';
import { Chart } from './chart.js';
import { controls, expander } from './tools.js';
import { markTools, attachMarks, storedDrawings } from './markbar.js';
import { GRADES } from './grade.js';
import { netUsd, netR, isFlat } from './btstats.js';
import { zoneHistory } from './dtr.js';
import { CHARTS, VIEWS, TF_NAME, buildMarkup, itemsFor, tfForRule, place, exitName } from './trademarkup.js';

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const money = v => `${v < 0 ? '-' : '+'}$${Math.round(Math.abs(v)).toLocaleString('en-US')}`;
const inR = v => `${v > 0 ? '+' : ''}${v.toFixed(Math.abs(v) < 10 ? 2 : 1)}R`;
const nice = d => `${MON[+d.slice(5, 7) - 1]} ${+d.slice(8)}, ${d.slice(0, 4)}`;
const clock = (t, tz) => { const d = new Date((wall(t) - (tz === 'CT' ? 3600 : 0)) * 1000); return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')} ${tz}`; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const FILTERS = [['all', 'All'], ['win', 'Winners'], ['loss', 'Losers'], ['even', 'Even']];
export const toneOf = (t, sym) => (isFlat(t) ? 'flat' : netUsd(t, sym, 'mini') > 0 ? 'up' : 'down');

export function tradeViewer(root, { key, sym, trades, n, size = 'mini', onChange }) {
  const tz = state.settings.tz, dec = sym === 'GC' ? 1 : 2, spec = D.SYMBOLS[sym], cfg = CHARTS[key], views = VIEWS[key];
  let t, marks, m1, zones = [], daily = null, month = '', tf = cfg.entry, focus = null, filter = 'all', showMarks = true, showOthers = true;
  let chart = null, unfull = null, dead = false, token = 0, grade = 'all', history2 = [];

  const usdOf = x => netUsd(x, sym, size), rOf = x => netR(x, sym, size);
  const inGrade = x => grade === 'all' || x.meta?.grade === grade;
  const pool = () => trades.filter(x => inGrade(x) && (filter === 'all' || ({ win: 'up', loss: 'down', even: 'flat' })[filter] === toneOf(x, sym)));
  const next = d => { const p = pool(); return d > 0 ? p.find(x => x.n > n) : [...p].reverse().find(x => x.n < n); };

  const filters = h('div', { class: 'chips tv-filters' }), pager = h('div', { class: 'tp-pager' }), result = h('div'), tfBar = h('div');
  const chartEl = h('div', { class: 'chart tp-chart' }), toggles = h('div', { class: 'tv-toggles' });
  const toolsHost = h('div');
  const box = h('div', { class: 'tv-box' }, tfBar, chartEl, toolsHost, toggles);
  const below = h('div'), msg = h('p', { class: 'sub', role: 'status' });
  root.append(filters, pager, result, msg, box, below);

  function paintNav() {
    filters.replaceChildren(...FILTERS.map(([v, label]) => h('button', { class: v === filter ? 'on' : '', 'aria-pressed': String(v === filter), onclick: () => {
      filter = v; if (v !== 'all' && toneOf(t, sym) !== ({ win: 'up', loss: 'down', even: 'flat' })[v]) { const x = next(-1) || next(1); if (x) return go(x.n); } paintNav(); } }, label)));
    const num = h('input', { type: 'number', min: 1, max: trades.length, inputmode: 'numeric', 'aria-label': 'Trade number', value: n + 1,
      onchange: e => { const v = Math.round(+e.target.value); if (v >= 1 && v <= trades.length) go(v - 1); } });
    const date = h('input', { type: 'date', class: 'tv-date', 'aria-label': 'Jump to date', min: trades[0].day, max: trades[trades.length - 1].day, value: t.day,
      onchange: e => { const d = e.target.value; if (!d) return; const x = pool().find(v => v.day >= d) || pool().at(-1); if (x) go(x.n); } });
    const arrow = (d, label, ic) => h('button', { class: 'btn small', disabled: !next(d), 'aria-label': label, onclick: () => { const x = next(d); if (x) go(x.n); } }, icon(ic, 18));
    pager.replaceChildren(arrow(-1, 'Earlier trade', 'back'),
      h('div', { class: 'tv-which' }, h('label', {}, 'Trade', num, `of ${trades.length.toLocaleString('en-US')}`), date),
      arrow(1, 'Later trade', 'next'));
  }

  function paintResult() {
    const usd = usdOf(t), R = rOf(t), planned = Math.abs(t.tp - t.entry) / t.risk;
    const fact = (k, v, sub) => h('div', {}, h('span', {}, k), h('strong', {}, v), h('em', {}, sub));
    result.replaceChildren(h('div', { class: `card tp-result ${usd > 0 ? 'up' : 'down'}` },
      h('div', { class: 'tp-head' }, h('span', { class: `tp-side ${t.side > 0 ? 'up' : 'down'}` }, t.side > 0 ? 'Long' : 'Short'), h('strong', {}, inR(R)), h('span', {}, `${money(usd)} on 1 ${spec[size].code} · ${nice(t.day)}`)),
      h('div', { class: 'tp-facts' },
        fact('Entry', t.entry.toFixed(dec), clock(t.t + 60, tz)),
        fact('Stop', t.sl.toFixed(dec), `${t.risk.toFixed(dec)} points`),
        fact('Target', t.tp.toFixed(dec), `${planned.toFixed(1)}R planned`),
        fact('Exit', t.exit.toFixed(dec), `${exitName(t)}, ${clock(t.tExit + 60, tz)}`),
        fact('Best it got', `${(t.mfe ?? 0).toFixed(2)}R`, 'in your favor'),
        fact('Worst it got', `${(t.mae ?? 0).toFixed(2)}R`, 'against you')),
      t.partial ? h('p', { class: 'sub' }, 'Half came off at the halfway point, so dollars and R are the average per contract.') : ''));
  }

  const series = x => (x === 1440 ? daily.days.map(d => ({ t: d.t, o: d.o, h: d.h, l: d.l, c: d.c, v: d.v })) : x === 1 ? m1 : D.aggregate(m1, x));
  let bars = [];
  const position = (x, active) => {
    const long = x.side > 0;
    return { kind: 'pos', t: x.t, t2: x.tExit, entry: x.entry, sl: x.sl, tp: x.tp, exit: x.exit, long, active, tone: toneOf(x, sym), ref: x,
      text: active ? { tp: `TP ${(Math.abs(x.tp - x.entry) / x.risk).toFixed(1)}R`, sl: `SL ${x.risk.toFixed(dec)} pts`, entry: `${x.meta?.grade ? x.meta.grade + ' ' : ''}${long ? 'Long' : 'Short'}`, exit: `${x.result === 'target' ? 'Target hit' : exitName(x)} ${inR(rOf(x))}` } : { short: tf <= cfg.entry * 5 ? inR(rOf(x)) : '' } };
  };

  // every M30 zone, from the candle that made it until a close beyond its open ended it
  function slabs() {
    if (key !== 'dtr' || !showMarks || tf > 240 || (focus && focus !== 'mid')) return [];
    const mine = t.meta?.zone?.[0];
    return zones.filter(z => z.t !== mine).map(z => ({ kind: 'zone', t: z.t, t2: z.end ?? bars[bars.length - 1].t, bot: Math.min(z.o, z.c), top: Math.max(z.o, z.c), mid: z.mid, soft: true }));
  }
  // the body fib of the other DTR trades on screen, so each one can be read on the entry charts
  function fibs(others) {
    if (key !== 'dtr' || !showMarks || focus || tf > 5) return [];
    return others.flatMap(({ ref: x }) => {
      if (!x.meta?.leg) return [];
      const [t0, , o, c] = x.meta.leg;
      return [[o, '1', 'ink'], [(o + c) / 2, '0.50', 'accent'], [c, '0', 'ink']].map(([price, label, color]) => ({ kind: 'seg', t: t0, t2: x.tExit, price, label: `Fib ${label}`, color }));
    });
  }
  function overlays() {
    const end = t.tExit + tf * 60 * 8;
    // levels stop shortly after the trade, so one trade's marks do not run across the next
    const own = showMarks ? itemsFor(marks, key, tf, focus).map(o => (['seg', 'box', 'zone'].includes(o.kind) && o.t2 === undefined ? { ...o, t2: end } : o)) : [];
    // stop moves, the half-off and trail marks; entry and exit belong to the position tool
    const moves = showMarks && tf <= cfg.entry * 5 ? marks.marks.filter(o => (o.kind === 'seg' && t.ev.length) || (o.kind === 'arrow' && /Half|Stop to|Trail/.test(o.label))) : [];
    const a = bars[0].t, z = bars[bars.length - 1].t;
    const others = showOthers ? trades.filter(x => x.n !== n && x.t >= a && x.t <= z).map(x => position(x, false)) : [];
    return [...slabs(), ...others, ...fibs(others), ...own, position(t, true), ...moves];
  }
  function paint() { chart.overlays = place(chart, overlays()); chart.draw(); }

  function frame(keep = null) {
    const all = series(tf);
    const at = x => { let lo = 0, hi = all.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (all[m].t <= x) lo = m; else hi = m - 1; } return lo; };
    const day = tf === 1440 ? Math.max(0, all.findIndex(b => D.tradingDay(b.t) >= t.day)) : 0;
    bars = tf === 1440 && !keep ? all.slice(Math.max(0, day - 200), day + 30) : all;
    const a = tf === 1440 ? (keep ? day : Math.min(day, 200)) : at(t.t), z = tf === 1440 ? a : at(t.tExit);
    unfull?.(); const wasFull = box.classList.contains('chart-full');
    if (chart) history2 = chart.history;
    chart?.destroy();
    chart = new Chart(chartEl, { decimals: dec, tz, scrollPage: true, minBw: .8, drawings: storedDrawings(sym) });
    chart.history = history2; attachMarks(chart, key);
    chart.tfSec = tf * 60; chart.bars = bars; chart.pad = .14; chart.hideLast = true;
    const far = Math.abs(t.tp - t.entry) > t.risk * 8 && t.result !== 'target';
    chart.lines = [['entry', t.entry, '#7d8799'], ['sl', t.sl, '#d65a68'], ['tp', t.tp, '#2aa57c']].map(([k, price, color]) => ({ key: 'tag-' + k, price, color, tagOnly: true, fit: tf !== 1440 && !(k === 'tp' && far) }));
    controls(chart); unfull = expander(box, chart);
    toolsHost.replaceChildren(markTools(chart, () => ({ key, sym, m1, blind: false })));
    controls(chart); unfull = expander(box, chart);
    if (wasFull) chart.ctrlEl.lastChild.click();
    chart.onTap = ({ i, price }) => {
      const hit = chart.overlays.find(o => o.kind === 'pos' && !o.active && i >= o.from - 2 && i <= (o.to ?? o.from) + 2 && price >= Math.min(o.sl, o.tp) && price <= Math.max(o.sl, o.tp));
      if (hit) go(hit.ref.n);
    };
    // open on the trade, reaching back far enough to see where its zones and leg began
    // a DTR level can be days old: the M30 chart reaches back to the candle that made it
    const wide = key === 'dtr' && tf === 30;
    const starts = itemsFor(marks, key, tf, focus).filter(o => ['box', 'glow', 'arrow', 'zone'].includes(o.kind)).map(o => at(o.t)).filter(i => tf !== 1440 && a - i < (wide ? 620 : 160) && i <= a);
    const from = Math.min(a - 28, ...starts.map(i => i - 6)), to = z + 12, W = chart.pw || 300;
    chart.bw = clamp(W / (to - from), wide ? 1.1 : 3.4, 12);
    const room = W / chart.bw, right = to - from <= room ? to : Math.max(a + Math.round(room * .45), Math.min(to, a + Math.round(room * .55)));
    chart.offset = right - (bars.length - 1);
    if (keep) chart.keepAt(keep); // the same dates and times stay on screen
    paint();
  }

  function paintBars() {
    tfBar.replaceChildren(seg(views.tfs.map(x => [x, TF_NAME[x] || (x === 60 ? '1H' : `${x}m`)]), tf, async v => {
      const win = chart?.anchor() ?? null; tf = v;
      // scrolled past the candles loaded for this trade: fetch those months first
      if (win && m1.length && (win.t0 < m1[0].t || win.t1 > m1.at(-1).t + 3600)) {
        const more = await D.loadRange(sym, Math.min(win.t0, m1[0].t), Math.max(win.t1, m1.at(-1).t));
        if (dead) return;
        if (more.length) { m1 = more; month = ''; zones = key === 'dtr' ? zoneHistory(m1) : []; }
      }
      frame(win);
    }));
    const flip = (label, on, set) => h('button', { class: `btn small${on ? ' on' : ''}`, 'aria-pressed': String(on), onclick: () => { set(!on); paintBars(); paint(); } }, label);
    toggles.replaceChildren(flip('Strategy marks', showMarks, v => (showMarks = v)), flip('Other trades', showOthers, v => (showOthers = v)),
      h('button', { class: 'btn small', onclick: () => frame() }, 'Center trade'),
      h('a', { class: 'btn small', href: `#/mark/${key}/${sym}/${t.t}` }, 'Open full chart'));
  }

  function paintBelow() {
    const pick = id => { focus = id; showMarks = true; tf = id ? tfForRule(marks, key, id, tf) : tf; paintBars(); frame(); paintBelow(); if (id) box.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); };
    const moves = (t.ev || []).map(([at, kind, price]) => [at, kind === 'half' ? 'Half taken off' : kind === 'be' ? 'Stop moved to entry' : 'Stop trailed', price]);
    const timeline = [[t.t, marks.mismatch ? 'Entered (marks rebuilt with current rules differ from the saved trade)' : 'Every rule passed, entered', t.entry], ...moves, [t.tExit, exitName(t), t.exit]];
    below.replaceChildren(
      h('h2', { class: 'section' }, 'Why this was a setup'), h('p', { class: 'sub' }, 'Tap a rule to show only what it looked at.'),
      h('div', { class: 'tp-rules' }, h('button', { class: `tp-rule all${focus ? '' : ' on'}`, onclick: () => pick(null) }, 'Show every mark'),
        marks.rules.map((r, i) => h('button', { class: `tp-rule${focus === r.id ? ' on' : ''}${r.pass ? '' : ' fail'}`, 'aria-pressed': String(focus === r.id), onclick: () => pick(focus === r.id ? null : r.id) },
          h('i', {}, String(i + 1)), h('div', {}, h('strong', {}, r.label), r.detail ? h('span', {}, r.detail) : '')))),
      ...marks.found.map(x => h('p', { class: 'sub' }, x)),
      h('h2', { class: 'section' }, 'What happened'),
      h('ol', { class: 'tp-time' }, timeline.map(([at, what, price]) => h('li', {}, h('time', {}, clock(at + 60, tz)), h('span', {}, what), h('strong', {}, price.toFixed(dec))))));
  }

  async function go(k) {
    const mine = ++token;
    n = clamp(k, 0, trades.length - 1); t = trades[n]; focus = null;
    paintNav(); paintResult(); msg.textContent = 'Rebuilding the setup';
    try {
      const ym = t.day.slice(0, 7);
      if (ym !== month) {
        const bars1 = await D.loadWindow(sym, t.day, 3);
        const d = key === 'orb' ? await D.loadDaily(sym) : null;
        if (dead || mine !== token) return;
        m1 = bars1; daily = d; month = ym; zones = key === 'dtr' ? zoneHistory(m1) : [];
      }
      marks = buildMarkup(key, m1, t, spec.tick);
      if (!marks) throw new Error('missing');
    } catch (e) {
      console.error(e); if (mine !== token) return;
      chart?.destroy(); chart = null; below.replaceChildren();
      msg.textContent = 'The candles for this trade are not saved on this device yet. Connect once and they stay.';
      return;
    }
    msg.textContent = '';
    paintBars(); frame(); paintBelow();
    onChange?.(n);
  }

  const keys = e => {
    if (/INPUT|TEXTAREA|SELECT|CANVAS/.test(e.target.tagName) || !box.offsetParent) return;
    const x = e.key === 'ArrowLeft' ? next(-1) : e.key === 'ArrowRight' ? next(1) : null;
    if (x) go(x.n);
  };
  addEventListener('keydown', keys);
  go(n);
  return {
    go, setGrade: g => { grade = g; if (t && !inGrade(t)) { const x = next(-1) || next(1); if (x) return go(x.n); } paintNav(); }, setSize: s => { size = s; if (t) { paintResult(); if (chart) paint(); } },
    redraw: () => chart?.resize(),
    destroy: () => { dead = true; removeEventListener('keydown', keys); unfull?.(); chart?.destroy(); },
  };
}
