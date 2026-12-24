// Drawing toolbar shared by drills and replay.
import { h, icon, toast } from './ui.js';
export function toolbar(chart, extra = []) {
  const el = h('div', { class: 'tools' });
  const btn = (t, label) => h('button', { class: `iconbtn ${chart.tool === t ? 'on' : ''}`, 'aria-label': label, title: label, onclick: () => { chart.setTool(chart.tool === t ? 'cursor' : t); paint(); if (t !== 'cursor' && chart.tool === t) toast(t === 'hline' ? 'Tap a price' : 'Tap the start, then the end'); } }, icon(t));
  function paint() {
    el.replaceChildren(btn('cursor', 'Cursor'), btn('hline', 'Horizontal line'), btn('trend', 'Trend line'), btn('ray', 'Ray'), btn('rect', 'Box'), btn('fib', 'Fib levels'),
      h('button', { class: `iconbtn ${chart.selected ? 'on' : ''}`, 'aria-label': 'Delete drawing', title: 'Delete selected, or all', onclick: () => { if (chart.selected) chart.deleteSelected(); else if (chart.drawings.length && confirm('Remove all drawings?')) chart.clearDrawings(); paint(); } }, icon('trash')),
      h('button', { class: 'iconbtn', 'aria-label': 'Jump to latest candle', title: 'Latest candle', onclick: () => chart.toEnd() }, icon('end')), ...extra);
  }
  chart.onSelect = paint; chart.onToolDone = paint; paint();
  return el;
}
// Convert overlays written in time coordinates into bar indexes of the chart's current timeframe.
export function place(chart, list) {
  const n = chart.bars.length;
  return list.map(o => {
    if (o.t === undefined) return o;
    const i = Math.round(chart.tToIdx(o.t));
    if (o.kind === 'focus') return i >= 0 && i < n ? { ...o, i } : null;
    return { ...o, from: i };
  }).filter(Boolean);
}
