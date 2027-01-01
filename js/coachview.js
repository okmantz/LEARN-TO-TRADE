// One chapter of a strategy, in three moves: learn it (animated), watch it on a real chart, do it
// yourself. Each chapter's practice runs through every earlier chapter first, so the skills stack.
import { h, icon, state, head, row } from './ui.js';
import { GUIDES } from './guides.js';
import { player } from './anim.js';
import { decideView, watchView } from './guided.js';
import { PATHS, choosePath, pathKey, status, stepHref, setStage, checkOff, recordRun, NEED } from './path.js';
import { lesson } from './course.js';
import { figureList } from './figures.js';
import { h4Phases } from './draw.js';

const FULL_SCENE = { dtr: 'dtrbuy', m15: 'm15', orb: 'orb', mslsd: 'mslsd' };
const pips = (n, need) => h('span', { class: 'pips', role: 'img', 'aria-label': `${Math.min(n, need)} of ${need}` }, Array.from({ length: need }, (_, i) => h('i', { class: i < n ? 'on' : '' })));

// the chain of chapters: where you have been, where you are, what is left
export const chapterChain = (st, here) => h('ol', { class: 'chain', 'aria-label': 'Chapters' }, st.steps.map(s => h('li', { class: `${s.done ? 'done' : ''} ${s.i === here ? 'on' : ''}` },
  h('a', { href: stepHref(st.key, s), 'aria-label': `Chapter ${s.i + 1}: ${s.title}${s.done ? ', done' : ''}`, 'aria-current': s.i === here ? 'step' : false }, s.done ? icon('check', 14) : String(s.i + 1)))));

const fine = (key, s) => {
  const parts = (s.rules || []).map(id => lesson(key, id)).filter(Boolean);
  if (!parts.length) return '';
  const figs = parts.flatMap(p => p.figs || []);
  return [
    h('details', { class: 'fold' }, h('summary', {}, h('span', {}, 'The rules in full'), h('small', {}, 'Read if you want every detail')),
      parts.map(p => h('div', { class: 'fine' }, h('p', {}, p.does), h('ul', {}, p.how.map(t => h('li', {}, t))), p.miss ? [h('h4', {}, 'Do not'), h('ul', {}, p.miss.map(t => h('li', {}, t)))] : ''))),
    figs.length ? h('details', { class: 'fold' }, h('summary', {}, h('span', {}, 'Pages from the handbook'), h('small', {}, `${figs.length}`)), figureList(figs)) : '',
  ];
};

