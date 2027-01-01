// Every way to drill one strategy, offered wherever a strategy is picked (Learn and Practice).
import { h, icon, head, row } from './ui.js';
import { GUIDES } from './guides.js';
import { CORE, pathKey, choosePath } from './path.js';
import { takeSkipStats } from './takeskip.js';

const spot = key => `#/drill/${key === 'dtr' ? 'dtr-entry' : `spot-${key}`}`;
export function drillList(key) {
  const s = takeSkipStats(key);
  return h('div', { class: 'list' },
    row(`#/practice/takeskip/${key}`, 'Take or skip', s.n ? `${s.ok} of ${s.n} right. Mark up, take or skip, manage the trade.` : 'Mark up a real setup, take or skip it, manage the trade.'),
    row(`#/practice/trade/${key}`, 'Trade a chart', 'No proposed trade: buy, sell or wait on your own.'),
    row(`#/replay/strategy/${key}`, 'Market replay', 'A full session, candle by candle.'),
    row(`#/drill/plan-${key}`, 'Place and manage the trade', 'Put your stop and target on the chart, then run it.'),
    row(`#/drill/audit-${key}`, 'Checklist on a real chart', 'Tick what you see, then take or skip.'),
    key === 'dtr' ? row('#/practice/sniper', 'DTR Sniper', 'Pull the trigger on the right candle.') : '',
    key === 'dtr' ? row('#/practice/label', 'Blind labeling', 'Label setups with no results, then export them.') : '');
}

export function strategyDrillView(root, { key }) {
  if (!CORE.includes(key)) { location.hash = '#/practice'; return; }
  const g = GUIDES[key];
  const level = (n, href, title, sub) => h('a', { class: 'level', href }, h('b', {}, String(n)), h('div', { class: 'grow' }, h('strong', {}, title), h('small', {}, sub)), icon('next', 18));
  root.append(h('div', { class: `themed sc-${key}` }, head(`Practice ${g.name}`, 'Go in order. Each level gives you less help.', '#/practice'),
    level(1, `#/guided/${key}`, 'Coach me', 'Every rule, one question at a time'),
    level(2, spot(key), 'Spot it', 'Step the candles, then buy, sell or wait'),
    level(3, `#/practice/takeskip/${key}`, 'Take or skip', 'Mark it up, decide, manage the trade'),
    h('details', { class: 'fold' }, h('summary', {}, h('span', {}, 'More drills'), h('small', {}, 'Replay, trade management, checklist')), drillList(key)),
    h('div', { class: 'list' },
      row(`#/learn/strategy/${key}`, 'Back to the lessons', 'Animation, example, videos and rules'),
      pathKey() === key ? '' : h('button', { type: 'button', class: 'row row-btn', onclick: () => { choosePath(key); location.hash = '#/'; } }, h('div', { class: 'grow' }, h('div', { class: 'title' }, `Learn ${g.name}`), h('div', { class: 'sub' }, 'Home follows this strategy')), h('span', { class: 'chev' }, icon('next', 16))))));
}
