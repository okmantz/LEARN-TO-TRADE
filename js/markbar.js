// The drawing toolbar for the backtest charts, with a "Log trade" button that saves a drawn Long or
// Short (and every other mark on the chart) as one of your own trades.
import { h, icon, toast, sheet, state, save } from './ui.js';
import { toolbar } from './tools.js';
import { wall, loadRange } from './data.js';
import { GRADES } from './grade.js';
import { GUIDES } from './guides.js';
import { buildRecord, addRecord, describe } from './marked.js';

export const STRATS = ['dtr', 'mslsd', 'm15', 'orb'];
// Drawings on backtest charts are kept per market, so they are still there on any timeframe or screen.
export const storedDrawings = sym => (state.drawings[`mk:${sym}`] ||= []);
export function attachMarks(chart, key) {
  chart.fibSet = key === 'dtr' ? [0, .5, 1] : undefined; chart.bodySnap = key === 'dtr';
  chart.onDrawingsChange = () => save();
}

// get() returns { key, sym, m1, blind } for the chart as it is right now
export function markTools(chart, get) {
  const log = h('button', { type: 'button', class: 'tool log', 'aria-label': 'Log the drawn trade', title: 'Log the drawn trade', onclick: () => logTrade(chart, get()) }, icon('journal', 19), h('span', {}, 'Log trade'));
  return toolbar(chart, [log]);
}

const pick = (options, value, onChange) => {
  const el = h('div', { class: 'chips', role: 'group' });
  const paint = () => el.replaceChildren(...options.map(([v, l]) => h('button', { type: 'button', class: v === value ? 'on' : '', 'aria-pressed': String(v === value), onclick: () => { value = v; paint(); onChange?.(v); } }, l)));
  paint();
  return { el, get value() { return value; }, set(v) { value = v; paint(); } };
};

async function logTrade(chart, ctx) {
  const isPos = d => d.type === 'long' || d.type === 'short';
  const pos = chart.selected && isPos(chart.selected) ? chart.selected : [...chart.drawings].reverse().find(isPos);
  if (!pos) return toast('Draw a Long or Short first: press at the entry, drag to the stop.');
  const t = pos.pts[0].t;
  if (!ctx.m1.length || t < ctx.m1[0].t + 10 * 86400 || t > ctx.m1.at(-1).t) ctx = { ...ctx, m1: await loadRange(ctx.sym, t - 45 * 86400, t + 4 * 86400) };
  if (!ctx.m1.length) return toast('The candles for this date are not saved on this device yet.');
  let rec = buildRecord(pos, chart.drawings, ctx);
  if (!rec) return toast('The stop has to be on the losing side of the entry and the target on the winning side.');
  const head = h('p', {}), found = h('ul', { class: 'plain' }), notes = h('textarea', { rows: 3, placeholder: 'Why did you take it? What did you see?' });
  const grade = pick([...GRADES.map(g => [g, g]), ['', 'No grade']], rec.grade);
  let key = ctx.key;
  const paint = () => {
    head.textContent = describe(rec);
    found.replaceChildren(...rec.checks.map(x => h('li', {}, x)));
  };
  const strat = pick(STRATS.map(k => [k, GUIDES[k].name]), key, async v => { key = v; rec = buildRecord(pos, chart.drawings, { ...ctx, key: v }); grade.set(rec.grade); paint(); });
  const close = sheet('Log this trade', h('div', {}, head,
    h('div', { class: 'field' }, 'Strategy', strat.el), h('div', { class: 'field' }, 'Your grade', grade.el),
    h('label', { class: 'field' }, 'Notes', notes), found,
    h('button', { class: 'btn wide primary', onclick: async e => {
      e.target.disabled = true;
      await addRecord({ ...rec, grade: grade.value, notes: notes.value.trim() }, ctx);
      close(); toast('Trade logged. See it under My trades.');
    } }, 'Save trade'),
    h('p', { class: 'sub' }, `Entry candle ${new Date(wall(rec.t) * 1000).toISOString().slice(0, 16).replace('T', ' ')} ET. To change a price, close this and drag its handle.`)));
  paint();
}