export function chapterView(root, { key, id }) {
  if (!PATHS[key]) { location.hash = '#/start'; return; }
  if (pathKey() !== key) choosePath(key);
  const first = status(key);
  const at = PATHS[key].findIndex(s => s.id === id);
  if (at < 0) { location.replace(stepHref(key, first.current)); return; }
  let s = first.steps[at], cleanup = [], drop = () => { cleanup.forEach(x => x.destroy()); cleanup = []; };
  const next = first.steps[at + 1], body = h('div'), tabs = h('div'), meter = h('div'), chainBox = h('div');
  const stages = s.kind === 'solo' ? [] : [['learn', 'Learn'], ['watch', 'Watch'], ['do', 'Do it']];
  let stage = s.done || s.watched ? 'do' : s.learned ? 'watch' : 'learn';

  const refresh = () => {
    const st = status(key); s = st.steps[at];
    chainBox.replaceChildren(chapterChain(st, at));
    const pr = s.pr;
    meter.replaceChildren(h('div', { class: `goal ${s.done ? 'done' : ''}` }, s.done ? [icon('check', 16), h('span', {}, 'Chapter done')] :
      [pips(pr.n, pr.need), h('span', {}, s.kind === 'solo' ? `${pr.n} right of your last ${pr.runs}. Get ${pr.need} of 8.` : `${pr.n} of ${pr.need} clean runs on real charts`)]));
    tabs.replaceChildren(stages.length ? h('ol', { class: 'stages' }, stages.map(([v, label], i) => h('li', {}, h('button', { type: 'button', class: v === stage ? 'on' : '', 'aria-current': v === stage ? 'step' : false, onclick: () => go(v) },
      h('b', {}, (v === 'learn' && s.learned) || (v === 'watch' && s.watched) || (v === 'do' && s.done) ? icon('check', 13) : String(i + 1)), label)))) : '');
  };
  const onward = () => next ? h('a', { class: 'btn primary wide', href: stepHref(key, next) }, `Next chapter: ${next.title}`, icon('next', 16))
    : h('a', { class: 'btn primary wide', href: `#/course/${key}` }, 'You finished every chapter');

  function go(v) {
    stage = v; drop(); body.replaceChildren(); refresh();
    if (s.kind === 'solo') {
      const drill = s.drills[0];
      body.append(h('div', { class: 'card solo-card' },
        h('p', {}, 'A real chart, candle by candle. Press buy or sell on the candle that completes the setup, or call no trade. The checklist above the buttons walks the same chapters in order.'),
        h('a', { class: 'btn primary wide', href: `#/drill/${drill}` }, 'Spot it solo')),
        h('div', { class: 'list' }, row(`#/practice/trade/${key}`, 'Place your own orders', 'Set entry, stop and target, then run it'), row(`#/replay/strategy/${key}`, 'Replay a full session', 'Most of it is waiting. That is the point.'), row(`#/backtest/${key}`, 'See every past trade', 'Including the losers')));
    } else if (v === 'learn') {
      if (s.kind === 'full') {
        const p = player(FULL_SCENE[key]); cleanup.push(p);
        body.append(h('p', { class: 'sub' }, 'The whole trade, start to finish. Press play.'), p.el);
      } else {
        const pictures = key === 'dtr' && s.id === 'h4', p = pictures ? null : player(...s.scene); if (p) cleanup.push(p);
        body.append(pictures ? h4Phases() : p.el,
          h('div', { class: 'see' }, s.see.map(([w, line]) => h('div', {}, h('b', {}, w), h('span', {}, line)))));
      }
      body.append(h('button', { class: 'btn primary wide', onclick: () => { setStage(key, s.id, 'learned'); go('watch'); window.scrollTo(0, 0); } }, 'Got it. Show me on a real chart', icon('next', 16)), ...[fine(key, s)].flat());
    } else if (v === 'watch') {
      const w = watchView(key, { upto: s.phase, onDone: () => { setStage(key, s.id, 'watched'); },
        cta: () => h('button', { class: 'btn primary wide', onclick: () => { go('do'); window.scrollTo(0, 0); } }, 'My turn', icon('next', 16)) });
      cleanup.push(w);
      body.append(h('p', { class: 'sub' }, 'Press Next and follow along. Nothing to answer yet.'), w.el,
        h('button', { class: 'btn quiet wide', onclick: () => { go('do'); window.scrollTo(0, 0); } }, 'Skip to my turn'));
    } else {
      const v2 = decideView(key, { upto: s.phase, next: onward, onRun: r => { const out = recordRun(key, s.id, r); refresh(); return out; } });
      cleanup.push(v2);
      body.append(v2.el);
    }
  }

  const skip = h('div');
  const paintSkip = () => skip.replaceChildren(s.done ? '' : h('button', { class: 'btn quiet wide', onclick: () => { checkOff(key, s.id); if (next) location.hash = stepHref(key, next); else { refresh(); paintSkip(); } } }, 'I already know this. Check it off'));
  root.append(h('article', { class: `chapter themed sc-${key}` },
    h('div', { class: 'lesson-top' }, h('a', { href: `#/course/${key}` }, icon('back', 15), `${GUIDES[key].name} chapters`), h('span', {}, `Chapter ${at + 1} of ${first.total}`)),
    chainBox, h('h1', {}, s.title), h('p', { class: 'lead' }, s.goal), meter, tabs, body, skip,
    h('div', { class: 'step-nav' },
      at > 0 ? h('a', { class: 'btn', href: stepHref(key, first.steps[at - 1]) }, 'Previous') : h('a', { class: 'btn', href: `#/course/${key}` }, 'Back'),
      next ? h('a', { class: 'btn grow', href: stepHref(key, next) }, 'Next chapter', icon('next', 16)) : h('a', { class: 'btn grow', href: `#/course/${key}` }, 'All chapters'))));
  go(stage); paintSkip();
  return drop;
}
