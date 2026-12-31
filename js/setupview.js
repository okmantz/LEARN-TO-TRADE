// One setup, fully drawn: the same marks on the take-or-skip cards and the spot-and-act drills.
// Also the A+ setup library (tools/aplus.mjs) and "Log to My trades" from a practice card.
import { h, state, save, sheet, toast, seg } from './ui.js';
import * as D from './data.js';
import * as E from './engine.js';
import { Chart } from './chart.js';
import { SETUPS } from './setups.js';
import { buildMarkup, itemsFor, place, CHARTS, TF_NAME } from './trademarkup.js';
import { buildRecord, addRecord } from './marked.js';
import { GRADES } from './grade.js';

const libs = {};
export function loadSetups(key) {
  return (libs[key] ||= fetch(`data/setups/${key}.json`).then(r => { if (!r.ok) throw new Error('The A+ setups are not saved on this device yet. Connect once and they stay.'); return r.json(); })
    .then(j => ({ ...j, trades: j.trades.map((row, n) => ({ ...Object.fromEntries(j.cols.map((k, i) => [k, row[i]])), n })) }))
    .catch(e => { delete libs[key]; throw e; }));
}

// One card from the library, buy or sell with equal odds. `winners` deals only setups that paid.
export async function dealSetup(key, seen, winners) {
  const all = (await loadSetups(key)).trades.filter(t => !winners || t.pts > 0);
  const id = t => `${key}|${t.sym}|${t.t}`;
  const dir = Math.random() < .5 ? 1 : -1;
  let pool = all.filter(t => t.side === dir && !seen[id(t)]);
  if (!pool.length) pool = all.filter(t => !seen[id(t)]);
  if (!pool.length) pool = all.filter(t => t.side === dir);
  for (let n = 0; n < 8 && pool.length; n++) {
    const trade = pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
    const m = await openSetup(key, trade);
    if (m) { seen[id(trade)] = 1; return m; }
  }
  throw new Error('Could not find a chart, try again');
}

export async function openSetup(key, trade) {
  const sym = trade.sym, tick = D.SYMBOLS[sym].tick, m1 = await D.loadWindow(sym, trade.day, 1);
  const marks = buildMarkup(key, m1, trade, tick);
  if (!marks) return null;
  const cur = marks.i;
  let end = cur; while (end < m1.length - 1 && m1[end].t < trade.tExit) end++;
  return { key, sym, tick, m1, cur, end, t: trade.t, day: trade.day, side: marks.side, trade, marks,
    plan: { entry: trade.entry, sl: trade.sl, tp: trade.tp }, macro: key === 'dtr' ? marks.side : null };
}

// Everything the rules looked at, on whatever timeframe the chart shows. `trade` adds the fill and exit.
export function fullOverlays(chart, m, tf, { trade = false, levels = true } = {}) {
  const { key, marks, m1, cur, side } = m;
  // show the marks of the closest timeframe this strategy draws on
  const view = tf <= 5 ? CHARTS[key].entry : tf >= 1440 ? 1440 : tf;
  const items = [30, 240, 15, 5, 1, 3, 1440].includes(view) ? itemsFor(marks, key, view) : [];
  const list = [...items];
  // swing points around the entry, named, so the structure can be read off the chart
  if (key === 'm15' || key === 'mslsd') {
    const from = m1[Math.max(0, cur - 180)].t;
    const near = chart.bars.filter(b => b.t <= m1[cur].t);
    if (tf <= 5 && near.length > 20) for (const p of E.smc(near).swings.filter(p => near[p.i].t >= from).slice(-8))
      list.push({ kind: 'mark', t: near[p.i].t, pos: p.type === 'H' ? 'above' : 'below', color: 'ink', label: p.label });
  }
  if (trade) list.push(...marks.marks);
  const out = place(chart, list);
  if (levels) chart.lines = [['entry', 'Entry', '#6b7a99'], ['sl', 'Stop', '#d4586a'], ['tp', 'Target', '#23a07c']].map(([k, label, color]) => ({ price: m.plan[k], label, color, fit: true }));
  return { overlays: out, items: list, side };
}

// zoom so the earliest thing drawn is on screen, when that still leaves readable candles
export function frameSetup(chart, items) {
  const n = chart.bars.length; if (!n) return;
  const first = Math.min(...items.filter(o => o.t !== undefined && o.kind !== 'mark').map(o => Math.max(0, Math.round(chart.tToIdx(o.t)))), n - 40);
  const span = Math.max(40, n - first + 6);
  chart.stopFling(); chart.manual = null; chart._auto = null; chart.offset = 5;
  chart.bw = Math.max(2.2, Math.min(14, chart.pw / (span + 6))); chart.clampView?.(); chart.draw();
}

