// Screens for the personal path: pick a strategy, the step list, one step, and the guided chart.
import { h, icon, state, save, head, toast, row } from './ui.js';
import { GUIDES } from './guides.js';
import { strategyCard } from './cards.js';
import { DRILLS } from './drills.js';
import { decideView } from './practice.js';
import { CORE, PATHS, pathKey, choosePath, status, reason, goal, action } from './path.js';

const ABOUT = {
  dtr: ['Macro, then an M30 level, then an M3 entry at the 0.50.', 'Good if you follow the news and like one clean sequence.'],
  m15: ['M15 trend, a point of interest or session sweep, 1m entry.', 'Good if you trade London or early New York.'],
  orb: ['Two filters, one 5m close outside the opening range, one trade a day.', 'The shortest rule list. A good first strategy.'],
  mslsd: ['4H bias, 15m order block, liquidity sweep, 1m turn.', 'Good if you want the full smart-money sequence.'],
};

export function startView(root) {
  const box = h('div');
  const pick = () => box.replaceChildren(head('Which strategy do you want to learn?', 'Pick one. Each has its own path, and you can switch at any time without losing progress.', '#/'),
    h('div', { class: 'sc-grid' }, CORE.map(k => strategyCard(k, { onclick: () => level(k), text: ABOUT[k][0], note: ABOUT[k][1], current: pathKey() === k, status: status(k), level: 'h2' }))));
  const level = k => {
    choosePath(k);
    box.replaceChildren(head(`${GUIDES[k].name}: where are you now?`, 'This sets where your path starts.', '#/start'),
      h('button', { class: 'card pick', onclick: () => { state.path.placement = clear(k); save(); location.hash = '#/'; } }, h('h3', {}, 'I am new to this'), h('p', {}, 'Start at step 1 and build up.')),
      h('a', { class: 'card pick', href: `#/placement/${k}` }, h('h3', {}, 'I know some of it'), h('p', {}, 'Take a short check. Steps you already know are marked done, and weak ones come first.')),
      h('a', { class: 'card pick', href: `#/guided/${k}` }, h('h3', {}, 'Show me a full trade first'), h('p', {}, 'Walk one real chart with the coach, then come back to your path.')));
    window.scrollTo(0, 0);
  };
  const clear = k => Object.fromEntries(Object.entries(state.path.placement || {}).filter(([id]) => !id.startsWith(k + '.')));
  root.append(box); pick();
}

const stepRow = (key, s, cur) => h('a', { class: `step-row ${s.done ? 'done' : ''} ${s.i === cur ? 'now' : ''} ${s.flag ? 'flag' : ''}`, href: `#/step/${key}/${s.id}` },
  h('span', { class: 'dot' }, s.done ? icon('check', 15) : String(s.i + 1)),
  h('div', { class: 'grow' }, h('div', { class: 'title' }, s.title), h('div', { class: 'sub' }, s.flag ? 'Needs another look' : s.done ? (s.placed && !s.pr.n ? 'Passed in your placement check' : 'Done') : s.i === cur ? 'You are here' : goal(s))),
  h('span', { class: 'chev' }, icon('next', 16)));

// the card at the top of Home: one thing to do next
export function nextCard(st) {
  const s = st.current, [label, href] = action(st.key, s);
  return h('div', { class: 'next-card' },
    h('span', { class: 'eyebrow' }, st.complete ? 'Path complete. Keep sharp.' : `Your next step, ${s.i + 1} of ${st.total}`),
    h('h2', {}, s.title), h('p', {}, reason(st)),
    h('div', { class: 'progress' }, h('i', { style: `width:${Math.round(s.pr.ratio * 100)}%` })), h('p', { class: 'sub' }, goal(s)),
    h('a', { class: 'btn primary wide', href }, label), h('a', { class: 'btn quiet wide', href: `#/step/${st.key}/${s.id}` }, 'What this step involves'));
}
export const stepList = st => h('div', { class: 'steps' }, st.steps.map(s => stepRow(st.key, s, st.current.i)));

export function stepView(root, { key, id }) {
  if (!PATHS[key]) { location.hash = '#/start'; return; }
  const st = status(key), s = st.steps.find(x => x.id === id) || st.current, next = st.steps[s.i + 1];
  const [label, href] = action(key, s);
  const drills = (s.drills || []).map(d => DRILLS.find(x => x.id === d)).filter(Boolean);
  root.append(head(s.title, s.why, '#/'),
    h('div', { class: 'card' }, h('span', { class: 'eyebrow' }, `${GUIDES[key].name}, step ${s.i + 1} of ${st.total}`), h('h3', {}, 'How to do it'), h('ol', { class: 'plain' }, s.how.map(t => h('li', {}, t))),
      h('div', { class: 'progress' }, h('i', { style: `width:${s.done ? 100 : Math.round(s.pr.ratio * 100)}%` })), h('p', { class: 'sub' }, s.done ? 'Passed. Practise again whenever you like.' : goal(s)),
      h('a', { class: 'btn primary wide', href }, label)),
    s.kind === 'skill' ? h('div', {}, h('h2', { class: 'section' }, 'In this order'), h('div', { class: 'list' },
      s.learn ? row(s.learn, '1. Learn it', 'Short lesson with a chart') : '',
      drills.map((d, n) => row(`#/drill/${d.id}`, `${n + 2}. Drill: ${d.name}`, 'Guided hints available, instant feedback')),
      (s.rules.length || !drills.length) ? row(`#/guided/${key}`, `${drills.length + 2}. Apply it on a guided chart`, 'Your answers there count toward this step') : '')) : '',
    next ? h('div', { class: 'list nextup' }, row(`#/step/${key}/${next.id}`, `After this: ${next.title}`, next.why)) : '');
}

export function guidedView(root, { key }) {
  if (!CORE.includes(key)) { location.hash = '#/start'; return; }
  const v = decideView(key, { coach: true });
  root.append(head(`Guided ${GUIDES[key].name}`, 'One rule at a time on a real chart. The coach tells you where to look, you decide, then you see why.', '#/'), v.el);
  return () => v.destroy();
}
