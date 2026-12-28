// The drawing toolbar and the zoom buttons, shared by every chart in the app.
import { h, icon, toast } from './ui.js';
const TOOLS = [['cursor', 'Move'], ['rect', 'Box'], ['zone', 'Zone'], ['long', 'Long'], ['short', 'Short'], ['hline', 'Line'], ['ray', 'Ray'], ['trend', 'Trend'], ['fib', 'Fib'], ['brush', 'Pen']];

export function toolbar(chart, extra = []) {
  const el = h('div', { class: 'tools', role: 'toolbar', 'aria-label': 'Drawing tools' });
  const btn = (name, label, onclick, opts = {}) => h('button', { type: 'button', class: `tool ${opts.on ? 'on' : ''}`, 'data-tool': name, 'aria-label': opts.aria || label, 'aria-pressed': opts.on ? 'true' : 'false', title: opts.aria || label, onclick }, icon(name, 19), h('span', {}, label));
  function paint() {
    const sel = chart.selected;
    el.replaceChildren(
      ...TOOLS.map(([t, label]) => btn(t, label, () => { chart.setTool(chart.tool === t ? 'cursor' : t); paint(); }, { on: chart.tool === t })),
      btn('undo', 'Undo', () => { chart.undo(); paint(); }),
      btn('trash', sel ? 'Delete' : 'Clear', () => {
        if (chart.selected) chart.deleteSelected();
        else if (chart.drawings.length) { chart.clearDrawings(); toast('Drawings cleared. Undo brings them back.'); }
        paint();
      }, { aria: sel ? 'Delete the selected drawing' : 'Clear all drawings', on: !!sel }),
      ...(sel ? [btn('color', 'Color', () => { chart.cycleColor(); paint(); }, { aria: 'Change the color of the selected drawing' })] : []),
      ...extra);
  }
  chart.onSelect = paint; chart.onToolDone = paint; chart.onToolChange = paint; paint();
  controls(chart);
  return el;
}
// zoom and reset buttons that float on the chart itself
export function controls(chart, more = []) {
  chart.ctrlEl?.remove();
  const b = (name, label, onclick) => h('button', { type: 'button', 'aria-label': label, title: label, onclick }, icon(name, 17));
  chart.ctrlEl = h('div', { class: 'chart-ctrl' },
    b('back', 'Pan back 10 candles', () => chart.panCandles(-10)),
    b('next', 'Pan forward 10 candles', () => chart.panCandles(10)),
    b('minus', 'Zoom out', () => chart.zoomStep(1 / 1.3)),
    b('plus', 'Zoom in', () => chart.zoomStep(1.3)),
    b('expand', 'Fit all candles', () => chart.fitAll()),
    b('end', 'Jump to the latest candle and reset the price scale', () => chart.toEnd()), ...more);
  chart.el.appendChild(chart.ctrlEl);
  return chart.ctrlEl;
}
// lets a chart inside a scrolling page take over the whole screen
export function expander(box, chart) {
  const b = h('button', { type: 'button', 'aria-label': 'Full screen', title: 'Full screen', onclick: () => {
    const on = box.classList.toggle('chart-full'); document.body.classList.toggle('noscroll', on);
    b.replaceChildren(icon(on ? 'x' : 'expand', 17)); chart.resize();
  } }, icon('expand', 17));
  chart.ctrlEl?.appendChild(b);
  return () => { box.classList.remove('chart-full'); document.body.classList.remove('noscroll'); };
}
// Convert overlays written in time coordinates into bar indexes of the chart's current timeframe.
export function place(chart, list) {
  const n = chart.bars.length;
  return list.map(o => {
    if (o.t === undefined || o.kind === 'session') return o;
    const i = Math.round(chart.tToIdx(o.t));
    if (o.kind === 'focus' || o.kind === 'mark') return i >= 0 && i < n ? { ...o, i } : null;
    return { ...o, from: i };
  }).filter(Boolean);
}
