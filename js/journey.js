// Screens for the personal path: pick a strategy, the step list, one step, and the guided chart.
import { h, icon, state, save, head, toast, row } from './ui.js';
import { GUIDES } from './guides.js';
import { strategyCard } from './cards.js';
import { DRILLS } from './drills.js';
import { decideView } from './practice.js';
import { CORE, PATHS, pathKey, choosePath, status, reason, goal, action, stepHref } from './path.js';
import { COURSE, lesson, phaseOf } from './course.js';
import { player } from './anim.js';
import { figureList } from './figures.js';

const ABOUT = {
  dtr: ['Macro, then an M30 level, then an M3 entry you judge at the 0.50.', 'Good if you follow the news and like one clean sequence.'],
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
      h('button', { class: 'card pick', onclick: () => { state.path.placement = clear(k); save(); location.hash = stepHref(k, status(k).current); } }, h('h3', {}, 'I am new to this'), h('p', {}, 'Start at step 1 and build up.')),
      h('a', { class: 'card pick', href: `#/placement/${k}` }, h('h3', {}, 'I know some of it'), h('p', {}, 'Take a short check. Steps you already know are marked done, and weak ones come first.')),
      h('a', { class: 'card pick', href: `#/guided/${k}` }, h('h3', {}, 'Show me a full trade first'), h('p', {}, 'Walk one real chart with the coach, then come back to your path.')));
    window.scrollTo(0, 0);
  };
  const clear = k => Object.fromEntries(Object.entries(state.path.placement || {}).filter(([id]) => !id.startsWith(k + '.')));
  root.append(box); pick();
}

const stateOf = (s, cur) => s.flag ? 'Needs another look' : s.done ? (s.placed && !s.pr.n ? 'Passed in your placement check' : 'Passed') : s.i === cur ? 'You are here' : goal(s);
const stepRow = (key, s, cur, here) => h('a', { class: `step-row ${s.done ? 'done' : ''} ${s.i === cur ? 'now' : ''} ${s.flag ? 'flag' : ''}`, href: stepHref(key, s), 'aria-current': s.i === here ? 'page' : false },
  h('span', { class: 'dot' }, s.done ? icon('check', 15) : String(s.i + 1)),
  h('div', { class: 'grow' }, h('div', { class: 'title' }, s.title), h('div', { class: 'sub' }, stateOf(s, cur))),
  h('span', { class: 'chev' }, icon('next', 16)));

// every step, under the phase it belongs to
export const stepList = st => h('div', { class: 'steps' }, COURSE[st.key].map(([name, about, ids], p) => {
  const steps = ids.map(id => st.steps.find(s => s.id === id)).filter(Boolean), done = steps.filter(s => s.done).length;
  return h('section', { class: 'phase-group' }, h('div', { class: 'phase-title' }, h('h3', {}, `Phase ${p + 1}. ${name}`), h('small', {}, `${done} of ${steps.length}`)),
    h('p', { class: 'sub' }, about), steps.map(s => stepRow(st.key, s, st.current.i)));
}));

// one bar per phase: passed, the one you are in, still to come
function phaseBar(st, s) {
  const at = phaseOf(st.key, s.id);
  return h('ol', { class: 'phase-bar', 'aria-label': 'Course phases' }, COURSE[st.key].map(([name, , ids], p) =>
    h('li', { class: `${p === at ? 'on' : ''} ${ids.every(id => st.steps.find(x => x.id === id)?.done) ? 'done' : ''}`, 'aria-current': p === at ? 'step' : false }, h('span', {}, name))));
}

// the card at the top of Home: where you are, and one button
export function nextCard(st) {
  const s = st.current, at = phaseOf(st.key, s.id);
  return h('div', { class: 'next-card' },
    h('span', { class: 'eyebrow' }, st.complete ? 'Course complete. Keep sharp.' : `Step ${s.i + 1} of ${st.total}, phase: ${COURSE[st.key][at][0]}`),
    h('h2', {}, s.title), h('p', {}, reason(st)),
    phaseBar(st, s),
    h('a', { class: 'btn primary wide', href: stepHref(st.key, s) }, st.done || s.pr.n ? 'Continue' : 'Start step 1'),
    h('a', { class: 'btn quiet wide', href: `#/course/${st.key}` }, 'See the whole course'));
}

