// Screens for the personal path: pick a strategy, see its chapters, and the full coached chart.
import { h, icon, head, row } from './ui.js';
import { GUIDES } from './guides.js';
import { strategyCard } from './cards.js';
import { decideView } from './guided.js';
import { CORE, PATHS, pathKey, choosePath, status, stepHref, recordRun } from './path.js';

const ABOUT = {
  dtr: ['One big M30 candle, one push on M3, one close at the half way price.', 'Good if you follow the news and like one clean sequence.'],
  m15: ['Follow the M15 trend, wait for a stop hunt, enter on the 1m.', 'Good if you trade London or early New York.'],
  orb: ['Draw a box at the open. Trade the first close outside it.', 'The shortest rule list. A good first strategy.'],
  mslsd: ['4H bias, 15m zone, stop hunt, 1m turn.', 'Good if you want the full smart-money sequence.'],
};

export function startView(root) {
  root.append(head('Which strategy do you want to learn?', 'Pick one. You can switch any time and keep your progress.', '#/'),
    h('div', { class: 'sc-grid' }, CORE.map(k => strategyCard(k, { onclick: () => { choosePath(k); location.hash = `#/course/${k}`; }, text: ABOUT[k][0], note: ABOUT[k][1], current: pathKey() === k, status: status(k), level: 'h2', backtest: false }))));
}

// every chapter, one line each
export const stepList = st => h('ol', { class: 'chapters' }, st.steps.map(s => h('li', {}, h('a', { class: `${s.done ? 'done' : ''} ${s.i === st.current.i ? 'now' : ''}`, href: stepHref(st.key, s), 'aria-current': s.i === st.current.i ? 'step' : false },
  h('span', { class: 'dot' }, s.done ? icon('check', 15) : String(s.i + 1)),
  h('div', { class: 'grow' }, h('div', { class: 'title' }, s.title), h('div', { class: 'sub' }, s.goal)),
  h('span', { class: 'chev' }, icon('next', 16))))));

// the card at the top of Home: where you are, and one button
export function nextCard(st) {
  const s = st.current;
  return h('div', { class: 'next-card' },
    h('span', { class: 'eyebrow' }, st.complete ? 'Every chapter done. Keep sharp.' : `${GUIDES[st.key].name}: chapter ${s.i + 1} of ${st.total}`),
    h('h2', {}, s.title), h('p', {}, s.goal),
    h('div', { class: 'progress', role: 'progressbar', 'aria-valuenow': st.done, 'aria-valuemax': st.total, 'aria-label': 'Chapters done' }, h('i', { style: `width:${st.pct}%` })),
    h('a', { class: 'btn primary wide', href: stepHref(st.key, s) }, st.started ? 'Continue' : 'Start chapter 1', icon('next', 16)),
    h('a', { class: 'btn quiet wide', href: `#/course/${st.key}` }, 'See all chapters'));
}

export function courseView(root, { key }) {
  if (!PATHS[key]) { location.hash = '#/start'; return; }
  if (pathKey() !== key) choosePath(key);
  const st = status(key), s = st.current;
  root.append(h('div', { class: `themed sc-${key}` },
    head(`${GUIDES[key].name}: zero to hero`, `${st.done} of ${st.total} chapters done. Each one builds on the ones before it.`, '#/learn'),
    h('a', { class: 'btn primary wide', href: stepHref(key, s) }, st.started ? `Continue: ${s.title}` : `Start: ${s.title}`, icon('next', 16)),
    stepList(st),
    h('div', { class: 'list' }, row(`#/learn/strategy/${key}`, 'The strategy at a glance', 'Animation, example and rules'), row('#/start', 'Switch strategy', 'Progress is kept for each'))));
}

export function guidedView(root, { key }) {
  if (!CORE.includes(key)) { location.hash = '#/start'; return; }
  const v = decideView(key, { onRun: r => recordRun(key, 'full', r) });
  root.append(head(`Coached ${GUIDES[key].name} chart`, 'Every step in order. Tap what you find, then make the call.', `#/course/${key}`), v.el);
  return () => v.destroy();
}