// The second chart: where the trade comes from (M30 for DTR, M15 for M15 Pro Trend and MS-LSD).
export function contextChart(m) {
  const tf = { dtr: 30, m15: 15, mslsd: 15, orb: 1440 }[m.key];
  const el = h('div', { class: 'chart' }), box = h('div', { class: 'ctx-chart' },
    h('h3', {}, `Where it comes from (${TF_NAME[tf]})`), el);
  let chart = null;
  requestAnimationFrame(() => {
    if (!el.isConnected) return;
    chart = new Chart(el, { decimals: m.sym === 'GC' ? 1 : 2, tz: state.settings.tz, hideDate: true, scrollPage: true });
    const all = D.aggregate(m.m1, tf, 0, m.cur + 1);
    chart.bars = all.slice(-220); chart.tfSec = tf * 60; chart.resetView(60);
    const items = itemsFor(m.marks, m.key, tf);
    chart.overlays = place(chart, items);
    frameSetup(chart, items);
  });
  return { el: box, destroy: () => chart?.destroy() };
}

// the checklist, in words
export const ruleList = (m, onTap) => {
  const list = h('ul', { class: 'rules' }, m.marks.rules.filter(r => !r.id.startsWith('g-')).map(r => h('li', { class: r.pass ? 'ok' : 'no' }, h('button', { type: 'button', onclick: e => {
    [...list.querySelectorAll('button')].forEach(b => b.classList.remove('on')); e.currentTarget.classList.add('on'); onTap?.(r);
  } }, h('span', {}, `${r.pass ? '\u2713' : '\u2717'} ${r.label}`, r.detail ? h('small', {}, r.detail) : '')))));
  return list;
};

// ---- Log to My trades ----
// `levels` is the order you would have used, `drawings` anything you marked, `marks` the setup the app saw.
export function logSheet({ key, sym, m1, cur, side, levels, drawings = [], marks = null, took = null, onDone }) {
  const t = m1[Math.min(m1.length - 1, cur + 1)].t;
  let call = took === false ? 'pass' : 'take', grade = '';
  const notes = h('textarea', { rows: 3, 'aria-label': 'Why', placeholder: 'What did you see? What made it good or bad?' });
  let close;
  const submit = async e => {
    e.currentTarget.disabled = true;
    const pos = { type: side, pts: [{ t, p: levels.entry }, { t, p: levels.sl }, { t, p: levels.tp }] };
    // the app's own zone and leg go along when you did not draw them yourself
    const auto = [];
    const zone = marks?.rules.flatMap(r => r.items).find(o => o.label === 'M30 candle');
    if (zone && !drawings.some(d => d.type === 'zone' || d.type === 'rect')) auto.push({ type: 'zone', pts: [{ t: zone.t, p: zone.top }, { t: zone.t, p: zone.bot }] });
    const rec = buildRecord(pos, [...drawings, ...auto, pos], { key, sym, m1, blind: true });
    if (!rec) { toast('The stop and target must be on opposite sides of the entry'); e.currentTarget.disabled = false; return; }
    Object.assign(rec, { source: 'drill', call, notes: notes.value.trim(), grade: grade || rec.grade, autoZone: auto.length > 0 });
    try { await addRecord(rec, { m1 }); } catch (err) { console.error(err); toast('Could not save it. Try again.'); return; }
    close(); toast('Saved to My trades'); onDone?.();
  };
  close = sheet('Log to My trades', h('div', {},
    h('label', { class: 'field' }, 'Your call on this setup'),
    seg([['take', 'I would take it'], ['pass', 'I would pass']], call, v => (call = v)),
    h('label', { class: 'field' }, 'Your grade'),
    seg([['', 'None'], ...GRADES.map(g => [g, g])], grade, v => (grade = v)),
    h('label', { class: 'field' }, 'Why'), notes,
    h('p', { class: 'sub' }, `${side === 'long' ? 'Buy' : 'Sell'} ${sym}: entry ${levels.entry}, stop ${levels.sl}, target ${levels.tp}. Both calls teach your discretion. Export from My trades to send them with their candles.`),
    h('button', { type: 'button', class: 'btn primary wide', onclick: submit }, 'Save')));
}
export const setupName = key => SETUPS[key].short;

// Levels for a chart the rules give no plan for, so a pass can still be logged with an entry, stop and target.
export function fallbackPlan(m1, cur, side, tick) {
  const k = side === 'long' ? 1 : -1, recent = m1.slice(Math.max(0, cur - 30), cur + 1), entry = m1[cur].c;
  const sl = E.roundTick((k > 0 ? Math.min(...recent.map(b => b.l)) : Math.max(...recent.map(b => b.h))) - k * 2 * tick, tick);
  return { entry, sl, tp: E.roundTick(entry + k * 2 * Math.abs(entry - sl), tick) };
}
