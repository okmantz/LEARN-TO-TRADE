// Mark your own trades anywhere in the history: any market, date and timeframe, with the future hidden
// if you want an honest test.
import { h, icon, head, seg, state } from './ui.js';
import * as D from './data.js';
import { Chart } from './chart.js';
import { controls, expander } from './tools.js';
import { markTools, attachMarks, storedDrawings, STRATS } from './markbar.js';
import { zoneHistory } from './dtr.js';
import { place } from './trademarkup.js';
import { GUIDES } from './guides.js';

const DAY = 86400;
let memory = null; // where you were, so leaving and coming back keeps your place

export function markView(root, params) {
  const key = STRATS.includes(params.key) ? params.key : memory?.key || 'dtr';
  const sym = D.SYMBOLS[params.sym] ? params.sym : memory?.sym || 'NQ';
  let tf = memory?.tf || (key === 'dtr' ? 30 : 15), cut = null, showZones = key === 'dtr';
  let m1 = [], zones = [], bars = [], chart = null, dead = false, busy = false, unfull = null;
  const body = h('div'), chartEl = h('div', { class: 'chart tp-chart' }), tfBar = h('div'), toolsHost = h('div'), replay = h('div', { class: 'tv-toggles' });
  const box = h('div', { class: 'tv-box' }, tfBar, chartEl, toolsHost, replay), status = h('p', { class: 'sub', role: 'status' });
  root.append(head('Mark a trade', 'Draw the zone, fib and a Long or Short, then tap Log trade.', '#/backtest'), body);

  const date = h('input', { type: 'date', min: '2019-10-01', max: '2026-11-13', 'aria-label': 'Jump to date' });
  body.append(
    seg(STRATS.map(k => [k, GUIDES[k].name]), key, v => (location.hash = `#/mark/${v}/${sym}`)),
    seg(Object.keys(D.SYMBOLS).map(s => [s, s]), sym, v => (location.hash = `#/mark/${key}/${v}`)),
    h('label', { class: 'field' }, 'Jump to date', date), status, box,
    h('a', { class: 'btn wide', href: '#/mytrades' }, icon('journal', 16), `My trades (${state.marked.length})`));

  // the candles on screen, cut off at the replay point when the future is hidden
  function series() {
    const src = cut === null ? m1 : m1.slice(0, m1.findIndex(b => b.t >= cut) + 1 || m1.length);
    return tf === 1 ? src : D.aggregate(src, tf);
  }
  function overlays() {
    if (!showZones || tf > 240 || !bars.length) return [];
    const now = bars.at(-1).t, from = chart.idxToT(chart.idx(0)), to = chart.idxToT(chart.idx(chart.pw));
    return zones.filter(z => z.t <= now && z.t <= to && (z.end ?? now) >= from).map(z => ({ kind: 'zone', t: z.t, t2: Math.min(z.end ?? now, now), bot: Math.min(z.o, z.c), top: Math.max(z.o, z.c), mid: z.mid, soft: true }));
  }
  let seen = '';
  function paint() { chart.overlays = place(chart, overlays()); chart.draw(); }
  function refresh(win = chart.anchor()) {
    bars = series(); chart.tfSec = tf * 60; chart.bars = bars;
    if (win) chart.keepAt(win);
    paint();
  }
  async function load(from, to) {
    const next = await D.loadRange(sym, from, to);
    if (dead || !next.length) return false;
    m1 = next; zones = zoneHistory(m1);
    return true;
  }
  // fetch more months when you pan to either end of what is loaded
  async function edge() {
    if (busy || !bars.length) return;
    const left = chart.idx(0) < 5 && m1[0].t > Date.parse('2019-09-01') / 1000, right = cut === null && chart.idx(chart.pw) > bars.length + 2 && m1.at(-1).t < Date.parse('2026-11-12') / 1000;
    if (!left && !right) return;
    busy = true;
    const win = chart.anchor(), mid = (win.t0 + win.t1) / 2;
    if (await load(mid - (left ? 130 : 70) * DAY, mid + (right ? 100 : 40) * DAY)) refresh(win);
    busy = false;
  }
  async function goto(t, mine = null) {
    busy = true; status.textContent = 'Loading candles';
    const ok = await load(t - 70 * DAY, t + 35 * DAY);
    busy = false;
    if (dead) return;
    if (!ok) return (status.textContent = 'These candles are not saved on this device yet. Connect once and they stay.');
    status.textContent = '';
    if (cut !== null) cut = t;
    bars = series(); chart.bars = bars; chart.tfSec = tf * 60;
    const span = Math.max(60, Math.min(90, bars.length)) * tf * 60;
    chart.keepAt(mine || { t0: t - span * .6, t1: t + span * .4 });
    date.value = D.tradingDay(t);
    paint();
  }
  const step = n => {
    const i = m1.findIndex(b => b.t > cut);
    if (i < 0) return;
    const before = bars.length, win = chart.anchor();
    cut = m1[Math.min(m1.length - 1, i + n * tf - 1)].t; bars = series(); chart.bars = bars;
    const added = bars.length - before;
    if (added > 0 && chart.idx(chart.pw) - added > before - 3) chart.keepAt({ t0: win.t0 + added * tf * 60, t1: win.t1 + added * tf * 60, manual: null }); else chart.keepAt(win);
    paint();
  };
  function paintReplay() {
    const on = cut !== null;
    replay.replaceChildren(
      h('button', { class: `btn small${on ? ' on' : ''}`, 'aria-pressed': String(on), onclick: () => {
        const win = chart.anchor(); cut = on ? null : chart.idxToT(Math.floor(chart.idx(chart.pw * .7))); paintReplay(); refresh(win);
      } }, on ? 'Reveal the future' : 'Hide the future'),
      ...(on ? [h('button', { class: 'btn small', onclick: () => step(1) }, 'Next candle'), h('button', { class: 'btn small', onclick: () => step(10) }, '+10')] : []),
      h('button', { class: `btn small${showZones ? ' on' : ''}`, 'aria-pressed': String(showZones), onclick: () => { showZones = !showZones; paintReplay(); paint(); } }, 'App M30 zones'));
  }

  requestAnimationFrame(() => {
    if (dead) return;
    chart = new Chart(chartEl, { decimals: sym === 'GC' ? 1 : 2, tz: state.settings.tz, scrollPage: true, minBw: .8, drawings: storedDrawings(sym) });
    attachMarks(chart, key);
    controls(chart); unfull = expander(box, chart);
    toolsHost.append(markTools(chart, () => ({ key, sym, m1, blind: cut !== null })));
    unfull(); controls(chart); unfull = expander(box, chart);
    chart.onView = () => {
      const sig = `${Math.round(chart.idx(0))}|${Math.round(chart.idx(chart.pw))}`;
      if (sig === seen) return;
      seen = sig; queueMicrotask(() => { if (!dead) { paint(); edge(); } });
    };
    tfBar.append(seg(D.TFS.map(([v, l]) => [v, l]), tf, v => { const win = chart.anchor(); tf = v; memory = { ...memory, tf: v }; refresh(win); }));
    paintReplay();
    const t = +params.n || memory?.[sym] || Date.parse('2026-11-10T18:00:00Z') / 1000;
    goto(t);
  });
  date.addEventListener('change', () => { if (date.value) goto(Date.parse(date.value + 'T15:00:00Z') / 1000); });

  return () => {
    dead = true;
    memory = { key, sym, tf, ...(memory || {}), [sym]: chart?.bars.length ? Math.round(chart.idxToT(chart.idx(chart.pw * .6))) : undefined };
    memory.key = key; memory.sym = sym; memory.tf = tf;
    unfull?.(); chart?.destroy();
  };
}