export function courseView(root, { key }) {
  if (!PATHS[key]) { location.hash = '#/start'; return; }
  if (pathKey() !== key) choosePath(key);
  const st = status(key), s = st.current;
  root.append(head(`${GUIDES[key].name} course`, `${st.total} steps, in order. ${st.done} passed.`, '#/'),
    h('a', { class: 'btn primary wide', href: stepHref(key, s) }, st.done || s.pr.n ? `Continue: step ${s.i + 1}, ${s.title}` : `Start: ${s.title}`),
    stepList(st),
    h('div', { class: 'list' }, row(`#/learn/strategy/${key}`, 'The whole strategy on one page', 'Overview, charts and rules'), row('#/start', 'Switch strategy', 'Progress is kept for each')));
}

export function stepView(root, { key, id }) {
  if (!PATHS[key]) { location.hash = '#/start'; return; }
  if (pathKey() !== key) choosePath(key);
  const st = status(key), s = st.steps.find(x => x.id === id) || st.current, next = st.steps[s.i + 1], prev = st.steps[s.i - 1];
  const info = lesson(key, s.id), at = phaseOf(key, s.id), [phaseName] = COURSE[key][at];
  const [label, href] = action(key, s);
  const drills = (s.drills || []).map(d => DRILLS.find(x => x.id === d)).filter(Boolean);
  const scene = info.scene ? player(...info.scene) : null;
  const nextPhase = next && phaseOf(key, next.id) !== at ? `Phase ${phaseOf(key, next.id) + 1}, ${COURSE[key][phaseOf(key, next.id)][0]}: ` : '';
  const score = d => { const k = state.skills[d.id]; return k?.n ? `${k.n} reps so far` : 'Not tried yet'; };

  root.append(h('article', { class: 'lesson' },
    h('div', { class: 'lesson-top' }, h('a', { href: `#/course/${key}` }, icon('back', 15), `${GUIDES[key].name} course`), h('span', {}, `Step ${s.i + 1} of ${st.total}`)),
    phaseBar(st, s),
    h('span', { class: 'eyebrow' }, `Phase ${at + 1} of ${COURSE[key].length}: ${phaseName}`),
    h('h1', {}, s.title),
    h('p', { class: 'lead' }, info.does),
    h('p', { class: 'chart-chip' }, h('b', {}, 'Chart: '), info.chart),
    h('div', { class: 'card practice-card' }, h('span', { class: 'eyebrow' }, 'Learn it by doing it'),
      h('div', { class: 'progress' }, h('i', { style: `width:${s.done ? 100 : Math.round(s.pr.ratio * 100)}%` })),
      h('p', { class: 'sub' }, s.done ? 'Passed. Practise again whenever you like.' : goal(s)),
      h('a', { class: `btn wide ${s.done ? '' : 'primary'}`, href }, label),
      drills.length > 1 ? h('div', { class: 'list' }, drills.map(d => row(`#/drill/${d.id}`, d.name, score(d)))) : '',
      s.kind === 'skill' && s.rules.length ? h('a', { class: 'btn quiet wide', href: `#/guided/${key}` }, 'Or try it on a guided chart (also counts)') : ''),
    h('h2', { class: 'section' }, 'Do this'),
    h('ol', { class: 'do-list' }, info.how.map(t => h('li', {}, t))),
    scene ? h('div', {}, h('h2', { class: 'section' }, 'See it'), scene.el) : '',
    info.figs ? h('details', { class: 'fold', open: !scene }, h('summary', {}, h('span', {}, 'Textbook pages'), h('small', {}, `${info.figs.length}`)), figureList(info.figs)) : '',
    info.miss ? h('div', {}, h('h2', { class: 'section' }, 'Do not'), h('ul', { class: 'plain' }, info.miss.map(t => h('li', {}, t)))) : '',
    h('div', { class: 'coach' }, h('strong', {}, 'You have got it when'), info.done),
    h('p', { class: 'up-next' }, next ? h('span', {}, 'Up next: ', h('b', {}, `${nextPhase}${next.title}`)) : h('span', {}, 'This is the last step.')),
    h('div', { class: 'step-nav' },
      prev ? h('a', { class: 'btn', href: stepHref(key, prev) }, 'Back') : h('a', { class: 'btn', href: `#/course/${key}` }, 'Back'),
      h('a', { class: `btn grow ${s.done || !next ? 'primary' : ''}`, href: next ? stepHref(key, next) : `#/course/${key}` }, next ? 'Next step' : 'Finish', icon('next', 16)))));
  return () => scene?.destroy();
}

export function guidedView(root, { key }) {
  if (!CORE.includes(key)) { location.hash = '#/start'; return; }
  const v = decideView(key, { coach: true });
  root.append(head(`Guided ${GUIDES[key].name}`, 'Tap what you find, see why, then make the call.', '#/'), v.el);
  return () => v.destroy();
}
