// Every way to drill one strategy, offered wherever a strategy is picked (Learn and Practice).
import { h, icon, sheet, head, row } from './ui.js';
import { GUIDES } from './guides.js';
import { flowRail } from './flow.js';
import { CORE, pathKey, choosePath } from './path.js';
import { takeSkipStats } from './takeskip.js';

export function drillList(key) {
  const g = GUIDES[key], s = takeSkipStats(key);
  return h('div', { class: 'list' },
    row(`#/drill/${key === 'dtr' ? 'dtr-entry' : `spot-${key}`}`, 'Spot the setup, then act', 'One chart: step the candles, buy, sell or stand down, then see it all marked up.'),
    row(`#/practice/takeskip/${key}`, 'Take or skip', s.n ? `${s.ok} of ${s.n} right. Mark up, take or skip, manage the trade.` : 'Mark up a real setup, take or skip it, manage the trade.'),
    row(`#/practice/trade/${key}`, 'Trade a chart', 'No proposed trade: buy, sell or wait on your own.'),
    row(`#/guided/${key}`, 'Guided chart', 'The coach walks you through every rule.'),
    row(`#/replay/strategy/${key}`, 'Market replay', 'A full session, candle by candle.'),
    row(`#/drill/plan-${key}`, 'Place and manage the trade', 'Put your stop and target on the chart, then run it.'),
    row(`#/drill/audit-${key}`, 'Checklist on a real chart', 'Tick what you see, then take or skip.'),
    key === 'dtr' ? row('#/practice/sniper', 'DTR Sniper', 'Pull the trigger on the right candle.') : '',
    key === 'dtr' ? row('#/practice/label', 'Blind labeling', 'Label setups with no results, then export them.') : '');
}

export const drillButtons = key => h('div', { class: 'drill-cta' },
  h('a', { class: 'btn primary', href: `#/practice/takeskip/${key}` }, icon('target', 18), 'Take or skip'),
  h('button', { type: 'button', class: 'btn', onclick: () => sheet(`Drill ${GUIDES[key].name}`, drillList(key)) }, 'All drills'));

export function strategyDrillView(root, { key }) {
  if (!CORE.includes(key)) { location.hash = '#/practice'; return; }
  const g = GUIDES[key];
  root.append(head(`Drill ${g.name}`, g.tagline, '#/practice'), flowRail(key, 3), drillList(key),
    h('h2', { class: 'section' }, 'More'),
    h('div', { class: 'list' },
      row(`#/learn/strategy/${key}`, 'Read the strategy', 'Overview, charts and rules'),
      row(`#/backtest/${key}`, 'Backtest', 'Every setup, 2019 to 2026'),
      pathKey() === key ? '' : h('button', { type: 'button', class: 'row row-btn', onclick: () => { choosePath(key); location.hash = '#/'; } }, h('div', { class: 'grow' }, h('div', { class: 'title' }, `Make ${g.name} my path`), h('div', { class: 'sub' }, 'Home follows this strategy')), h('span', { class: 'chev' }, icon('next', 16)))));
}
