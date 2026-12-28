// One real moment on a chart. The practice modes share this so each stays short.
import { h, state } from './ui.js';
import * as D from './data.js';
import { Chart } from './chart.js';
import { toolbar, place } from './tools.js';
import { loadBank, sessionMarks } from './tradedrill.js';

export const rnd = n => Math.floor(Math.random() * n);
export const dec = sym => (sym === 'GC' ? 1 : 2);
export async function loadAt(sym, day, t) {
  const m1 = await D.loadWindow(sym, day, 1), cur = m1.findIndex(b => b.t === t);
  if (cur < 0) throw new Error('That moment is missing from the data');
  return { sym, day, t, m1, cur, tick: D.SYMBOLS[sym].tick };
}
// a random stored moment of one class, preferring charts not seen before in this mode
export async function bankMoment(key, cls, tag = '') {
  const bank = await loadBank(), list = bank[key][cls].length ? bank[key][cls] : bank[key].wait;
  const fresh = list.filter(x => !state.seen?.[`${tag}${key}|${x[0]}|${x[2]}`]), pool = fresh.length ? fresh : list;
  const [sym, day, t, macro] = pool[rnd(pool.length)];
  (state.seen ||= {})[`${tag}${key}|${sym}|${t}`] = 1;
  return { ...(await loadAt(sym, day, t)), key, cls, macro: macro || null, repeat: !fresh.length };
}
// a chart in a fixed-height box; paint(tf, to) redraws it without looking past `to`
export function chartBox(m, { tfs = [1, 5, 15, 60], tf = 5, marks = true, hideDate = true, height = 'mode-chart' } = {}) {
  const el = h('div', { class: `chart ${height}` }), tools = h('div'), tfRow = h('div', { class: 'tfs' }), box = h('div', { class: 'lesson-chart' }, tfRow, el, tools);
  let chart = null, cur = tf, to = m.cur, over = [], lines = [];
  function paint(nextTf = cur, nextTo = to, reset = false) {
    cur = nextTf; to = nextTo;
    [...tfRow.children].forEach(b => b.classList.toggle('on', +b.dataset.tf === cur));
    const at = reset ? chart.anchor() : null;
    chart.bars = D.aggregate(m.m1, cur, 0, to + 1); chart.tfSec = cur * 60;
    if (reset) { chart.resetView(56); chart.keepAt(at); }
    chart.overlays = place(chart, [...(marks && cur <= 30 ? sessionMarks(m.m1, to) : []), ...over]); chart.lines = lines; chart.draw();
  }
  tfRow.append(...tfs.map(v => h('button', { 'data-tf': v, onclick: () => paint(v, to, true) }, D.TFS.find(x => x[0] === v)[1])));
  return {
    el: box,
    mount() { chart = new Chart(el, { tz: state.settings.tz, decimals: dec(m.sym), hideDate, scrollPage: true }); tools.replaceChildren(toolbar(chart)); paint(tf, m.cur, true); requestAnimationFrame(() => chart && !chart.dead && paint(cur, to, true)); },
    paint, set(o = over, l = lines) { over = o; lines = l; paint(); },
    get chart() { return chart; },
    destroy() { chart?.destroy(); chart = null; },
  };
}
export const planLines = (entry, sl, tp) => [{ price: entry, color: '#6b7a99', label: 'Entry', fit: true }, { price: sl, color: '#d4586a', label: 'Stop', fit: true }, ...(tp === undefined ? [] : [{ price: tp, color: '#23a07c', label: 'Target', fit: true }])];
